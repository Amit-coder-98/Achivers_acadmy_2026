"""Exercise the real local API through Vite. Writes one labelled development student."""
import secrets
import argparse
from datetime import datetime, timedelta, timezone
from uuid import uuid4
import httpx

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--base-url', default='http://127.0.0.1:5173/api/v1')
base = parser.parse_args().base_url.rstrip('/')
headers = {'Origin': 'http://127.0.0.1:5173'}


def checked(response):
    assert response.status_code == 200, f'{response.request.url.path}: {response.status_code} {response.text[:300]}'
    return response.json()


with httpx.Client(base_url=base + '/', headers=headers, timeout=30) as teacher, httpx.Client(base_url=base + '/', headers=headers, timeout=30) as student:
    assert checked(teacher.get('health'))['demoEnabled'], 'This smoke check may only run against seeded development data.'
    checked(teacher.post('auth/login', json={'username': 'teacher.shreya', 'password': 'Teacher@12345'}))
    username = 'workflow.check.' + uuid4().hex[:8]
    enrollment = checked(teacher.post('admin/students', json={'operationId': str(uuid4()), 'name': 'Workflow Check Student', 'username': username, 'expires': (datetime.now(timezone.utc) + timedelta(days=90)).date().isoformat(), 'amount': 1500, 'method': 'UPI', 'verified': True}))
    signed_in = checked(student.post('auth/login', json={'username': username, 'password': enrollment['temporaryPassword']}))
    assert signed_in['mustChangePassword']
    assert student.get('student/dashboard').status_code == 403
    checked(student.post('auth/change-password', json={'currentPassword': enrollment['temporaryPassword'], 'newPassword': secrets.token_urlsafe(24)}))
    dashboard = checked(student.get('student/dashboard'))
    assert len(dashboard['subjects']) == 8 and dashboard['subscription']['active']
    attempt = checked(student.post('tests/pol/start'))
    assert all(set(question) == {'id', 'subject', 'topic', 'question', 'options'} for question in attempt['questions'])
    question_id = attempt['questions'][0]['id']
    payload = {'revision': attempt['revision'], 'answers': {question_id: 0}, 'marked': [question_id], 'current': 0, 'visited': [question_id]}
    saved = checked(student.patch(f"attempts/{attempt['id']}/answers", json=payload))
    assert set(saved) == {'id', 'status', 'revision', 'serverNow', 'deadline'}
    restored = checked(student.get(f"attempts/{attempt['id']}"))
    assert restored['deadline'] == attempt['deadline'] and restored['answers'][question_id] == 0
    assert student.get(f"attempts/{attempt['id']}/review").status_code == 409
    submitted = checked(student.post(f"attempts/{attempt['id']}/submit", json=dict(payload, revision=saved['revision'])))
    review = checked(student.get(f"attempts/{attempt['id']}/review"))
    correct = int(review[0]['answer'] == 0)
    assert submitted['result']['score'] == (1 if correct else -.25)
    reports = checked(teacher.get(f"admin/students/{enrollment['student']['id']}/attempts"))
    assert reports[0]['id'] == attempt['id']
    academy = checked(teacher.get('admin/bootstrap'))
    assert len([payment for payment in academy['payments'] if payment['studentId'] == enrollment['student']['id']]) == 1
    assert any(item['id'] == enrollment['student']['id'] and item['attempts'] == 1 for item in academy['students'])
    checked(student.post('auth/logout'))
    assert student.get('student/dashboard').status_code == 401
    checked(teacher.post('auth/logout'))
    print('Real HTTP workflow passed: teacher login -> enrollment + payment -> first password change -> student dashboard -> start -> save -> resume -> server score -> answer review -> teacher report -> logout.')
