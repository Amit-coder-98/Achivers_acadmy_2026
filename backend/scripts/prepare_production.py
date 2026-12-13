"""Prepare a separate production database with real admins and draft content.

Reads only content from development Atlas. Does not migrate demo people,
payments, subscriptions, attempts or sessions. Never overwrites an occupied DB.
Passwords and runtime secrets are written only under ignored backend/data/.
"""
import argparse
import asyncio
import hashlib
import json
from pathlib import Path
import re
import secrets
import sys
import time
from uuid import uuid4

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from app import academy
from app.config import Settings
from app.database import COLLECTIONS, Database
from app.security import passwords
from audit_content import read_collections
from prepare_qa_preview import select_papers

MARKER = 'production-prepared-v1'


def validate_admins(accounts):
    if len(accounts) != 3:
        raise ValueError('Provide exactly three real administrators.')
    usernames = set()
    for account in accounts:
        email = account['email'].strip().casefold()
        if not re.fullmatch(r'[^\s@]+@[^\s@]+\.[^\s@]+', email) or len(email) > 80 or not account['name'].strip():
            raise ValueError('Each administrator needs a name and a valid email.')
        usernames.add(email)
    if len(usernames) != 3:
        raise ValueError('Administrator emails must be distinct.')


async def install(unit, content, accounts, digest):
    marker = await unit.get('operations', MARKER)
    if marker:
        if marker['sourceHash'] != digest or marker['admins'] != sorted(a['email'].casefold() for a in accounts):
            raise ValueError('Production is already prepared from another source. Use normal admin version/review workflows.')
        return False
    for collection in COLLECTIONS:
        if await unit.find(collection):
            raise ValueError('The target database contains existing records; nothing will be overwritten.')
    await academy.seed(unit, False)
    for question in content['questions']:
        if question.get('demo') or question.get('archived'):
            raise ValueError('Production content cannot contain demo or archived questions.')
    await unit.put_many('questions', [dict(question) for question in content['questions']])
    for key, original in content['papers'].items():
        paper = dict(original, id=key, testKey=key, title=re.sub(r'\s*\u00b7 v\d+$', '', original['title']),
                     status='DRAFT', demo=False, superseded=False, version=1)
        for field in ('versionCounter', 'publishedAt'):
            paper.pop(field, None)
        await unit.put('tests', paper)
    for account in accounts:
        email = account['email'].strip().casefold()
        await unit.put('users', {'id': str(uuid4()), 'username': email, 'email': email, 'name': account['name'].strip(),
                               'role': 'admin', 'status': 'Active', 'mustChangePassword': True,
                               'passwordHash': passwords.hash(account['password']), 'tokenVersion': 1, 'createdAt': time.time()}, create=True)
    await unit.put('operations', {'id': MARKER, 'sourceHash': digest, 'admins': sorted(a['email'].casefold() for a in accounts),
                                'questionCount': len(content['questions']), 'testCount': len(content['papers'])}, create=True)
    return True


async def prepare(args):
    source = Settings()
    if source.production or not source.mongodb_uri or not source.mongodb_db.endswith(('_dev', '_test')):
        raise ValueError('Read source content only from the configured development Atlas database.')
    if not re.fullmatch(r'[a-zA-Z0-9_-]+', args.database) or args.database == source.mongodb_db or args.database.endswith(('_dev', '_test')):
        raise ValueError('Choose a separate production database name.')
    private = Path(__file__).resolve().parents[1] / 'data/production'
    private.mkdir(parents=True, exist_ok=True)
    accounts = json.loads(args.admins.read_text(encoding='utf-8'))
    validate_admins(accounts)
    content = select_papers(await read_collections(source))
    digest = hashlib.sha256(json.dumps(content, ensure_ascii=False, sort_keys=True).encode()).hexdigest()
    print(f'Production plan: {args.database}; 3 admins, no students; {len(content["questions"])} questions and 10 draft papers. Source records stay unchanged.', flush=True)
    if not args.apply:
        return
    credentials = private / 'admin-credentials.json'
    if credentials.exists():
        saved = json.loads(credentials.read_text(encoding='utf-8'))
        if saved['database'] != args.database or [(a['email'], a['name']) for a in saved['admins']] != [(a['email'], a['name']) for a in accounts]:
            raise ValueError('Saved production credentials belong to another setup; they were preserved.')
    else:
        saved = {'database': args.database, 'admins': [dict(a, password=secrets.token_urlsafe(20)) for a in accounts],
                 'jwtSecret': secrets.token_urlsafe(64)}
        with credentials.open('x', encoding='utf-8') as stream:
            json.dump(saved, stream, indent=2)
    target = source.model_copy(update={'app_env': 'production', 'seed_demo': False, 'qa_preview': False,
                                       'mongodb_db': args.database, 'jwt_secret': saved['jwtSecret']})
    target.signing_key()
    database = Database(target)
    try:
        await database.open()
        changed = await database.run(lambda unit: install(unit, content, saved['admins'], digest))
        counts = await database.run(lambda unit: count_state(unit, pristine=changed))
    finally:
        await database.close()
    env = '\n'.join(['APP_ENV=production', 'SEED_DEMO=false', 'QA_PREVIEW=false', 'MONGODB_URI=' + source.mongodb_uri,
                     'MONGODB_DB=' + args.database, 'JWT_SECRET=' + saved['jwtSecret'], 'ALLOWED_ORIGINS=', 'PUBLIC_URL=']) + '\n'
    (private / '.env.production').write_text(env, encoding='utf-8')
    report = {'database': args.database, 'sourceDatabase': source.mongodb_db, 'sourceHash': digest, 'created': changed,
              'counts': counts, 'allPapersDraft': counts['draftTests'] == counts['tests'], 'credentialFile': str(credentials), 'environmentFile': str(private / '.env.production')}
    (private / 'preparation-report.json').write_text(json.dumps(report, indent=2) + '\n', encoding='utf-8')
    print('Production database verified:', json.dumps(counts), flush=True)
    print('Private administrator passwords:', credentials)
    print('Private hosting environment:', private / '.env.production')


async def count_state(unit, pristine=True):
    users = await unit.find('users')
    tests = await unit.find('tests')
    admins = [user for user in users if user['role'] == 'admin']
    assert len(admins) == 3 and all(not u.get('demo') for u in users)
    if pristine:
        assert len(users) == 3 and len(tests) == 10 and all(t['status'] == 'DRAFT' and not t.get('demo') and len(t['questionIds']) == 100 for t in tests)
    counts = {name: len(await unit.find(name)) for name in ('questions', 'payments', 'subscriptions', 'attempts', 'sessions')}
    if pristine:
        assert all(counts[name] == 0 for name in ('payments', 'subscriptions', 'attempts', 'sessions'))
    return dict(counts, admins=3, students=len(users) - 3, tests=len(tests), draftTests=sum(t['status'] == 'DRAFT' for t in tests))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--admins', type=Path, required=True, help='Private JSON list of name/email pairs.')
    parser.add_argument('--database', default='achivers_academy')
    parser.add_argument('--apply', action='store_true')
    args = parser.parse_args()
    try:
        asyncio.run(prepare(args))
    except Exception as error:
        print('Production preparation stopped:', type(error).__name__, str(error) if isinstance(error, ValueError) else '(connection details hidden)', file=sys.stderr)
        sys.exit(1)
