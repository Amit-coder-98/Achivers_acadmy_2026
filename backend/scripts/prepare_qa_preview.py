"""Read the existing Atlas papers and prepare a separate, reusable local preview.

Copies only question/test content. Accounts are local demo accounts. Source
questions keep their review state; test copies use the existing DEMO workflow.
No Atlas writes, source publication, credential copying or deletion occurs.
"""
import argparse
import asyncio
import hashlib
import json
from pathlib import Path
import re
import sqlite3
import sys
import time
from urllib.parse import urlsplit

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from app import academy
from app.config import Settings
from app.database import Database
from app.schemas import QuestionInput
from audit_content import read_collections

KEYS = ('ca', 'pol', 'his', 'geo', 'eco', 'gs1', 'gs2', 'mat', 'mock-01', 'mock-02')
MARKER = 'qa-preview-source-v1'


def select_papers(snapshot):
    questions = {q['id']: q for q in snapshot['questions']}
    selected = {}
    used = set()
    for key in KEYS:
        candidates = [test for test in snapshot['tests']
                      if (test.get('testKey') or test['id']) == key
                      and not test.get('superseded') and len(test.get('questionIds', [])) == 100]
        if not candidates:
            raise ValueError('No full 100-question source paper is available for ' + key)
        paper = max(candidates, key=lambda test: (test.get('version', 1), test['id']))
        if len(set(paper['questionIds'])) != 100:
            raise ValueError('Repeated question IDs in ' + key)
        for question_id in paper['questionIds']:
            q = questions.get(question_id)
            if not q or q.get('archived'):
                raise ValueError('Missing or archived source question in ' + key)
            QuestionInput.model_validate({field: q[field] for field in QuestionInput.model_fields if field in q})
            if paper.get('subject') and q['subject'] != paper['subject']:
                raise ValueError('Subject mismatch in ' + key)
            used.add(question_id)
        selected[key] = paper
    return {'questions': [questions[key] for key in sorted(used)], 'papers': selected}


async def install_copy(unit, content, digest):
    await academy.seed(unit, True)
    # Distinct account IDs also keep browser recovery drafts separate from the
    # ordinary demo accounts, while retaining public development passwords.
    for seed_id, identifier, username, name in (
        ('ST001', 'qa-student', 'student.preview', 'Student Tester'),
        ('teacher.shreya', 'qa-teacher', 'teacher.preview', 'Teacher Tester'),
    ):
        original = await unit.get('users', seed_id)
        await unit.put('users', dict(original, id=identifier, username=username, name=name,
                                     status='Active', mustChangePassword=False), create=True)
    payments = await unit.find('payments', studentId='ST001')
    subscriptions = await unit.find('subscriptions', studentId='ST001')
    await unit.put('payments', dict(payments[0], id='qa-preview-payment', studentId='qa-student',
                                   student='Student Tester', teacherId='qa-teacher', teacher='Teacher Tester',
                                   reference='Testing preview fixture'), create=True)
    await unit.put('subscriptions', dict(subscriptions[0], id='qa-preview-subscription', studentId='qa-student',
                                        paymentId='qa-preview-payment'), create=True)
    copied_ids = {q['id'] for q in content['questions']}
    for sample in await unit.find('questions'):
        if sample['id'] not in copied_ids:
            await unit.put('questions', dict(sample, archived=True))
    for question in content['questions']:
        await unit.put('questions', dict(question))
    for key, paper in content['papers'].items():
        title = re.sub(r'\s*\u00b7 v\d+$', '', paper['title'])
        copy = dict(paper, id=key, testKey=key, title=title + ' - Test preview',
                    status='DEMO', demo=True, superseded=False)
        copy.pop('publishedAt', None)
        copy.pop('versionCounter', None)
        await unit.put('tests', copy)
    await unit.put('operations', {'id': MARKER, 'sourceHash': digest,
                               'questions': len(content['questions']), 'papers': len(content['papers'])})


def can_reuse(path, base, digest):
    path = path.resolve()
    if not path.is_relative_to(base.resolve()) or not path.is_file():
        return False
    try:
        with sqlite3.connect(path.as_uri() + '?mode=ro', uri=True) as connection:
            row = connection.execute("SELECT document FROM documents WHERE collection='operations' AND id=?", (MARKER,)).fetchone()
            if not row or json.loads(row[0]).get('sourceHash') != digest:
                return False
            for identifier, role in (('qa-student', 'student'), ('qa-teacher', 'admin')):
                account = connection.execute("SELECT document FROM documents WHERE collection='users' AND id=?", (identifier,)).fetchone()
                if not account or json.loads(account[0]).get('role') != role:
                    return False
            return True
    except (sqlite3.Error, ValueError):
        return False


def cached_preview(base):
    try:
        info = json.loads((base / 'latest.json').read_text(encoding='utf-8'))
        if can_reuse(Path(info['sqlitePath']), base, info['sourceHash']):
            return info
    except (OSError, ValueError, KeyError, TypeError):
        pass
    return None


async def prepare(fresh=False, refresh=False, base=None):
    base = Path(base) if base is not None else Path(__file__).resolve().parents[1] / 'data/qa-preview'
    old = cached_preview(base)
    if old and not fresh and not refresh:
        print('Opening the saved local preview. Atlas sync is skipped; existing test results are retained.', file=sys.stderr, flush=True)
        return dict(old, reused=True, sourceRefreshed=False)
    source = Settings()
    if source.production or not source.mongodb_uri or not source.mongodb_db.endswith(('_dev', '_test')):
        raise ValueError('Connect a development Atlas database containing the full source papers first.')
    print('Loading the source papers from Atlas. Keep this terminal open while the preview is prepared.', file=sys.stderr, flush=True)
    content = select_papers(await read_collections(source))
    identity = {'format': 2, 'host': urlsplit(source.mongodb_uri).hostname, 'database': source.mongodb_db, 'content': content}
    digest = hashlib.sha256(json.dumps(identity, sort_keys=True, ensure_ascii=False).encode('utf-8')).hexdigest()
    base.mkdir(parents=True, exist_ok=True)
    latest = base / 'latest.json'
    if not fresh and old and old.get('sourceHash') == digest:
        return dict(old, reused=True, sourceRefreshed=True)
    folder = base / (digest[:12] + '-' + str(time.time_ns()))
    path = folder / 'academy.sqlite3'
    local = Settings(_env_file=None, app_env='development', mongodb_uri='', seed_demo=True,
                     qa_preview=False, sqlite_path=str(path), jwt_secret='')
    database = Database(local)
    try:
        await database.open()
        await database.run(lambda unit: install_copy(unit, content, digest))
    finally:
        await database.close()
    info = {'sqlitePath': str(path), 'sourceHash': digest, 'sourceDatabase': source.mongodb_db,
            'questionCount': len(content['questions']), 'testCount': len(content['papers']), 'reused': False}
    latest.write_text(json.dumps(info, indent=2) + '\n', encoding='utf-8')
    return dict(info, sourceRefreshed=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--fresh', action='store_true', help='Prepare a new copy while retaining previous preview databases.')
    parser.add_argument('--refresh', action='store_true', help='Check Atlas for updated papers before opening the preview.')
    args = parser.parse_args()
    try:
        print(json.dumps(asyncio.run(prepare(args.fresh, args.refresh))))
    except Exception as error:
        print('Preview preparation failed: ' + type(error).__name__ + '. ' + (str(error) if isinstance(error, ValueError) else 'Connection details hidden.'), file=sys.stderr)
        sys.exit(1)
