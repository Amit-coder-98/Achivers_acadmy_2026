import asyncio
import copy
import importlib
import json
import sqlite3
from pathlib import Path
import sys

import pytest
from fastapi.testclient import TestClient
from app.config import Settings
from app.main import create_app

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
preview = importlib.import_module('prepare_qa_preview')


@pytest.mark.parametrize('overrides', [
    {'mongodb_uri': 'mongodb://example.invalid'},
    {'app_env': 'production'},
    {'seed_demo': False},
])
def test_preview_refuses_atlas_production_or_non_demo_mode(tmp_path, overrides):
    values = dict(_env_file=None, app_env='test', seed_demo=True, mongodb_uri='', qa_preview=True,
                  sqlite_path=str(tmp_path / 'preview.sqlite3'), jwt_secret='test-preview-secret-' * 4)
    values.update(overrides)
    with pytest.raises(RuntimeError, match='local storage'):
        create_app(Settings(**values))


def test_preview_cannot_start_on_an_unprepared_local_database(tmp_path):
    settings = Settings(_env_file=None, app_env='test', mongodb_uri='', qa_preview=True,
                        sqlite_path=str(tmp_path / 'not-preview.sqlite3'), jwt_secret='test-preview-secret-' * 4)
    with pytest.raises(RuntimeError, match='npm run dev:qa'):
        with TestClient(create_app(settings)):
            pass


def test_preview_requires_all_full_papers_and_selects_the_latest_version():
    questions, tests = [], []
    for key in preview.KEYS[:8]:
        subject = key.upper()
        ids = []
        for index in range(100):
            question_id = key + str(index)
            ids.append(question_id)
            questions.append(dict(id=question_id, subject=subject, topic='Preview topic', question=f'A source question for {key} {index}?',
                                  options=['First', 'Second', 'Third', 'Fourth'], answer=0, explanation='Source rationale.', reviewed=False))
        tests.append(dict(id=key, testKey=key, type='practice', subject=subject, title=key, version=2, status='DRAFT', questionIds=ids))
    for key in preview.KEYS[8:]:
        tests.append(dict(id=key, testKey=key, type='mock', title=key, version=2, status='DRAFT', questionIds=tests[0]['questionIds']))
    latest = dict(tests[0], id='ca-v3', version=3, questionIds=list(reversed(tests[0]['questionIds'])))
    tests.append(latest)
    selected = preview.select_papers({'questions': questions, 'tests': tests})
    assert len(selected['papers']) == 10 and len(selected['questions']) == 800
    assert selected['papers']['ca']['id'] == 'ca-v3'
    assert all(not q['reviewed'] for q in selected['questions'])
    with pytest.raises(ValueError, match='No full 100-question'):
        preview.select_papers({'questions': questions, 'tests': tests[:-3]})


def test_copy_preserves_source_review_flags_and_only_enables_local_demo_papers(monkeypatch):
    class Unit:
        def __init__(self):
            self.data = {'questions': {'sample': {'id': 'sample', 'archived': False}}, 'tests': {}, 'operations': {},
                         'users': {'ST001': {'id': 'ST001', 'username': 'student.demo', 'role': 'student'},
                                   'teacher.shreya': {'id': 'teacher.shreya', 'username': 'teacher.shreya', 'role': 'admin'}},
                         'payments': {'payment': {'id': 'payment', 'studentId': 'ST001'}},
                         'subscriptions': {'subscription': {'id': 'subscription', 'studentId': 'ST001'}}}

        async def find(self, collection, **filters):
            return [row for row in self.data[collection].values() if all(row.get(key) == value for key, value in filters.items())]

        async def get(self, collection, key):
            return self.data[collection].get(key)

        async def put(self, collection, value, **kwargs):
            self.data[collection][value['id']] = copy.deepcopy(value)

    async def seeded(unit, enabled):
        assert enabled

    monkeypatch.setattr(preview.academy, 'seed', seeded)
    source = {'questions': [{'id': 'source', 'reviewed': False}],
              'papers': {'pol': {'id': 'draft-id', 'title': 'Polity · v2', 'status': 'DRAFT', 'questionIds': ['source']}}}
    before = copy.deepcopy(source)
    unit = Unit()
    asyncio.run(preview.install_copy(unit, source, 'snapshot-hash'))
    assert source == before
    assert unit.data['questions']['source']['reviewed'] is False
    assert unit.data['questions']['sample']['archived'] is True
    assert unit.data['tests']['pol']['status'] == 'DEMO'
    assert unit.data['tests']['pol']['demo'] is True
    assert unit.data['tests']['pol']['questionIds'] == ['source']
    assert unit.data['operations'][preview.MARKER]['sourceHash'] == 'snapshot-hash'
    assert unit.data['users']['qa-student']['username'] == 'student.preview'
    assert unit.data['users']['qa-student']['role'] == 'student'
    assert unit.data['users']['qa-teacher']['role'] == 'admin'
    assert unit.data['subscriptions']['qa-preview-subscription']['studentId'] == 'qa-student'


def saved_preview(base):
    path = base / 'saved' / 'academy.sqlite3'
    path.parent.mkdir(parents=True)
    with sqlite3.connect(path) as connection:
        connection.execute('CREATE TABLE documents (collection TEXT, id TEXT, document TEXT)')
        for collection, identifier, payload in (
            ('operations', preview.MARKER, {'sourceHash': 'saved-content'}),
            ('users', 'qa-student', {'role': 'student'}), ('users', 'qa-teacher', {'role': 'admin'}),
            ('attempts', 'saved-attempt', {'score': 42}),
        ):
            connection.execute('INSERT INTO documents VALUES (?,?,?)', (collection, identifier, json.dumps(payload)))
    info = {'sqlitePath': str(path), 'sourceHash': 'saved-content', 'questionCount': 993, 'testCount': 10}
    (base / 'latest.json').write_text(json.dumps(info), encoding='utf-8')
    return path


def test_saved_preview_starts_without_loading_atlas_settings_or_contacting_atlas(tmp_path, monkeypatch):
    path = saved_preview(tmp_path)
    before = path.read_bytes()
    def forbidden(*args, **kwargs):
        raise AssertionError('The saved preview must not contact Atlas or need its settings.')
    monkeypatch.setattr(preview, 'Settings', forbidden)
    monkeypatch.setattr(preview, 'read_collections', forbidden)
    result = asyncio.run(preview.prepare(base=tmp_path))
    assert result['reused'] and result['sourceRefreshed'] is False
    assert path.read_bytes() == before


def test_refresh_connection_failure_retains_the_saved_preview(tmp_path, monkeypatch):
    from types import SimpleNamespace
    path = saved_preview(tmp_path)
    before = path.read_bytes()
    settings = SimpleNamespace(production=False, mongodb_uri='mongodb://example.invalid', mongodb_db='academy_test')
    monkeypatch.setattr(preview, 'Settings', lambda: settings)
    async def unavailable(actual):
        assert actual is settings
        raise ConnectionError('Source unavailable')
    monkeypatch.setattr(preview, 'read_collections', unavailable)
    with pytest.raises(ConnectionError):
        asyncio.run(preview.prepare(refresh=True, base=tmp_path))
    assert path.read_bytes() == before
    assert preview.cached_preview(tmp_path)['sqlitePath'] == str(path)


def test_preview_cache_rejects_a_path_outside_its_directory_and_malformed_json(tmp_path):
    base = tmp_path / 'preview'
    base.mkdir()
    saved_preview(tmp_path / 'outside')
    outside = json.loads((tmp_path / 'outside/latest.json').read_text(encoding='utf-8'))
    (base / 'latest.json').write_text(json.dumps(outside), encoding='utf-8')
    assert preview.cached_preview(base) is None
    (base / 'latest.json').write_text('{broken', encoding='utf-8')
    assert preview.cached_preview(base) is None
