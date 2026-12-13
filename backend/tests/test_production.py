import asyncio
import copy
import importlib
from pathlib import Path
import sys

import pytest
from fastapi.testclient import TestClient
from app.config import Settings
from app.database import Database
from app.main import create_app
from app.security import passwords

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
from prepare_qa_preview import KEYS
operator = importlib.import_module('prepare_production')


def accounts():
    return [{'name': f'Admin {i}', 'email': f'admin{i}@academy.test', 'password': f'Private test password {i}!'} for i in range(3)]


def test_clean_production_copy_is_atomic_reusable_and_contains_no_demo_people(tmp_path):
    async def scenario():
        database = Database(Settings(_env_file=None, app_env='test', mongodb_uri='', seed_demo=False, sqlite_path=str(tmp_path / 'clean.sqlite3')))
        await database.open()
        try:
            questions = [dict(id=f'q{i}', subject='CA', question=f'Source question {i}', reviewed=False) for i in range(100)]
            papers = {key: {'id': key, 'title': key + ' \u00b7 v3', 'type': 'mock', 'questionIds': [q['id'] for q in questions]} for key in KEYS}
            content = {'questions': questions, 'papers': papers}
            original = copy.deepcopy(content)
            assert await database.run(lambda unit: operator.install(unit, content, accounts(), 'digest'))
            counts = await database.run(operator.count_state)
            assert counts['admins'] == 3 and counts['students'] == counts['sessions'] == counts['attempts'] == counts['payments'] == 0
            assert content == original
            assert not await database.run(lambda unit: operator.install(unit, content, accounts(), 'digest'))
            stored = await database.run(lambda unit: unit.find('users'))
            assert all(u['mustChangePassword'] and not u.get('demo') for u in stored)
            assert passwords.verify(accounts()[0]['password'], next(u for u in stored if u['username'] == 'admin0@academy.test')['passwordHash'])
            with pytest.raises(ValueError, match='another source'):
                await database.run(lambda unit: operator.install(unit, content, accounts(), 'changed-digest'))
            assert len(await database.run(lambda unit: unit.find('questions'))) == 100
            await database.run(lambda unit: unit.put('users', {'id': 'new-student', 'username': 'new.student', 'role': 'student'}))
            await database.run(lambda unit: unit.put('sessions', {'id': 'real-session', 'userId': 'new-student'}))
            assert not await database.run(lambda unit: operator.install(unit, content, accounts(), 'digest'))
            current = await database.run(lambda unit: operator.count_state(unit, pristine=False))
            assert current['students'] == 1 and current['sessions'] == 1
        finally:
            await database.close()
    asyncio.run(scenario())


def test_production_import_refuses_to_touch_an_occupied_target(tmp_path):
    async def scenario():
        database = Database(Settings(_env_file=None, app_env='test', mongodb_uri='', sqlite_path=str(tmp_path / 'occupied.sqlite3')))
        await database.open()
        try:
            await database.run(lambda unit: unit.put('users', {'id': 'existing', 'username': 'real.user'}))
            with pytest.raises(ValueError, match='existing records'):
                await database.run(lambda unit: operator.install(unit, {'questions': [], 'papers': {}}, accounts(), 'digest'))
            assert await database.run(lambda unit: unit.find('subjects')) == []
            assert (await database.run(lambda unit: unit.find('users')))[0]['id'] == 'existing'
        finally:
            await database.close()
    asyncio.run(scenario())


def test_production_headers_secure_cookies_and_custom_student_password(tmp_path):
    local = Settings(_env_file=None, app_env='test', seed_demo=False, mongodb_uri='', sqlite_path=str(tmp_path / 'secure.sqlite3'))
    production = Settings(_env_file=None, app_env='production', mongodb_uri='mongodb://example.invalid', mongodb_db='academy',
                          seed_demo=False, jwt_secret='secure-test-key-' * 6, public_url='https://academy.test', allowed_origins='')
    app = create_app(production, database=Database(local))
    with TestClient(app, base_url='https://academy.test') as client:
        async def load(unit):
            await unit.put('users', {'id': 'admin', 'username': 'admin@academy.test', 'name': 'Real Admin', 'role': 'admin', 'status': 'Active',
                                     'tokenVersion': 1, 'mustChangePassword': False, 'passwordHash': passwords.hash('Admin test password!'), 'createdAt': 1})
        client.portal.call(app.state.database.run, load)
        login = client.post('/api/v1/auth/login', json={'username': 'admin@academy.test', 'password': 'Admin test password!'})
        assert login.status_code == 200 and 'Secure' in login.headers['set-cookie'] and 'HttpOnly' in login.headers['set-cookie']
        assert "frame-ancestors 'none'" in login.headers['Content-Security-Policy']
        assert client.get('/openapi.json').status_code == 404
        body = {'operationId': 'custom-password-enrollment', 'username': 'student.real', 'name': 'Real Learner', 'password': 'Chosen by admin!2026',
                'expires': '2028-12-31', 'amount': 1500, 'method': 'UPI', 'verified': True}
        assert client.post('/api/v1/admin/students', json=dict(body, password='short')).status_code == 422
        created = client.post('/api/v1/admin/students', json=body)
        assert created.status_code == 200 and created.json()['temporaryPassword'] == body['password']
        assert client.post('/api/v1/admin/students', json=body).json()['temporaryPassword'] is None
        stored = client.portal.call(app.state.database.run, lambda unit: unit.find('users', username='student.real'))[0]
        assert 'password' not in stored and passwords.verify(body['password'], stored['passwordHash'])
        signed_in = client.post('/api/v1/auth/login', json={'username': body['username'], 'password': body['password']})
        assert signed_in.status_code == 200 and signed_in.json()['mustChangePassword']
        assert client.get('/api/v1/student/dashboard').status_code == 403
        assert client.post('/api/v1/auth/login', json={'username': 'student.demo', 'password': 'Student@12345'}).status_code == 401


def test_production_refuses_development_database_and_duplicate_administrator_emails():
    with pytest.raises(RuntimeError, match='separate database'):
        Settings(_env_file=None, app_env='production', seed_demo=False, mongodb_uri='mongodb://example.invalid',
                 mongodb_db='academy_dev', jwt_secret='long-secret-' * 8).signing_key()
    with pytest.raises(ValueError, match='distinct'):
        operator.validate_admins([accounts()[0]] * 3)
