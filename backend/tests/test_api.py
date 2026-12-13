import time
from uuid import uuid4
import pytest
from fastapi.testclient import TestClient


@pytest.fixture
def client(application_factory):
    app = application_factory()
    with TestClient(app) as connection:
        yield connection


def execute(client, operation):
    return client.portal.call(client.app.state.database.run, operation)


def login(client, teacher=False, username=None, password=None):
    result = client.post('/api/v1/auth/login', json={'username': username or ('teacher.shreya' if teacher else 'student.demo'), 'password': password or ('Teacher@12345' if teacher else 'Student@12345')})
    assert result.status_code == 200, result.text
    return result.json()


def start(client, test='pol'):
    response = client.post(f'/api/v1/tests/{test}/start')
    assert response.status_code == 200, response.text
    return response.json()


def test_auth_permissions_and_cookie_logout(client):
    assert client.get('/api/v1/student/dashboard').status_code == 401
    assert client.post('/api/v1/auth/login', json={'username': 'student.demo', 'password': 'incorrect'}).status_code == 401
    login(client)
    assert client.get('/api/v1/auth/me').json()['username'] == 'student.demo'
    assert client.get('/api/v1/admin/bootstrap').status_code == 403
    assert 'HttpOnly' in client.post('/api/v1/auth/refresh').headers['set-cookie']
    assert client.post('/api/v1/auth/logout').status_code == 200
    assert client.get('/api/v1/student/dashboard').status_code == 401


def test_enrollment_atomicity_idempotency_and_forced_password_change(client):
    login(client, teacher=True)
    operation = str(uuid4())
    payload = {'operationId': operation, 'name': 'Test Learner', 'username': 'test.learner', 'expires': '2028-12-31', 'amount': 1500, 'method': 'UPI', 'verified': True}
    enrolled = client.post('/api/v1/admin/students', json=payload)
    assert enrolled.status_code == 200, enrolled.text
    password = enrolled.json()['temporaryPassword']
    replayed = client.post('/api/v1/admin/students', json=payload).json()
    assert replayed['temporaryPassword'] is None
    records = client.get('/api/v1/admin/bootstrap').json()
    assert len([item for item in records['students'] if item['username'] == 'test.learner']) == 1
    assert len([item for item in records['payments'] if item['studentId'] == enrolled.json()['student']['id']]) == 1
    assert client.post('/api/v1/admin/students', json=dict(payload, operationId=str(uuid4()))).status_code == 409
    login(client, username='test.learner', password=password)
    assert client.get('/api/v1/student/dashboard').json()['code'] == 'PASSWORD_CHANGE_REQUIRED'
    assert client.post('/api/v1/auth/change-password', json={'currentPassword': 'incorrect', 'newPassword': 'A fresh password!123'}).status_code == 400
    changed = client.post('/api/v1/auth/change-password', json={'currentPassword': password, 'newPassword': 'A fresh password!123'})
    assert changed.status_code == 200
    assert changed.json()['mustChangePassword'] is False
    assert client.get('/api/v1/student/dashboard').status_code == 200


def test_expired_access_and_suspension_are_enforced(client):
    login(client, username='rohit.j', password='Student@12345')
    assert client.get('/api/v1/student/history').status_code == 200
    assert client.post('/api/v1/tests/pol/start').status_code == 403
    login(client, teacher=True)
    assert client.patch('/api/v1/admin/students/ST001', json={'status': 'Suspended'}).status_code == 200
    assert client.post('/api/v1/auth/login', json={'username': 'student.demo', 'password': 'Student@12345'}).status_code == 401


def test_exam_revisions_scoring_and_answer_key_boundary(client):
    login(client)
    attempt = start(client)
    assert start(client)['id'] == attempt['id']
    assert client.post('/api/v1/tests/his/start').status_code == 409
    assert all(set(question) == {'id', 'subject', 'topic', 'question', 'options'} for question in attempt['questions'])
    assert client.get(f"/api/v1/attempts/{attempt['id']}/review").status_code == 409
    payload = {'revision': 0, 'answers': {'POL1': 2, 'POL2': 3}, 'marked': ['POL3'], 'current': 2, 'visited': ['POL1', 'POL2', 'POL3']}
    saved = client.patch(f"/api/v1/attempts/{attempt['id']}/answers", json=payload)
    assert saved.status_code == 200
    assert saved.json()['revision'] == 1
    assert client.patch(f"/api/v1/attempts/{attempt['id']}/answers", json=payload).status_code == 409
    submitted = client.post(f"/api/v1/attempts/{attempt['id']}/submit", json=dict(payload, revision=1))
    assert submitted.status_code == 200, submitted.text
    result = submitted.json()['result']
    assert (result['score'], result['correct'], result['incorrect'], result['skipped']) == (0.75, 1, 1, 2)
    repeated = client.post(f"/api/v1/attempts/{attempt['id']}/submit", json=dict(payload, revision=1))
    assert repeated.json()['result'] == result
    assert client.get(f"/api/v1/attempts/{attempt['id']}/review").json()[0]['answer'] == 2


def test_expiry_ignores_late_answers_and_result_is_stable(client):
    login(client)
    attempt = start(client)
    async def expire(unit):
        document = await unit.get('attempts', attempt['id'])
        document['deadline'] = time.time() - 1
        await unit.put('attempts', document)
    execute(client, expire)
    response = client.post(f"/api/v1/attempts/{attempt['id']}/submit", json={'revision': 0, 'answers': {'POL1': 2}})
    assert response.status_code == 200
    assert response.json()['result']['score'] == 0
    assert response.json()['result']['skipped'] == 4


def test_ownership_and_invalid_answer_positions(client):
    login(client)
    attempt = start(client)
    assert client.patch(f"/api/v1/attempts/{attempt['id']}/answers", json={'revision': 0, 'answers': {'not-in-test': 0}}).status_code == 422
    assert client.patch(f"/api/v1/attempts/{attempt['id']}/answers", json={'revision': 0, 'answers': {'POL1': 4}}).status_code == 422
    login(client, username='aditi.d', password='Student@12345')
    assert client.get(f"/api/v1/attempts/{attempt['id']}").status_code == 404
    assert client.get(f"/api/v1/attempts/{attempt['id']}/result").status_code == 404


def test_refresh_token_replay_revokes_the_session_family(client):
    login(client)
    old = client.cookies.get('academy_refresh')
    assert client.post('/api/v1/auth/refresh').status_code == 200
    assert client.cookies.get('academy_refresh') != old
    replay = client.post('/api/v1/auth/refresh', headers={'Cookie': f'academy_refresh={old}'})
    assert replay.status_code == 401
    assert client.get('/api/v1/auth/me').status_code == 401


def test_questions_are_versioned_and_publishing_validates_count(client):
    login(client, teacher=True)
    original = client.get('/api/v1/admin/bootstrap').json()['questions'][0]
    payload = {key: original[key] for key in ('subject', 'topic', 'question', 'options', 'answer', 'explanation', 'source', 'reviewed')}
    payload['question'] += ' Updated wording.'
    updated = client.patch(f"/api/v1/admin/questions/{original['id']}", json=payload)
    assert updated.status_code == 200, updated.text
    assert updated.json()['id'] != original['id']
    assert updated.json()['version'] == 2
    assert client.post('/api/v1/admin/tests/pol/publish').status_code == 422


def test_csrf_origin_and_validation_do_not_echo_credentials(client):
    rejected = client.post('/api/v1/auth/login', json={'username': 'student.demo', 'password': 'Student@12345'}, headers={'Origin': 'https://untrusted.example'})
    assert rejected.status_code == 403
    validation = client.post('/api/v1/auth/login', json={'username': 'x', 'password': 'sensitive-input'})
    assert validation.status_code == 422
    assert 'sensitive-input' not in validation.text


def test_database_survives_restart(application_factory):
    with TestClient(application_factory()) as first:
        login(first, teacher=True)
        assert first.patch('/api/v1/admin/students/ST001', json={'name': 'Persistent Learner'}).status_code == 200
    with TestClient(application_factory()) as second:
        login(second, teacher=True)
        assert any(student['name'] == 'Persistent Learner' for student in second.get('/api/v1/admin/bootstrap').json()['students'])


def test_password_reset_prevents_old_refresh_from_restoring_access(client):
    login(client)
    old_refresh = client.cookies.get('academy_refresh')
    login(client, teacher=True)
    response = client.post('/api/v1/admin/students/ST001/reset-password')
    assert response.status_code == 200
    rejected = client.post('/api/v1/auth/refresh', headers={'Cookie': f'academy_refresh={old_refresh}'})
    assert rejected.status_code == 401
    login(client, username='student.demo', password=response.json()['temporaryPassword'])
    assert client.get('/api/v1/auth/me').json()['mustChangePassword'] is True


def test_csv_preview_import_duplicate_protection_and_server_schema(client):
    login(client, teacher=True)
    text = 'subject,topic,question,option_a,option_b,option_c,option_d,correct_option,explanation,source,reviewed\nPOL,Constitution,Which number is shown as option A?,First,Second,Third,Fourth,0,The first option is A.,Original test,true\n'
    preview = client.post('/api/v1/admin/questions/import', json={'csv': '\ufeff' + text, 'preview': True})
    assert preview.status_code == 200
    assert preview.json()['valid'] == 1 and preview.json()['imported'] == 0
    imported = client.post('/api/v1/admin/questions/import', json={'csv': text, 'preview': False})
    assert imported.json()['imported'] == 1
    repeated = client.post('/api/v1/admin/questions/import', json={'csv': text, 'preview': False})
    assert repeated.json()['imported'] == 0 and repeated.json()['errors']
    assert client.post('/api/v1/admin/questions/import', json={'csv': ['invalid']}).status_code == 422


def test_csv_missing_cells_and_duplicate_diagnostics_preserve_rows_and_records(client):
    import csv
    import io

    login(client, teacher=True)
    before = client.get('/api/v1/admin/bootstrap').json()['questions']
    existing = before[0]
    stream = io.StringIO(newline='')
    writer = csv.writer(stream)
    writer.writerow(['subject', 'topic', 'question', 'option_a', 'option_b', 'option_c', 'option_d', 'correct_option', 'explanation', 'reviewed'])
    writer.writerow(['CA', 'Incomplete', 'This row is missing option and answer cells'])
    writer.writerow([existing['subject'], existing['topic'], existing['question'], *existing['options'], 'A', existing['explanation'], 'false'])
    writer.writerow(['CA', 'New content', 'A new question for import diagnostics?', 'First', 'Second', 'Third', 'Fourth', 'A', 'Explanation for a new question.'])
    writer.writerow(['CA', 'New content', 'A new question for import diagnostics?', 'First', 'Second', 'Third', 'Fourth', '0', 'Explanation for a new question.', 'false'])
    for preview in (True, False):
        response = client.post('/api/v1/admin/questions/import', json={'csv': stream.getvalue(), 'preview': preview})
        assert response.status_code == 200
        data = response.json()
        assert data['imported'] == 0
        assert [error['row'] for error in data['errors']] == [2, 3, 5]
        assert data['errors'][1]['existingQuestionId'] == existing['id']
        assert data['errors'][1]['duplicateType'] == 'existing'
        assert data['errors'][2]['firstRow'] == 4
        assert data['errors'][2]['duplicateType'] == 'batch'
    after = client.get('/api/v1/admin/bootstrap').json()['questions']
    assert after == before


def test_server_keeps_negative_scores_and_rejects_boolean_answers(client):
    login(client)
    attempt = start(client)
    assert client.patch(f"/api/v1/attempts/{attempt['id']}/answers", json={'revision': 0, 'answers': {'POL1': True}}).status_code == 422
    result = client.post(f"/api/v1/attempts/{attempt['id']}/submit", json={'revision': 0, 'answers': {'POL1': 0, 'POL2': 0, 'POL3': 1, 'POL4': 0}})
    assert result.status_code == 200
    assert result.json()['result']['score'] == -1
