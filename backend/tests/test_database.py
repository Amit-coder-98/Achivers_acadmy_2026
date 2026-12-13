from concurrent.futures import ThreadPoolExecutor

import pytest
from pymongo.errors import ServerSelectionTimeoutError

from app.database import MongoUnit, SQLiteUnit
from test_api import client, execute, login, start


def test_save_acknowledges_without_question_reads_and_batches_resume_and_scoring(client, monkeypatch):
    login(client)
    attempt = start(client)
    unit_class = MongoUnit if client.app.state.database.client is not None else SQLiteUnit
    original_get = unit_class.get
    original_many = unit_class.get_many
    reads = []

    async def get(unit, collection, key):
        assert collection != 'questions', 'Exam requests must batch question reads.'
        return await original_get(unit, collection, key)

    async def get_many(unit, collection, keys):
        reads.append((collection, list(keys)))
        return await original_many(unit, collection, keys)

    monkeypatch.setattr(unit_class, 'get', get)
    monkeypatch.setattr(unit_class, 'get_many', get_many)
    payload = {'revision': 0, 'answers': {'POL1': 2}}
    saved = client.patch(f"/api/v1/attempts/{attempt['id']}/answers", json=payload)
    assert saved.status_code == 200
    assert set(saved.json()) == {'id', 'status', 'revision', 'serverNow', 'deadline'}
    assert reads == []
    resumed = client.get(f"/api/v1/attempts/{attempt['id']}").json()
    assert resumed['answers'] == {'POL1': 2}
    assert [q['id'] for q in resumed['questions']] == [q['id'] for q in attempt['questions']]
    assert len(reads) == 1
    submitted = client.post(f"/api/v1/attempts/{attempt['id']}/submit", json=dict(payload, revision=1))
    assert submitted.status_code == 200
    assert submitted.json()['result']['score'] == 1
    assert 'questions' not in submitted.json()
    assert len(reads) == 2


def test_concurrent_saves_do_not_silently_overwrite_answers(client):
    login(client)
    attempt = start(client)

    def save(answer):
        return client.patch(f"/api/v1/attempts/{attempt['id']}/answers", json={'revision': 0, 'answers': {'POL1': answer}})

    with ThreadPoolExecutor(max_workers=2) as pool:
        responses = list(pool.map(save, [0, 2]))
    assert sorted(response.status_code for response in responses) == [200, 409]
    winner = [0, 2][next(index for index, response in enumerate(responses) if response.status_code == 200)]
    restored = client.get(f"/api/v1/attempts/{attempt['id']}").json()
    assert restored['revision'] == 1
    assert restored['answers'] == {'POL1': winner}


def test_concurrent_start_creates_only_one_active_attempt(client):
    login(client)
    with ThreadPoolExecutor(max_workers=2) as pool:
        responses = list(pool.map(lambda _: client.post('/api/v1/tests/pol/start'), range(2)))
    assert any(response.status_code == 200 for response in responses)
    assert all(response.status_code in (200, 409) for response in responses)

    async def active(unit):
        return await unit.find('attempts', studentId='ST001', status='IN_PROGRESS')

    records = execute(client, active)
    assert len(records) == 1
    assert all(response.json()['id'] == records[0]['id'] for response in responses if response.status_code == 200)


def test_transaction_rolls_back_all_linked_writes(client):
    async def interrupted(unit):
        await unit.put('payments', {'id': 'rollback-payment', 'studentId': 'ST001'}, create=True)
        await unit.put('subscriptions', {'id': 'rollback-subscription', 'studentId': 'ST001'}, create=True)
        raise RuntimeError('Simulated interruption before commit')

    with pytest.raises(RuntimeError, match='Simulated interruption'):
        execute(client, interrupted)

    async def read(unit):
        return await unit.get('payments', 'rollback-payment'), await unit.get('subscriptions', 'rollback-subscription')
    assert execute(client, read) == (None, None)


def test_batch_reads_preserve_requested_order_and_handle_missing_keys(client):
    async def read(unit):
        assert await unit.get_many('questions', []) == []
        return await unit.get_many('questions', ['POL3', 'not-present', 'POL1', 'POL3'])
    assert [row['id'] for row in execute(client, read)] == ['POL3', 'POL1', 'POL3']


def test_readiness_reports_database_failure_without_leaking_details(client, monkeypatch):
    assert client.get('/api/v1/ready').status_code == 200

    async def unavailable():
        raise RuntimeError('private-database-configuration')
    monkeypatch.setattr(client.app.state.database, 'check_ready', unavailable)
    response = client.get('/api/v1/ready')
    assert response.status_code == 503
    assert response.json() == {'status': 'unavailable', 'code': 'DATABASE_UNAVAILABLE'}
    assert 'private-database' not in response.text
    assert client.get('/api/v1/health').status_code == 200


def test_database_outage_returns_safe_retryable_error(client, monkeypatch):
    async def unavailable(operation):
        raise ServerSelectionTimeoutError('private connection information')
    monkeypatch.setattr(client.app.state.database, 'run', unavailable)
    response = client.get('/api/v1/auth/me')
    assert response.status_code == 503
    assert response.json()['code'] == 'DATABASE_UNAVAILABLE'
    assert response.headers['Retry-After'] == '5'
    assert 'private connection' not in response.text
