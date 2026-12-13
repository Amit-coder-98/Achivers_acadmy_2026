import importlib.util
import asyncio
import json
from pathlib import Path


spec = importlib.util.spec_from_file_location('content_audit', Path(__file__).resolve().parents[1] / 'scripts/audit_content.py')
audit = importlib.util.module_from_spec(spec)
spec.loader.exec_module(audit)


def question(key, **updates):
    return dict(id=key, subject='CA', topic='Audit topic', question=f'Example question number {key}?',
                options=['First', 'Second', 'Third', 'Fourth'], answer=0,
                explanation='Explanation checked for the audit.', reviewed=True,
                isCurrent=True, archived=False, **updates)


def test_staging_does_not_count_as_application_content():
    result = audit.analyze([], [], [question('staged')])
    assert result['questions']['current_not_archived'] == 0
    assert result['practice_questions']['total'] == 1
    assert not result['publication']['planned_test_set_checks_pass']


def test_historical_duplicates_are_reported_without_counting_as_current():
    historical = question('old')
    historical.update(isCurrent=False, archived=True)
    staged = question('staged')
    staged['question'] = '  ' + historical['question'].upper() + '  '
    result = audit.analyze([historical], [], [staged])
    assert result['questions']['current_not_archived'] == 0
    assert result['practice_questions']['records_matching_questions_text'] == 1
    assert result['practice_questions']['matching_existing_question_ids'] == ['old']


def test_test_publication_requires_valid_reviewed_references():
    questions = [question(str(index)) for index in range(100)]
    test = dict(id='ca', type='practice', subject='CA', status='PUBLISHED', durationSeconds=3600,
                questionIds=[q['id'] for q in questions])
    result = audit.analyze(questions, [test], [])
    assert result['tests'][0]['published_full_test_checks_pass']
    questions[0]['answer'] = True
    questions[1]['reviewed'] = False
    test['questionIds'][-1] = 'missing'
    result = audit.analyze(questions, [test], [])
    assert not result['tests'][0]['published_full_test_checks_pass']
    assert set(result['tests'][0]['issues']) >= {'missing_question_references', 'unreviewed_questions', 'invalid_question_schema'}


def test_csv_matches_include_original_line_numbers_and_historical_ids(tmp_path):
    path = tmp_path / 'ca.csv'
    path.write_text('subject,topic,question,option_a,option_b,option_c,option_d,correct_option,explanation\n'
                    'CA,Audit topic,Too few columns\n'
                    'CA,Audit topic,Example question number old?,First,Second,Third,Fourth,A,Reviewed explanation\n'
                    'CA,Audit topic,Example question number old?,First,Second,Third,Fourth,0,Reviewed explanation\n', encoding='utf-8')
    old = question('old')
    old['isCurrent'] = False
    report = audit.audit_csv(path, [old])
    assert report['invalid_rows'] == [2]
    assert [match['row'] for match in report['existing_question_matches']] == [3, 4]
    assert report['duplicates_within_file'] == [{'row': 4, 'first_row': 3}]
    assert report['existing_question_matches'][0]['existing'][0]['id'] == 'old'


def test_staging_distinguishes_missing_content_conflicts_and_unknown_schemas():
    existing = question('existing')
    conflict = dict(existing, id='staged-conflict', answer=1)
    missing = question('new')
    unknown = {'question_text': 'Unknown format', 'subject': 'CA', 'correct_option': 'A'}
    report = audit.analyze([existing], [], [conflict, missing, unknown])['practice_questions']
    assert report['unique_texts_missing_from_questions'] == 1
    assert report['records_matching_questions_text'] == 1
    assert report['records_invalid_for_application_schema'] == 1
    assert report['same_text_with_different_content'] == [{'staging_id': 'staged-conflict', 'existing_ids': ['existing']}]
    assert report['by_subject'] == {'CA': 3}


def test_inventory_uses_authorized_scope_and_reports_counts_without_content(monkeypatch):
    calls = []

    class Collection:
        async def count_documents(self, query, **kwargs):
            return 800

        async def find_one(self, query, projection, **kwargs):
            return {'question': 'PRIVATE QUESTION TEXT', 'answer': 2, 'options': ['A', 'B', 'C', 'D']}

    class Database:
        def __getitem__(self, name):
            calls.append(('collection', name))
            return Collection()

        async def list_collection_names(self):
            return ['practice_questions', 'questions', 'users', 'test_123__questions']

    class Admin:
        async def command(self, name, **kwargs):
            calls.append((name, kwargs))
            return {'databases': [{'name': 'different_dev'}]} if name == 'listDatabases' else {'ok': 1}

    class Client:
        admin = Admin()

        def __init__(self, *args, **kwargs):
            pass

        def __getitem__(self, name):
            calls.append(('database', name))
            return Database()

        async def close(self):
            calls.append(('closed',))

    monkeypatch.setattr(audit, 'AsyncMongoClient', Client)
    settings = audit.Settings(_env_file=None, mongodb_uri='mongodb://localhost', mongodb_db='configured_dev')
    report = asyncio.run(audit.inventory_atlas(settings))
    assert ('listDatabases', {'nameOnly': True, 'authorizedDatabases': True}) in calls
    assert report['databases'][0]['database'] == 'different_dev'
    assert not report['databases'][0]['configured_for_app']
    assert len(report['databases'][0]['question_collections']) == 2
    assert report['databases'][0]['question_collections'][0]['records'] == 800
    assert 'PRIVATE QUESTION TEXT' not in json.dumps(report)
    assert not any(call == ('collection', 'users') for call in calls)
    assert calls[-1] == ('closed',)
