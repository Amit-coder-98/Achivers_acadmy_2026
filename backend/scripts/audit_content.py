"""Read-only content audit: compare application, staging and optional CSV records.

Does not initialize the app, seed data, create indexes or write to the database.
Output contains counts, question IDs and validation fields, never question/answer
text, user records, credentials or the connection string.
"""
import argparse
import asyncio
from collections import Counter, defaultdict
import csv
from datetime import datetime, timezone
import json
from pathlib import Path
import sqlite3
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from pydantic import ValidationError
from pymongo import AsyncMongoClient
from pymongo.errors import OperationFailure

from app.config import Settings
from app.schemas import QuestionInput

SUBJECTS = ('CA', 'POL', 'HIS', 'GEO', 'ECO', 'GS1', 'GS2', 'MAT')
FIELDS = tuple(QuestionInput.model_fields)


def normalized_text(question):
    value = question.get('question')
    return value.strip().casefold() if isinstance(value, str) else ''


def validation_fields(question):
    try:
        QuestionInput.model_validate({key: question[key] for key in FIELDS if key in question})
        return []
    except ValidationError as error:
        return sorted({'.'.join(map(str, item['loc'])) or 'options' for item in error.errors(include_input=False)})


def analyze(questions, tests, staged, demo_texts=()):
    """Pure analysis; historical versions remain in the duplicate comparison."""
    demo_texts = set(demo_texts)
    active = [q for q in questions if q.get('isCurrent', True) and not q.get('archived')]
    by_id = {q.get('id'): q for q in questions if q.get('id')}
    existing_texts = defaultdict(list)
    for q in questions:
        if normalized_text(q):
            existing_texts[normalized_text(q)].append(q)
    active_texts = Counter(normalized_text(q) for q in active if normalized_text(q))
    invalid = [{'id': q.get('id'), 'fields': validation_fields(q)} for q in active if validation_fields(q)]
    available = {}
    for code in SUBJECTS:
        rows = [q for q in active if q.get('subject') == code]
        available[code] = {
            'current': len(rows),
            'reviewed': sum(q.get('reviewed') is True for q in rows),
            'reviewed_valid_unique': len({normalized_text(q) for q in rows if q.get('reviewed') is True and not validation_fields(q)}),
        }
    test_rows = []
    ready_practice = set()
    ready_mocks = 0
    for test in tests:
        ids = test.get('questionIds', [])
        issues = []
        if not isinstance(ids, list) or any(not isinstance(key, str) for key in ids):
            ids = []
            issues.append('invalid_question_ids')
        if len(ids) != 100 or len(set(ids)) != 100:
            issues.append('requires_100_distinct_questions')
        selected = [by_id[key] for key in ids if key in by_id]
        if len(selected) != len(ids):
            issues.append('missing_question_references')
        if any(validation_fields(q) for q in selected):
            issues.append('invalid_question_schema')
        if any(q.get('reviewed') is not True for q in selected):
            issues.append('unreviewed_questions')
        if any(q.get('archived') for q in selected):
            issues.append('archived_questions_need_teacher_check')
        if test.get('type') == 'practice' and any(q.get('subject') != test.get('subject') for q in selected):
            issues.append('practice_subject_mismatch')
        if not isinstance(test.get('durationSeconds'), int) or not 60 <= test['durationSeconds'] <= 3600:
            issues.append('invalid_duration')
        published = test.get('status') == 'PUBLISHED' and not test.get('superseded') and not test.get('demo')
        ready = published and not issues
        if ready and test.get('type') == 'practice':
            ready_practice.add(test.get('subject'))
        if ready and test.get('type') == 'mock':
            ready_mocks += 1
        test_rows.append({
            'id': test.get('id'), 'type': test.get('type'), 'subject': test.get('subject'),
            'status': test.get('status'), 'superseded': bool(test.get('superseded')),
            'demo': bool(test.get('demo')), 'question_count': len(ids),
            'published_full_test_checks_pass': ready, 'issues': issues,
        })
    staging_texts = [normalized_text(q) for q in staged]
    matches = [q for q in staged if normalized_text(q) and normalized_text(q) in existing_texts]
    conflicting_matches = []
    comparable_fields = ('subject', 'options', 'answer', 'explanation')
    for q in matches:
        if validation_fields(q):
            continue
        comparable = [match for match in existing_texts[normalized_text(q)] if not validation_fields(match)]
        if comparable and not any(all(q.get(field) == match.get(field) for field in comparable_fields) for match in comparable):
            conflicting_matches.append({'staging_id': str(q.get('id', '(no application id)')), 'existing_ids': [match['id'] for match in comparable if match.get('id')]})
    return {
        'questions': {
            'total_including_versions': len(questions), 'current_not_archived': len(active),
            'invalid_current': invalid, 'by_subject': available,
            'duplicate_current_text_groups': sum(count > 1 for count in active_texts.values()),
            'current_matching_demo_text': sum(normalized_text(q) in demo_texts for q in active),
        },
        'practice_questions': {
            'total': len(staged), 'field_names': sorted({key for q in staged for key in q}),
            'records_without_question_text_field': sum(not text for text in staging_texts),
            'by_subject': dict(Counter(str(q.get('subject', '(missing)')) for q in staged)),
            'records_invalid_for_application_schema': sum(bool(validation_fields(q)) for q in staged),
            'unique_texts_missing_from_questions': len({text for text in staging_texts if text and text not in existing_texts}),
            'records_matching_questions_text': len(matches),
            'same_text_with_different_content': conflicting_matches,
            'duplicate_text_groups_within_staging': sum(count > 1 for text, count in Counter(staging_texts).items() if text),
            'matching_existing_question_ids': sorted({str(match.get('id')) for q in matches for match in existing_texts[normalized_text(q)]}),
            'note': 'The application does not read practice_questions. No automatic migration or deletion was performed.',
        },
        'tests': test_rows,
        'publication': {
            'practice_subjects_passing_full_test_checks': sorted(ready_practice),
            'missing_practice_subjects': sorted(set(SUBJECTS) - ready_practice),
            'mock_tests_passing_full_test_checks': ready_mocks,
            'planned_test_set_checks_pass': set(SUBJECTS).issubset(ready_practice) and ready_mocks >= 2,
            'note': 'Schema/review/publication checks do not establish factual answer accuracy or production readiness.',
        },
    }


def audit_csv(path, questions):
    existing = defaultdict(list)
    for q in questions:
        if normalized_text(q):
            existing[normalized_text(q)].append(q)
    seen = {}
    errors, matches, duplicates = [], [], []
    total = 0
    with path.open(encoding='utf-8-sig', newline='') as stream:
        for row_number, row in enumerate(csv.DictReader(stream), 2):
            total += 1
            try:
                correct = (row.get('correct_option') or '').strip().upper()
                answer = 'ABCD'.index(correct) if len(correct) == 1 and correct in 'ABCD' else int(correct)
                question = QuestionInput(
                    subject=row['subject'], topic=row['topic'], question=row['question'],
                    options=[row['option_a'], row['option_b'], row['option_c'], row['option_d']],
                    answer=answer, explanation=row['explanation'], source=row.get('source') or 'Teacher CSV import',
                    reviewed=(row.get('reviewed') or '').casefold() == 'true',
                )
            except (KeyError, ValueError, TypeError):
                errors.append(row_number)
                continue
            text = normalized_text(question.model_dump())
            if text in existing:
                matches.append({'row': row_number, 'existing': [
                    {'id': q.get('id'), 'subject': q.get('subject'), 'current': q.get('isCurrent', True), 'archived': bool(q.get('archived'))}
                    for q in existing[text]
                ]})
            if text in seen:
                duplicates.append({'row': row_number, 'first_row': seen[text]})
            else:
                seen[text] = row_number
    return {
        'filename': path.name, 'rows': total, 'invalid_rows': errors,
        'existing_question_matches': matches, 'duplicates_within_file': duplicates,
        'batch_size_valid': 1 <= total <= 200,
        'note': 'Duplicate comparison includes archived questions and historical versions, as the current import endpoint does.',
    }


async def read_collections(settings, local=False):
    names = ('questions', 'tests', 'practice_questions')
    if settings.mongodb_uri and not local:
        client = AsyncMongoClient(settings.mongodb_uri, serverSelectionTimeoutMS=10000, connectTimeoutMS=10000, socketTimeoutMS=15000)
        try:
            await client.admin.command('ping')
            database = client[settings.mongodb_db]
            return {name: await database[name].find({}, {'_id': 0}, max_time_ms=15000).to_list() for name in names}
        finally:
            await client.close()
    path = Path(settings.sqlite_path).resolve()
    if not path.is_file():
        raise FileNotFoundError('Local SQLite database is not present.')
    with sqlite3.connect(path.as_uri() + '?mode=ro', uri=True) as connection:
        return {name: [json.loads(row[0]) for row in connection.execute('SELECT document FROM documents WHERE collection=?', (name,))] for name in names}


async def inventory_atlas(settings):
    """Locate question collections in already-authorized databases; read metadata only."""
    if not settings.mongodb_uri:
        raise ValueError('Inventory requires a configured MongoDB URI.')
    client = AsyncMongoClient(settings.mongodb_uri, serverSelectionTimeoutMS=10000, connectTimeoutMS=10000, socketTimeoutMS=15000)
    try:
        await client.admin.command('ping')
        discovery = 'authorized databases'
        try:
            result = await client.admin.command('listDatabases', nameOnly=True, authorizedDatabases=True)
            names = sorted({row['name'] for row in result['databases']})
        except OperationFailure as error:
            if error.code != 13:
                raise
            names = [settings.mongodb_db]
            discovery = 'configured database only; database discovery is not permitted'
        report = {'configured_database': settings.mongodb_db, 'scope': discovery, 'databases': []}
        for name in names:
            row = {'database': name, 'configured_for_app': name == settings.mongodb_db, 'question_collections': []}
            try:
                database = client[name]
                collections = await database.list_collection_names()
                for collection in sorted(collections):
                    if 'question' not in collection.casefold() or collection.startswith('test_'):
                        continue
                    target = database[collection]
                    entry = {'collection': collection}
                    try:
                        entry['records'] = await target.count_documents({}, maxTimeMS=15000)
                        sample = await target.find_one({}, {'_id': 0}, max_time_ms=15000)
                        entry['sample_field_types'] = {field: type(value).__name__ for field, value in (sample or {}).items()}
                    except OperationFailure as error:
                        entry['read_error_code'] = error.code
                    row['question_collections'].append(entry)
            except OperationFailure as error:
                row['metadata_error_code'] = error.code
            report['databases'].append(row)
        report['note'] = 'Only existing authorized databases were inspected. Counts and field types do not expose question/answer text. No writes or permission changes were attempted.'
        return report
    finally:
        await client.close()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--local', action='store_true', help='Audit SQLite explicitly; never falls back from Atlas.')
    parser.add_argument('--inventory', action='store_true', help='Locate question collections and counts across already-authorized Atlas databases; metadata only.')
    parser.add_argument('--database', help='Inspect this Atlas database for this run without changing .env.')
    parser.add_argument('--csv-dir', type=Path, help='Also compare CSV files in this folder against questions.')
    parser.add_argument('--output', type=Path, help='Save a new JSON report; an existing file is never overwritten.')
    args = parser.parse_args()
    try:
        if args.inventory and (args.local or args.csv_dir):
            parser.error('--inventory cannot be combined with --local or --csv-dir.')
        if args.local and args.database:
            parser.error('--database cannot be combined with --local.')
        if args.csv_dir is not None and not args.csv_dir.is_dir():
            parser.error('--csv-dir must be an existing directory.')
        if args.output is not None and args.output.exists():
            parser.error('--output already exists; choose a new report filename.')
        settings = Settings(**({'mongodb_db': args.database} if args.database else {}))
        if args.inventory:
            report = {'atlas_inventory': asyncio.run(inventory_atlas(settings))}
        else:
            documents = asyncio.run(read_collections(settings, args.local))
            fixture = json.loads((Path(__file__).resolve().parents[1] / 'fixtures/demo.json').read_text(encoding='utf-8'))
            report = analyze(documents['questions'], documents['tests'], documents['practice_questions'], {normalized_text(q) for q in fixture['questions']})
        report['checked_at_utc'] = datetime.now(timezone.utc).isoformat()
        report['storage'] = 'sqlite' if args.local or not settings.mongodb_uri else 'mongodb'
        if report['storage'] == 'mongodb':
            report['database'] = settings.mongodb_db
        if args.csv_dir:
            report['csv_files'] = [audit_csv(path, documents['questions']) for path in sorted(args.csv_dir.glob('*.csv'))]
        serialized = json.dumps(report, indent=2, ensure_ascii=True)
        if args.output:
            args.output.parent.mkdir(parents=True, exist_ok=True)
            with args.output.open('x', encoding='utf-8') as stream:
                stream.write(serialized + '\n')
        print(serialized)
        return 0
    except Exception as error:
        print('Content audit failed: ' + type(error).__name__ + '. No database writes were attempted; connection details are hidden.', file=sys.stderr)
        return 1


if __name__ == '__main__':
    sys.exit(main())
