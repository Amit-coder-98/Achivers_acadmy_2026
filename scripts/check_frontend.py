"""Check SPA deep links, served JS imports and authenticated development API reads."""
import argparse
import json
from pathlib import Path
import subprocess

import httpx

ROUTES = (
    '/', '/practice', '/practice/pol', '/mock-tests', '/performance', '/history',
    '/profile', '/results/route-check', '/exam/pol', '/change-password', '/admin', '/admin/students',
    '/admin/subscriptions', '/admin/payments', '/admin/questions', '/admin/tests',
    '/admin/reports', '/admin/audit', '/admin/settings', '/login', '/welcome',
    '/privacy', '/terms', '/admin/results/route-check', '/not-a-page',
)


def checked(response):
    if response.status_code != 200:
        raise RuntimeError(f'{response.request.url.path}: HTTP {response.status_code}')
    return response


def check_modules(base):
    with httpx.Client(timeout=20) as client:
        for path in ROUTES:
            response = checked(client.get(base + path))
            if 'text/html' not in response.headers.get('content-type', ''):
                raise RuntimeError(path + ': SPA page was not served as HTML.')
    print(f'SPA deep links: {len(ROUTES)} passed.')
    helper = Path(__file__).with_name('check_frontend_modules.mjs')
    result = subprocess.run(['node', str(helper), base], text=True, capture_output=True, timeout=180)
    if result.returncode:
        raise RuntimeError((result.stderr or result.stdout).strip())
    print(result.stdout.strip())


def capture_data(base):
    with httpx.Client(base_url=base + '/api/v1/', timeout=35) as client:
        if not checked(client.get('health')).json().get('demoEnabled'):
            raise RuntimeError('Authenticated fixture capture is allowed only in seeded development mode.')
        student_user = checked(client.post('auth/login', json={'username': 'student.demo', 'password': 'Student@12345'})).json()
        try:
            student = checked(client.get('student/dashboard')).json()
            checked(client.get('student/dashboard'))
            if not student['history']:
                raise RuntimeError('A completed demo attempt is needed to capture result and review fixtures.')
            result_id = student['history'][0]['id']
            result = checked(client.get(f'attempts/{result_id}/result')).json()
            review = checked(client.get(f'attempts/{result_id}/review')).json()
        finally:
            client.post('auth/logout')
        teacher_user = checked(client.post('auth/login', json={'username': 'teacher.shreya', 'password': 'Teacher@12345'})).json()
        try:
            admin = checked(client.get('admin/bootstrap')).json()
            checked(client.get('admin/bootstrap'))
        finally:
            client.post('auth/logout')
    output = Path(__file__).resolve().parents[1] / 'frontend' / 'test-artifacts' / 'route-fixtures.json'
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(json.dumps({'studentUser': student_user, 'teacherUser': teacher_user, 'student': student, 'admin': admin, 'result': result, 'review': review}), encoding='utf-8')
    print('Student/teacher authentication, data refresh, results and review reads: passed.')
    print('Development fixtures saved in ignored frontend/test-artifacts/route-fixtures.json. No credentials or cookies saved.')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--base-url', default='http://127.0.0.1:5173')
    parser.add_argument('--capture-fixtures', action='store_true', help='Read authenticated demo data into an ignored local file for route tests.')
    args = parser.parse_args()
    try:
        base = args.base_url.rstrip('/')
        check_modules(base)
        if args.capture_fixtures:
            capture_data(base)
    except (httpx.HTTPError, RuntimeError) as error:
        print('Frontend verification failed: ' + (str(error) if isinstance(error, RuntimeError) else type(error).__name__))
        raise SystemExit(1)
