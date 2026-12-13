import json
import secrets
import time
from datetime import datetime, timezone, timedelta
from pathlib import Path
from uuid import uuid4
from .security import audit, fail, passwords


def iso(value):
    return datetime.fromtimestamp(value, timezone.utc).isoformat()


def end_of_date(value):
    try:
        return datetime.strptime(value, '%Y-%m-%d').replace(tzinfo=timezone(timedelta(hours=5, minutes=30))).timestamp() + 86400
    except (ValueError, TypeError):
        fail(422, 'Provide a valid date in YYYY-MM-DD format.')


async def subscription(unit, user):
    records = await unit.find('subscriptions', studentId=user['id'])
    latest = max(records, key=lambda item: item['createdAt'], default=None)
    active = bool(latest and not latest.get('revoked') and latest['startsAt'] <= time.time() < latest['expiresAt'] and user['status'] == 'Active')
    return {**(latest or {}), 'active': active, 'status': 'Suspended' if user['status'] != 'Active' or (latest and latest.get('revoked')) else 'Active' if active else 'Expired', 'expires': iso(latest['expiresAt'] - 1)[:10] if latest else '', 'starts': iso(latest['startsAt'])[:10] if latest else ''}


async def require_subscription(unit, user, existing=False):
    sub = await subscription(unit, user)
    if sub['status'] == 'Suspended' or (not existing and not sub['active']):
        fail(403, 'Your course access is unavailable. Please contact your teacher.', 'SUBSCRIPTION_EXPIRED')
    return sub


async def student_record(unit, user):
    sub = await subscription(unit, user)
    attempts = await history(unit, user['id'])
    average = round(sum(item['score'] / item['total'] * 100 for item in attempts) / len(attempts), 1) if attempts else 0
    return {'id': user['id'], 'name': user['name'], 'username': user['username'], 'initials': ''.join(part[0] for part in user['name'].split()[:2]), 'joined': iso(user['createdAt'])[:10], 'expires': sub['expires'], 'status': sub['status'], 'attempts': len(attempts), 'average': average, 'color': user.get('color', 'blue')}


def public_question(question):
    return {key: question[key] for key in ('id', 'subject', 'topic', 'question', 'options')}


async def attempt_questions(unit, attempt):
    questions = await unit.get_many('questions', attempt['questionIds'])
    if len(questions) != len(attempt['questionIds']):
        fail(503, 'Some test content is temporarily unavailable. Please contact your teacher.', 'CONTENT_UNAVAILABLE')
    return questions


async def finalize(unit, attempt):
    if attempt['status'] == 'COMPLETED':
        return attempt
    correct = incorrect = 0
    breakdown = {}
    for question in await attempt_questions(unit, attempt):
        key = question['id']
        row = breakdown.setdefault(question['subject'], {'subject': question['subject'], 'correct': 0, 'incorrect': 0, 'skipped': 0, 'total': 0})
        row['total'] += 1
        answer = attempt['answers'].get(key)
        if answer is None:
            row['skipped'] += 1
        elif answer == question['answer']:
            correct += 1
            row['correct'] += 1
        else:
            incorrect += 1
            row['incorrect'] += 1
    total = len(attempt['questionIds'])
    completed = min(time.time(), attempt['deadline'])
    result = {'id': attempt['id'], 'testId': attempt['testId'], 'title': attempt['title'], 'completedAt': iso(completed), 'correct': correct, 'incorrect': incorrect, 'skipped': total - correct - incorrect, 'total': total, 'score': (correct * 4 - incorrect) / 4, 'accuracy': round(correct / (correct + incorrect) * 100, 2) if correct + incorrect else 0, 'seconds': max(0, round(completed - attempt['startedAt'])), 'answers': attempt['answers'], 'questionIds': attempt['questionIds'], 'breakdown': list(breakdown.values()), 'demo': attempt.get('demo', False)}
    attempt.update(status='COMPLETED', result=result, submittedAt=time.time())
    await unit.put('attempts', attempt)
    return attempt


async def own_attempt(unit, user, attempt_id):
    attempt = await unit.get('attempts', attempt_id)
    if not attempt or (user['role'] != 'admin' and attempt['studentId'] != user['id']):
        fail(404, 'This attempt is unavailable.')
    if attempt['status'] == 'IN_PROGRESS' and attempt['deadline'] <= time.time():
        await finalize(unit, attempt)
    return attempt


async def attempt_response(unit, attempt):
    questions = [public_question(question) for question in await attempt_questions(unit, attempt)]
    return {key: value for key, value in attempt.items() if key not in ('studentId', 'subscriptionId')} | {'questions': questions, 'serverNow': time.time(), 'startedAt': attempt['startedAt'] * 1000, 'deadline': attempt['deadline'] * 1000}


def save_response(attempt):
    """Acknowledge a write without reading or retransmitting the question bank."""
    response = {key: attempt[key] for key in ('id', 'status', 'revision')}
    response.update(serverNow=time.time(), deadline=attempt['deadline'] * 1000)
    if attempt['status'] == 'COMPLETED':
        response['result'] = attempt['result']
    return response


async def start_attempt(unit, user, test_id, settings):
    sub = await require_subscription(unit, user)
    active = await unit.find('attempts', studentId=user['id'], status='IN_PROGRESS')
    if active:
        current = active[0]
        if current['deadline'] <= time.time():
            await finalize(unit, current)
        elif current['testId'] == test_id:
            return await attempt_response(unit, current)
        else:
            fail(409, 'Finish your current test before starting another.', 'ACTIVE_ATTEMPT_EXISTS')
    test = await unit.get('tests', test_id)
    if not test or test.get('superseded') or test['status'] not in ('PUBLISHED', 'DEMO') or (test['status'] == 'DEMO' and not settings.seed_demo):
        fail(404, 'This test is not available yet.')
    if not test['questionIds']:
        fail(409, 'The teacher has not added questions to this test yet.')
    attempt = {'id': str(uuid4()), 'studentId': user['id'], 'testId': test_id, 'title': test['title'], 'questionIds': list(test['questionIds']), 'subscriptionId': sub['id'], 'startedAt': time.time(), 'deadline': time.time() + test['durationSeconds'], 'status': 'IN_PROGRESS', 'answers': {}, 'marked': [], 'visited': [test['questionIds'][0]], 'current': 0, 'revision': 0, 'demo': test.get('demo', False)}
    await unit.put('attempts', attempt, create=True)
    return await attempt_response(unit, attempt)


async def save_attempt(unit, user, attempt_id, data, submit=False):
    await require_subscription(unit, user, existing=True)
    attempt = await own_attempt(unit, user, attempt_id)
    if attempt['status'] == 'COMPLETED':
        return save_response(attempt)
    if data.revision != attempt['revision']:
        fail(409, 'A newer answer revision exists. Reload the saved attempt to continue.', 'REVISION_CONFLICT')
    allowed = set(attempt['questionIds'])
    if not set(data.answers) <= allowed or not set(data.marked) <= allowed or not set(data.visited) <= allowed or data.current >= len(allowed):
        fail(422, 'Answers must reference questions in this attempt.')
    for key, answer in data.answers.items():
        if answer is None:
            attempt['answers'].pop(key, None)
        else:
            attempt['answers'][key] = answer
    attempt.update(marked=list(set(data.marked)), visited=list(set(data.visited)), current=data.current, revision=attempt['revision'] + 1)
    await unit.put('attempts', attempt)
    if submit:
        await finalize(unit, attempt)
    return save_response(attempt)


async def history(unit, user_id):
    attempts = await unit.find('attempts', studentId=user_id)
    for attempt in attempts:
        if attempt['status'] == 'IN_PROGRESS' and attempt['deadline'] <= time.time():
            await finalize(unit, attempt)
    return sorted([item['result'] for item in attempts if item['status'] == 'COMPLETED'], key=lambda item: item['completedAt'], reverse=True)


async def student_dashboard(unit, user):
    results = await history(unit, user['id'])
    active = await unit.find('attempts', studentId=user['id'], status='IN_PROGRESS')
    subjects = await unit.find('subjects')
    questions = await unit.find('questions')
    for subject in subjects:
        qids = {q['id'] for q in questions if q['subject'] == subject['code'] and not q.get('archived')}
        done = {key for result in results for key in result['answers'] if key in qids}
        subject['progress'] = round(len(done) / len(qids) * 100) if qids else 0
        subject['questionCount'] = len(qids)
    tests = await unit.find('tests')
    tests = [dict(test, questionCount=len(test['questionIds'])) for test in tests if test['status'] in ('PUBLISHED', 'DEMO') and not test.get('superseded')]
    days = []
    today = datetime.now(timezone(timedelta(hours=5, minutes=30))).date()
    for offset in range(6, -1, -1):
        day = today - timedelta(days=offset)
        count = sum(result['correct'] + result['incorrect'] for result in results if datetime.fromisoformat(result['completedAt']).astimezone(timezone(timedelta(hours=5, minutes=30))).date() == day)
        days.append({'day': day.strftime('%a'), 'questions': count})
    total = len(results)
    average = round(sum(result['score'] / result['total'] * 100 for result in results) / total, 1) if total else 0
    return {'subjects': subjects, 'tests': tests, 'history': results, 'subscription': await subscription(unit, user), 'activeAttempt': await attempt_response(unit, active[0]) if active else None, 'weeklyActivity': days, 'stats': {'completed': total, 'average': average, 'practiced': sum(result['correct'] + result['incorrect'] for result in results)}, 'demo': user.get('demo', False)}


async def admin_bootstrap(unit):
    students = [await student_record(unit, user) for user in await unit.find('users', role='student')]
    payments = await unit.find('payments')
    events = await unit.find('audit')
    performance = []
    completed = await unit.find('attempts', status='COMPLETED')
    for subject in await unit.find('subjects'):
        rows = [row for attempt in completed for row in attempt['result'].get('breakdown', []) if row['subject'] == subject['code']]
        count = sum(row['total'] for row in rows)
        score = sum(row['correct'] - row['incorrect'] * .25 for row in rows)
        performance.append({'subject': subject['code'], 'average': round(score / count * 100, 1) if count else 0})
    return {'students': sorted(students, key=lambda item: item['joined'], reverse=True), 'payments': sorted(payments, key=lambda item: item['paid'], reverse=True), 'questions': [question for question in await unit.find('questions') if question.get('isCurrent', True)], 'tests': [dict(test, questionCount=len(test['questionIds'])) for test in await unit.find('tests')], 'subjectPerformance': performance, 'audit': [dict(event, time=iso(event['time'])) for event in sorted(events, key=lambda item: item['time'], reverse=True)[:200]]}


async def payment_record(unit, actor, user, amount, method, paid, reference, operation_id):
    record = {'id': str(uuid4()), 'studentId': user['id'], 'student': user['name'], 'amountPaise': round(amount * 100), 'amount': round(amount, 2), 'method': method, 'paid': paid, 'reference': reference, 'teacher': actor['name'], 'verifiedBy': actor['id'], 'status': 'Verified', 'operationId': operation_id}
    await unit.put('payments', record, create=True)
    return record


async def enroll(unit, actor, data):
    previous = await unit.get('operations', data.operationId)
    if previous:
        if previous['kind'] != 'enrollment' or previous['actorId'] != actor['id']:
            fail(409, 'This operation identifier has already been used.')
        return {'student': await student_record(unit, await unit.get('users', previous['studentId'])), 'temporaryPassword': None, 'replayed': True}
    if end_of_date(data.expires) <= time.time():
        fail(422, 'Choose an access expiry in the future.')
    username = data.username.casefold()
    if await unit.find('users', username=username):
        fail(409, 'This username is already in use.')
    password = data.password if data.password is not None else secrets.token_urlsafe(15)
    user = {'id': str(uuid4()), 'name': data.name, 'username': username, 'role': 'student', 'status': 'Active', 'mustChangePassword': True, 'passwordHash': passwords.hash(password), 'tokenVersion': 1, 'createdAt': time.time(), 'createdBy': actor['id']}
    await unit.put('users', user, create=True)
    payment = await payment_record(unit, actor, user, data.amount, data.method, iso(time.time())[:10], '', data.operationId)
    await unit.put('subscriptions', {'id': str(uuid4()), 'studentId': user['id'], 'startsAt': time.time(), 'expiresAt': end_of_date(data.expires), 'createdAt': time.time(), 'revoked': False, 'paymentId': payment['id'], 'operationId': data.operationId}, create=True)
    await unit.put('operations', {'id': data.operationId, 'kind': 'enrollment', 'studentId': user['id'], 'actorId': actor['id']}, create=True)
    await audit(unit, actor, 'Student enrolled', f"Created account and verified payment for {user['name']}")
    return {'student': await student_record(unit, user), 'temporaryPassword': password}


async def renew(unit, actor, student_id, data):
    user = await unit.get('users', student_id)
    if not user or user['role'] != 'student':
        fail(404, 'Student not found.')
    old = await unit.get('operations', data.operationId)
    if old:
        if old.get('studentId') != student_id or old.get('kind') != 'renewal' or old.get('actorId') != actor['id']:
            fail(409, 'This operation identifier has already been used.')
        return await student_record(unit, user)
    current = await subscription(unit, user)
    if end_of_date(data.expires) <= max(time.time(), current.get('expiresAt', 0)):
        fail(422, 'Renewal must extend beyond the current expiry and today.')
    payment = await payment_record(unit, actor, user, data.amount, data.method, iso(time.time())[:10], 'Subscription renewal', data.operationId)
    await unit.put('subscriptions', {'id': str(uuid4()), 'studentId': student_id, 'startsAt': min(time.time(), current.get('expiresAt', time.time())), 'expiresAt': end_of_date(data.expires), 'createdAt': time.time(), 'revoked': False, 'paymentId': payment['id'], 'operationId': data.operationId}, create=True)
    await unit.put('operations', {'id': data.operationId, 'kind': 'renewal', 'studentId': student_id, 'actorId': actor['id']}, create=True)
    await audit(unit, actor, 'Subscription renewed', f"{user['name']}: valid until {data.expires}")
    return await student_record(unit, user)


async def seed(unit, demo):
    fixture_name = 'demo.json' if demo else 'catalog.json'
    fixture = json.loads((Path(__file__).resolve().parents[1] / 'fixtures' / fixture_name).read_text(encoding='utf-8'))
    for subject in fixture['subjects']:
        if not await unit.get('subjects', subject['code']):
            await unit.put('subjects', dict(subject, id=subject['code'], progress=0), create=True)
    for test in fixture['tests']:
        if await unit.get('tests', test['id']):
            continue
        if not demo:
            ids = []
        elif test['type'] == 'mock':
            ids = [q['id'] for index, q in enumerate(fixture['questions']) if (index % 4 < 2) == (test['id'] == 'mock-01')]
        else:
            ids = [q['id'] for q in fixture['questions'] if q['subject'] == test['subject']]
        await unit.put('tests', dict(test, questionIds=ids if demo else [], durationSeconds=3600, status='DEMO' if demo else 'DRAFT', demo=demo, version=1), create=True)
    if not demo or await unit.get('operations', 'demo-seeded-v1'):
        return
    for question in fixture['questions']:
        await unit.put('questions', dict(question, source='Original development sample; teacher review required', reviewed=False, archived=False, isCurrent=True, version=1), create=True)
    teachers = [('teacher.shreya', 'Shreya Deshmukh'), ('teacher.anil', 'Anil Patil'), ('teacher.meera', 'Meera Kulkarni')]
    teacher_hash = passwords.hash('Teacher@12345')
    for username, name in teachers:
        await unit.put('users', {'id': username, 'username': username, 'name': name, 'role': 'admin', 'status': 'Active', 'mustChangePassword': False, 'tokenVersion': 1, 'createdAt': time.time(), 'passwordHash': teacher_hash, 'demo': True}, create=True)
    student_hash = passwords.hash('Student@12345')
    actor = await unit.get('users', 'teacher.shreya')
    for index, record in enumerate(fixture['students']):
        user = {'id': record['id'], 'username': 'student.demo' if index == 0 else record['username'], 'name': record['name'], 'role': 'student', 'status': 'Suspended' if record['status'] == 'Suspended' else 'Active', 'mustChangePassword': False, 'passwordHash': student_hash, 'tokenVersion': 1, 'createdAt': time.time() - (index + 10) * 86400, 'color': record['color'], 'demo': True}
        await unit.put('users', user, create=True)
        expiration = time.time() + (90 if record['status'] != 'Expired' else -2) * 86400
        payment = await payment_record(unit, actor, user, 1500, 'UPI', iso(time.time() - 10 * 86400)[:10], 'Seeded sample record', f"seed-{user['id']}")
        await unit.put('subscriptions', {'id': f"seed-sub-{user['id']}", 'studentId': user['id'], 'startsAt': time.time() - 10 * 86400, 'expiresAt': expiration, 'createdAt': time.time() - 10 * 86400, 'revoked': False, 'paymentId': payment['id']}, create=True)
        if index == 0:
            for offset, test_id in enumerate(('pol', 'gs1', 'his', 'geo')):
                test = await unit.get('tests', test_id)
                answers = {key: (await unit.get('questions', key))['answer'] if position != 2 else ((await unit.get('questions', key))['answer'] + 1) % 4 for position, key in enumerate(test['questionIds'][:3])}
                started = time.time() - (offset + 1) * 86400
                attempt = {'id': str(uuid4()), 'studentId': user['id'], 'testId': test_id, 'title': test['title'], 'questionIds': test['questionIds'], 'startedAt': started, 'deadline': started + 1800, 'answers': answers, 'status': 'IN_PROGRESS', 'revision': 1, 'marked': [], 'visited': list(answers), 'current': 0, 'demo': True}
                await finalize(unit, attempt)
    await audit(unit, actor, 'Development data prepared', 'Seeded sample students, payments and 32 original questions.')
    await unit.put('operations', {'id': 'demo-seeded-v1'}, create=True)
