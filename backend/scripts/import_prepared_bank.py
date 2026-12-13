"""Import a prepared DOCX bank into the configured development app, as drafts.

Default is a read-only plan. --apply uses normal authenticated API endpoints,
backs up question/test records, preserves existing records, and never publishes.
"""
import argparse
import asyncio
from collections import Counter
from datetime import datetime, timezone
import hashlib
import io
import csv
import json
import os
from pathlib import Path
import sys
from urllib.parse import urlsplit

import httpx

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from app.config import Settings
from app.schemas import QuestionInput
from audit_content import read_collections
from prepare_docx_bank import CSV_FIELDS, FILES, FILE_ALIASES, fingerprint


def validate_manifest(manifest):
    if len(manifest['documents']) != 10 or manifest['source_question_total'] != 1000:
        raise ValueError('Expected ten source documents and 1,000 question placements.')
    for document in manifest['documents']:
        if document['issues'] or [record['source_number'] for record in document['records']] != list(range(1, 101)):
            raise ValueError('Unresolved structural issues in ' + document['filename'])
        if len({record['fingerprint'] for record in document['records']}) != 100:
            raise ValueError('A test contains repeated identical question content: ' + document['filename'])
        for record in document['records']:
            payload = QuestionInput.model_validate(record['payload']).model_dump()
            if payload['reviewed'] or fingerprint(payload) != record['fingerprint']:
                raise ValueError('Prepared data must be unchanged, unreviewed draft content.')


def build_plan(manifest, existing):
    known = {fingerprint(q): q['id'] for q in existing if not q.get('archived')}
    by_source = {q.get('source'): q for q in existing}
    seen_text = {q['question'].strip().casefold() for q in existing}
    csv_questions, variants, reused = [], [], set()
    for document in manifest['documents']:
        for record in document['records']:
            key, payload = record['fingerprint'], record['payload']
            if key in known:
                reused.add(key)
                continue
            if payload['source'] in by_source:
                raise ValueError('An existing source question has changed content; review it before reimport: ' + payload['source'])
            normalized = payload['question'].strip().casefold()
            (variants if normalized in seen_text else csv_questions).append(record)
            seen_text.add(normalized)
            known[key] = None
    return {'csv_records': csv_questions, 'variant_records': variants, 'already_represented_fingerprints': sorted(reused)}


def build_revision_plan(manifest, existing, previous_report):
    """Replace changed source positions through the application's version API.

    The prior saved mapping must still match the stored question. Teacher edits
    are never silently overwritten. Re-running an applied revision is a no-op.
    """
    plan = build_plan(manifest, existing)
    by_id = {question['id']: question for question in existing}
    represented = {fingerprint(question) for question in existing if not question.get('archived')}
    prior = {}
    for document in previous_report['source_documents']:
        key = FILES[FILE_ALIASES.get(document['filename'], document['filename'])][0]
        if key in prior:
            raise ValueError('The previous report repeats a source paper: ' + key)
        prior[key] = {row['source_number']: row for row in document['records']}
    revisions = {}
    for document in manifest['documents']:
        old_records = prior.get(document['test_key'], {})
        for record in document['records']:
            old = old_records.get(record['source_number'])
            if not old:
                raise ValueError('The previous report is missing a source position.')
            if record['fingerprint'] == old['fingerprint'] or record['fingerprint'] in represented:
                continue
            stored = by_id.get(old['id'])
            if (not stored or fingerprint(stored) != old['fingerprint'] or stored.get('archived')
                    or not stored.get('isCurrent', True) or stored.get('reviewed')):
                raise ValueError('The previous question was edited, reviewed or archived; resolve it before revision: ' + old['id'])
            if old['id'] in revisions:
                raise ValueError('A shared old record has multiple changed source positions; review the mapping first.')
            revisions[old['id']] = dict(record, previous_id=old['id'])
    versioned = {record['fingerprint'] for record in revisions.values()}
    plan['csv_records'] = [record for record in plan['csv_records'] if record['fingerprint'] not in versioned]
    plan['variant_records'] = [record for record in plan['variant_records'] if record['fingerprint'] not in versioned]
    plan['version_records'] = list(revisions.values())
    return plan


def as_csv(records):
    stream = io.StringIO(newline='')
    writer = csv.DictWriter(stream, fieldnames=CSV_FIELDS)
    writer.writeheader()
    for record in records:
        q = record['payload']
        writer.writerow(dict(subject=q['subject'], topic=q['topic'], question=q['question'],
                             **dict(zip(('option_a', 'option_b', 'option_c', 'option_d'), q['options'])),
                             correct_option='ABCD'[q['answer']], explanation=q['explanation'], source=q['source'], reviewed='false'))
    return stream.getvalue()


def checked(response):
    if response.status_code != 200:
        raise RuntimeError(f'{response.request.url.path}: HTTP {response.status_code}; no response body or credentials printed.')
    return response.json()


def run(args):
    settings = Settings()
    if settings.production or not settings.seed_demo or not settings.mongodb_uri or not settings.mongodb_db.endswith(('_dev', '_test')):
        raise ValueError('This operator import is restricted to a seeded development Atlas database ending in _dev or _test.')
    if urlsplit(args.base_url).hostname not in ('127.0.0.1', 'localhost'):
        raise ValueError('The operator must use the local application API.')
    manifest = json.loads(args.manifest.read_text(encoding='utf-8'))
    validate_manifest(manifest)
    if hashlib.sha256(args.zip.read_bytes()).hexdigest() != manifest['archive_sha256']:
        raise ValueError('The source ZIP no longer matches the prepared manifest.')
    base = args.base_url.rstrip('/') + '/'
    origin = base.split('/api/')[0]
    with httpx.Client(base_url=base, headers={'Origin': origin}, timeout=180) as client:
        if checked(client.get('ready'))['database'] != 'mongodb' or not checked(client.get('health'))['demoEnabled']:
            raise ValueError('The running application must use development MongoDB.')
        actor = checked(client.post('auth/login', json={
            'username': os.environ.get('ACADEMY_IMPORT_USERNAME', 'teacher.shreya'),
            'password': os.environ.get('ACADEMY_IMPORT_PASSWORD', 'Teacher@12345'),
        }))
        try:
            if actor['role'] != 'admin' or actor.get('mustChangePassword'):
                raise ValueError('An authenticated teacher with a completed password setup is required.')
            before = checked(client.get('admin/bootstrap'))
            if args.previous_report:
                previous = json.loads(args.previous_report.read_text(encoding='utf-8'))
                if previous['database'] != settings.mongodb_db or previous.get('source_placements_verified') != 1000:
                    raise ValueError('The previous report must be a completed import into this database.')
                plan = build_revision_plan(manifest, before['questions'], previous)
            else:
                plan = dict(build_plan(manifest, before['questions']), version_records=[])
            unique_new = len(plan['csv_records']) + len(plan['variant_records']) + len(plan['version_records'])
            print('Plan:', unique_new, 'new content records;', len(plan['version_records']), 'versioned replacements;', len(plan['csv_records']), 'ordinary CSV rows;', len(plan['variant_records']), 'source variants with repeated stems.', flush=True)
            print('Source placements:', manifest['source_question_total'], '| all remain unreviewed and unpublished.', flush=True)
            if not args.apply:
                return
            stamp = datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%S%fZ')
            backup_dir = Path(__file__).resolve().parents[1] / 'data/content-imports' / stamp
            backup_dir.mkdir(parents=True)
            snapshot = asyncio.run(read_collections(settings))
            backup = {'database': settings.mongodb_db, 'archive_sha256': manifest['archive_sha256'], 'questions': snapshot['questions'], 'tests': snapshot['tests']}
            (backup_dir / 'before.json').write_text(json.dumps(backup, ensure_ascii=False, indent=2), encoding='utf-8')
            report = {'archive_sha256': manifest['archive_sha256'], 'database': settings.mongodb_db, 'created_question_count': 0, 'question_revisions': [], 'tests': [], 'source_documents': [], 'backup_path': str(backup_dir / 'before.json')}
            def save_progress():
                (backup_dir / 'progress.json').write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding='utf-8')
            save_progress()
            for record in plan['version_records']:
                saved = checked(client.patch('admin/questions/' + record['previous_id'], json=record['payload']))
                if fingerprint(saved) != record['fingerprint'] or saved['reviewed']:
                    raise ValueError('Saved question revision differs from prepared content.')
                report['created_question_count'] += 1
                report['question_revisions'].append({'previous_id': record['previous_id'], 'id': saved['id'], 'fingerprint': record['fingerprint']})
                save_progress()
                print('Versioned source correction:', record['payload']['source'], flush=True)
            for offset in range(0, len(plan['csv_records']), 100):
                batch = plan['csv_records'][offset:offset + 100]
                text = as_csv(batch)
                if len(json.dumps({'csv': text, 'preview': False}, ensure_ascii=False).encode('utf-8')) >= 900000:
                    raise ValueError('CSV request is too large; use smaller batches.')
                preview = checked(client.post('admin/questions/import', json={'csv': text, 'preview': True}))
                if preview['errors'] or preview['valid'] != len(batch):
                    raise ValueError('Server validation rejected a prepared CSV batch; no import attempted for that batch.')
                imported = checked(client.post('admin/questions/import', json={'csv': text, 'preview': False}))
                if imported['errors'] or imported['imported'] != len(batch):
                    raise ValueError('Server did not accept the complete CSV batch.')
                report['created_question_count'] += imported['imported']
                save_progress()
                print('Imported CSV content:', report['created_question_count'], '/', unique_new, flush=True)
            # Same stems with different options/rationales are separate source
            # variants. Use the normal single-question API; never overwrite or
            # disable duplicate protection on the bulk CSV endpoint.
            for record in plan['variant_records']:
                saved = checked(client.post('admin/questions', json=record['payload']))
                if fingerprint(saved) != record['fingerprint'] or saved['reviewed']:
                    raise ValueError('Saved source variant differs from prepared content.')
                report['created_question_count'] += 1
                save_progress()
            after = checked(client.get('admin/bootstrap'))
            ids = {fingerprint(q): q['id'] for q in after['questions'] if not q.get('archived')}
            for document in manifest['documents']:
                question_ids = [ids[record['fingerprint']] for record in document['records']]
                if len(set(question_ids)) != 100:
                    raise ValueError('A full draft needs 100 distinct question IDs.')
                matching = [test for test in after['tests'] if (test.get('testKey') or test['id']) == document['test_key'] and test['status'] == 'DRAFT' and test['questionIds'] == question_ids]
                if matching:
                    draft = matching[0]
                else:
                    draft = checked(client.post('admin/tests/' + document['test_key'] + '/new-version'))
                    draft = checked(client.patch('admin/tests/' + draft['id'], json={'questionIds': question_ids, 'durationSeconds': 3600}))
                stored = checked(client.get('admin/tests/' + draft['id'] + '/questions'))
                if [fingerprint(q) for q in stored] != [record['fingerprint'] for record in document['records']]:
                    raise ValueError('Draft question content/order differs from the DOCX manifest.')
                report['tests'].append({'test_key': document['test_key'], 'id': draft['id'], 'title': draft['title'], 'status': draft['status'], 'question_count': len(stored), 'subject_counts': dict(Counter(q['subject'] for q in stored))})
                report['source_documents'].append({'filename': document['filename'], 'sha256': document['sha256'], 'draft_corrections': document['draft_corrections'], 'records': [{'source_number': record['source_number'], 'id': question_id, 'fingerprint': record['fingerprint']} for record, question_id in zip(document['records'], question_ids)]})
                save_progress()
                print('Verified draft:', document['test_key'], '|', len(stored), 'questions in source order.', flush=True)
            report['completed_at_utc'] = datetime.now(timezone.utc).isoformat()
            report['source_placements_verified'] = sum(test['question_count'] for test in report['tests'])
            report['unique_source_question_ids'] = len({record['id'] for doc in report['source_documents'] for record in doc['records']})
            report['publication'] = 'No questions marked reviewed and no tests published. Source repairs require teacher approval.'
            save_progress()
            args.report.parent.mkdir(parents=True, exist_ok=True)
            with args.report.open('x', encoding='utf-8') as stream:
                json.dump(report, stream, ensure_ascii=False, indent=2)
            print('Import complete. Verified source placements:', report['source_placements_verified'], '| unique question IDs:', report['unique_source_question_ids'], '| report:', args.report, flush=True)
        finally:
            client.post('auth/logout')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('manifest', type=Path)
    parser.add_argument('--zip', type=Path, required=True)
    parser.add_argument('--report', type=Path, required=True)
    parser.add_argument('--base-url', default='http://127.0.0.1:5173/api/v1')
    parser.add_argument('--apply', action='store_true')
    parser.add_argument('--previous-report', type=Path, help='Prior completed import mapping; changed source positions become question versions.')
    args = parser.parse_args()
    if args.apply and args.report.exists():
        parser.error('Report already exists; use a new report filename.')
    try:
        run(args)
    except Exception as error:
        print('Import stopped:', type(error).__name__, str(error) if isinstance(error, (ValueError, RuntimeError)) else '(details hidden)', file=sys.stderr)
        sys.exit(1)
