import csv
import io
import secrets
import time
from contextlib import asynccontextmanager
from uuid import uuid4
from fastapi import FastAPI, Request, Response, HTTPException, Query
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse, FileResponse
from pathlib import Path
from fastapi.middleware.cors import CORSMiddleware
from pymongo.errors import PyMongoError
from .config import Settings
from .database import Database, Conflict
from . import academy as service
from .schemas import Login, PasswordChange, Enrollment, Renewal, StudentUpdate, PaymentInput, QuestionInput, AnswerSave, TestUpdate, CSVImport
from .security import authenticate, audit, fail, passwords, DUMMY_HASH, public_user, issue_session, set_cookies, token_hash


def create_app(settings=None, database=None):
    settings = settings or Settings()
    if settings.qa_preview and (settings.production or settings.mongodb_uri or not settings.seed_demo):
        raise RuntimeError('Testing preview requires local storage and development demo accounts.')
    key = settings.signing_key()
    database = database if database is not None else Database(settings)

    @asynccontextmanager
    async def lifespan(app):
        try:
            await database.open()
            if settings.production and await database.run(lambda unit: unit.find('users', demo=True)):
                raise RuntimeError('The production database contains demo accounts. Select the clean production database.')
            if settings.qa_preview:
                marker = await database.run(lambda unit: unit.get('operations', 'qa-preview-source-v1'))
                if not marker or not marker.get('sourceHash'):
                    raise RuntimeError('Prepare the separate testing copy with npm run dev:qa first.')
            await database.run(lambda unit: service.seed(unit, settings.seed_demo))
            yield
        finally:
            await database.close()

    app = FastAPI(title='Achivers Academy API', version='1.0.0', lifespan=lifespan,
                  docs_url=None if settings.production else '/docs',
                  redoc_url=None if settings.production else '/redoc',
                  openapi_url=None if settings.production else '/openapi.json')
    app.state.database, app.state.settings = database, settings
    app.add_middleware(CORSMiddleware, allow_origins=settings.origins, allow_credentials=True, allow_methods=['GET', 'POST', 'PATCH'], allow_headers=['Content-Type', 'X-Requested-With'])

    @app.middleware('http')
    async def request_policy(request, call_next):
        request_id = str(uuid4())
        if request.method not in ('GET', 'HEAD', 'OPTIONS'):
            origin = request.headers.get('origin')
            if origin and origin not in settings.origins:
                return JSONResponse({'code': 'ORIGIN_REJECTED', 'message': 'This request origin is not allowed.', 'request_id': request_id}, status_code=403)
            try:
                if int(request.headers.get('content-length', '0')) > 1000000:
                    return JSONResponse({'code': 'PAYLOAD_TOO_LARGE', 'message': 'The request is too large.'}, status_code=413)
            except ValueError:
                return JSONResponse({'message': 'Invalid request length.'}, status_code=400)
        response = await call_next(request)
        response.headers['X-Request-ID'] = request_id
        response.headers['X-Content-Type-Options'] = 'nosniff'
        response.headers['Referrer-Policy'] = 'strict-origin-when-cross-origin'
        response.headers['Permissions-Policy'] = 'camera=(), microphone=(), geolocation=()'
        if settings.production:
            response.headers['Strict-Transport-Security'] = 'max-age=31536000; includeSubDomains'
            response.headers['Content-Security-Policy'] = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'"
        if request.url.path.startswith('/api/'):
            response.headers['Cache-Control'] = 'no-store'
        return response

    @app.exception_handler(HTTPException)
    async def api_error(request, error):
        detail = error.detail if isinstance(error.detail, dict) else {'code': 'REQUEST_FAILED', 'message': str(error.detail)}
        return JSONResponse(detail, status_code=error.status_code)

    @app.exception_handler(RequestValidationError)
    async def validation_error(request, error):
        # Never echo submitted passwords or answer payloads into validation responses.
        fields = ['.'.join(str(part) for part in item['loc'][1:]) for item in error.errors()]
        return JSONResponse({'code': 'VALIDATION_ERROR', 'message': 'Please check the request fields.', 'fields': fields}, status_code=422)

    @app.exception_handler(Conflict)
    async def conflict_error(request, error):
        return JSONResponse({'code': 'CONFLICT', 'message': 'This record changed or already exists. Refresh and retry.'}, status_code=409)

    @app.exception_handler(PyMongoError)
    async def database_error(request, error):
        return JSONResponse(
            {'code': 'DATABASE_UNAVAILABLE', 'message': 'The academy database is temporarily unavailable. Please retry shortly.'},
            status_code=503, headers={'Retry-After': '5'},
        )

    async def execute(request, operation, role=None, allow_change=False):
        async def transaction(unit):
            user = await authenticate(unit, request, key, role, allow_change)
            return await operation(unit, user)
        return await database.run(transaction)

    @app.get('/api/v1/health')
    async def health():
        return {'status': 'ok', 'demoEnabled': settings.seed_demo, 'qaPreview': settings.qa_preview, 'service': 'Achivers Academy'}

    @app.get('/api/v1/ready')
    async def ready():
        try:
            await database.check_ready()
        except Exception:
            return JSONResponse({'status': 'unavailable', 'code': 'DATABASE_UNAVAILABLE'}, status_code=503)
        return {'status': 'ready', 'database': 'mongodb' if settings.mongodb_uri else 'sqlite'}

    @app.post('/api/v1/auth/login')
    async def login(data: Login, request: Request, response: Response):
        async def throttle(unit):
            identity = token_hash((request.client.host if request.client else 'unknown') + data.username.casefold())
            record = await unit.get('rate_limits', identity) or {'id': identity, 'count': 0, 'until': time.time() + 900}
            if record['until'] < time.time():
                record.update(count=0, until=time.time() + 900)
            record['count'] += 1
            await unit.put('rate_limits', record)
            return record['count'] <= 15
        if not await database.run(throttle):
            fail(429, 'Too many sign-in attempts. Please try again later.', 'RATE_LIMITED')
        async def operation(unit):
            users = await unit.find('users', username=data.username.casefold())
            user = users[0] if users else None
            valid = passwords.verify(data.password, user['passwordHash'] if user else DUMMY_HASH)
            if not user or not valid or user['status'] == 'Suspended' or (settings.production and user.get('demo')):
                fail(401, 'The username or password is incorrect.')
            return await issue_session(unit, user, settings, key)
        session = await database.run(operation)
        set_cookies(response, session, settings)
        return session['user']

    @app.post('/api/v1/auth/refresh')
    async def refresh(request: Request, response: Response):
        async def operation(unit):
            rows = await unit.find('sessions', tokenHash=token_hash(request.cookies.get('academy_refresh', '')))
            if not rows:
                return None
            session = rows[0]
            if session['expires'] <= time.time():
                return None
            if session['revoked']:
                for relative in await unit.find('sessions', family=session['family']):
                    relative['revoked'] = True
                    await unit.put('sessions', relative)
                return None
            user = await unit.get('users', session['userId'])
            if not user or user['status'] != 'Active' or session.get('version') != user['tokenVersion']:
                return None
            session['revoked'] = True
            await unit.put('sessions', session)
            return await issue_session(unit, user, settings, key, session['family'])
        session = await database.run(operation)
        if not session:
            fail(401, 'Please sign in again.')
        set_cookies(response, session, settings)
        return session['user']

    @app.post('/api/v1/auth/logout')
    async def logout(request: Request, response: Response):
        async def operation(unit):
            for session in await unit.find('sessions', tokenHash=token_hash(request.cookies.get('academy_refresh', ''))):
                for relative in await unit.find('sessions', family=session['family']):
                    relative['revoked'] = True
                    await unit.put('sessions', relative)
        await database.run(operation)
        response.delete_cookie('academy_access', path='/api/v1')
        response.delete_cookie('academy_refresh', path='/api/v1')
        return {'message': 'Signed out.'}

    @app.get('/api/v1/auth/me')
    async def me(request: Request):
        async def operation(unit, user):
            return public_user(user)
        return await execute(request, operation, allow_change=True)

    @app.post('/api/v1/auth/change-password')
    async def change_password(data: PasswordChange, request: Request, response: Response):
        async def operation(unit, user):
            if not passwords.verify(data.currentPassword, user['passwordHash']):
                fail(400, 'Your current password is incorrect.')
            if data.currentPassword == data.newPassword:
                fail(422, 'Choose a new password that differs from the current password.')
            user.update(passwordHash=passwords.hash(data.newPassword), mustChangePassword=False, tokenVersion=user['tokenVersion'] + 1)
            await unit.put('users', user)
            for session in await unit.find('sessions', userId=user['id']):
                session['revoked'] = True
                await unit.put('sessions', session)
            await audit(unit, user, 'Password changed', 'Password updated and previous sessions revoked.')
            return await issue_session(unit, user, settings, key)
        session = await execute(request, operation, allow_change=True)
        set_cookies(response, session, settings)
        return session['user']

    @app.patch('/api/v1/auth/profile')
    async def profile(data: StudentUpdate, request: Request):
        async def operation(unit, user):
            if data.status:
                fail(403, 'Account status is managed by teachers.')
            if data.name:
                user['name'] = data.name
                await unit.put('users', user)
            return public_user(user)
        return await execute(request, operation)

    @app.get('/api/v1/student/dashboard')
    async def dashboard(request: Request):
        return await execute(request, service.student_dashboard, 'student')

    @app.get('/api/v1/student/history')
    async def student_history(request: Request):
        async def operation(unit, user):
            return await service.history(unit, user['id'])
        return await execute(request, operation, 'student')

    @app.get('/api/v1/student/subscription')
    async def student_subscription(request: Request):
        return await execute(request, service.subscription, 'student')

    @app.post('/api/v1/tests/{test_id}/start')
    async def start(test_id: str, request: Request):
        async def operation(unit, user):
            return await service.start_attempt(unit, user, test_id, settings)
        return await execute(request, operation, 'student')

    @app.get('/api/v1/attempts/active')
    async def active(request: Request):
        async def operation(unit, user):
            for attempt in await unit.find('attempts', studentId=user['id'], status='IN_PROGRESS'):
                attempt = await service.own_attempt(unit, user, attempt['id'])
                if attempt['status'] == 'IN_PROGRESS':
                    await service.require_subscription(unit, user, existing=True)
                    return await service.attempt_response(unit, attempt)
            return None
        return await execute(request, operation, 'student')

    @app.get('/api/v1/attempts/{attempt_id}')
    async def get_attempt(attempt_id: str, request: Request):
        async def operation(unit, user):
            attempt = await service.own_attempt(unit, user, attempt_id)
            if attempt['status'] == 'IN_PROGRESS':
                await service.require_subscription(unit, user, existing=True)
            return await service.attempt_response(unit, attempt)
        return await execute(request, operation, 'student')

    @app.patch('/api/v1/attempts/{attempt_id}/answers')
    async def save(attempt_id: str, data: AnswerSave, request: Request):
        async def operation(unit, user):
            return await service.save_attempt(unit, user, attempt_id, data)
        return await execute(request, operation, 'student')

    @app.post('/api/v1/attempts/{attempt_id}/submit')
    async def submit(attempt_id: str, data: AnswerSave, request: Request):
        async def operation(unit, user):
            return await service.save_attempt(unit, user, attempt_id, data, submit=True)
        return await execute(request, operation, 'student')

    @app.get('/api/v1/attempts/{attempt_id}/result')
    async def result(attempt_id: str, request: Request):
        async def operation(unit, user):
            attempt = await service.own_attempt(unit, user, attempt_id)
            if attempt['status'] != 'COMPLETED':
                fail(409, 'Submit the test before viewing its result.')
            return attempt['result']
        return await execute(request, operation)

    @app.get('/api/v1/attempts/{attempt_id}/review')
    async def review(attempt_id: str, request: Request):
        async def operation(unit, user):
            if user['role'] == 'student':
                await service.require_subscription(unit, user)
            attempt = await service.own_attempt(unit, user, attempt_id)
            if attempt['status'] != 'COMPLETED':
                fail(409, 'Submit the test before reviewing answers.')
            return [dict(question, selected=attempt['answers'].get(question['id'])) for question in await service.attempt_questions(unit, attempt)]
        return await execute(request, operation)

    @app.get('/api/v1/admin/bootstrap')
    async def bootstrap(request: Request):
        async def operation(unit, user):
            return await service.admin_bootstrap(unit)
        return await execute(request, operation, 'admin')

    @app.get('/api/v1/admin/students')
    async def students(request: Request, search: str = '', page: int = Query(1, ge=1), pageSize: int = Query(20, ge=1, le=100)):
        async def operation(unit, user):
            rows = [await service.student_record(unit, student) for student in await unit.find('users', role='student') if search.casefold() in (student['name'] + student['username']).casefold()]
            return {'items': rows[(page - 1) * pageSize:page * pageSize], 'total': len(rows), 'page': page}
        return await execute(request, operation, 'admin')

    @app.post('/api/v1/admin/students')
    async def enroll(data: Enrollment, request: Request):
        async def operation(unit, user):
            return await service.enroll(unit, user, data)
        return await execute(request, operation, 'admin')

    @app.patch('/api/v1/admin/students/{student_id}')
    async def update_student(student_id: str, data: StudentUpdate, request: Request):
        async def operation(unit, actor):
            user = await unit.get('users', student_id)
            if not user or user['role'] != 'student':
                fail(404, 'Student not found.')
            if data.name:
                user['name'] = data.name
            if data.status:
                user['status'] = data.status
                user['tokenVersion'] += 1
            await unit.put('users', user)
            await audit(unit, actor, 'Student updated', f"{user['name']}: {user['status']}")
            return await service.student_record(unit, user)
        return await execute(request, operation, 'admin')

    @app.post('/api/v1/admin/students/{student_id}/reset-password')
    async def reset(student_id: str, request: Request):
        async def operation(unit, actor):
            user = await unit.get('users', student_id)
            if not user or user['role'] != 'student':
                fail(404, 'Student not found.')
            password = secrets.token_urlsafe(15)
            user.update(passwordHash=passwords.hash(password), mustChangePassword=True, tokenVersion=user['tokenVersion'] + 1)
            await unit.put('users', user)
            await audit(unit, actor, 'Password reset', f"Reset credentials for {user['name']}; previous sessions revoked.")
            return {'temporaryPassword': password}
        return await execute(request, operation, 'admin')

    @app.post('/api/v1/admin/students/{student_id}/subscriptions')
    async def renew(student_id: str, data: Renewal, request: Request):
        async def operation(unit, actor):
            return await service.renew(unit, actor, student_id, data)
        return await execute(request, operation, 'admin')

    @app.post('/api/v1/admin/payments')
    async def payment(data: PaymentInput, request: Request):
        async def operation(unit, actor):
            previous = await unit.get('operations', data.operationId)
            if previous:
                if previous.get('kind') != 'payment' or previous.get('actorId') != actor['id']:
                    fail(409, 'This operation identifier has already been used.')
                return {'replayed': True}
            user = await unit.get('users', data.studentId)
            if not user or user['role'] != 'student':
                fail(404, 'Student not found.')
            if service.end_of_date(data.paid) - 86400 > time.time():
                fail(422, 'The payment date cannot be in the future.')
            record = await service.payment_record(unit, actor, user, data.amount, data.method, data.paid, data.reference, data.operationId)
            await unit.put('operations', {'id': data.operationId, 'kind': 'payment', 'actorId': actor['id']}, create=True)
            await audit(unit, actor, 'Payment verified', f"Recorded payment for {user['name']}")
            return record
        return await execute(request, operation, 'admin')

    async def create_question(unit, actor, data, previous=None):
        question = dict(data.model_dump(), id=str(uuid4()), version=(previous or {}).get('version', 0) + 1, questionKey=(previous or {}).get('questionKey') or (previous or {}).get('id') or str(uuid4()), isCurrent=True, archived=False)
        if previous:
            previous['isCurrent'] = False
            await unit.put('questions', previous)
        await unit.put('questions', question, create=True)
        await audit(unit, actor, 'Question saved', f"{data.subject}: {data.topic}, version {question['version']}")
        return question

    @app.post('/api/v1/admin/questions')
    async def add_question(data: QuestionInput, request: Request):
        async def operation(unit, actor):
            return await create_question(unit, actor, data)
        return await execute(request, operation, 'admin')

    @app.patch('/api/v1/admin/questions/{question_id}')
    async def edit_question(question_id: str, data: QuestionInput, request: Request):
        async def operation(unit, actor):
            previous = await unit.get('questions', question_id)
            if not previous or not previous.get('isCurrent', True):
                fail(404, 'This question version is unavailable.')
            return await create_question(unit, actor, data, previous)
        return await execute(request, operation, 'admin')

    @app.post('/api/v1/admin/questions/{question_id}/archive')
    async def archive_question(question_id: str, request: Request):
        async def operation(unit, actor):
            question = await unit.get('questions', question_id)
            if not question:
                fail(404, 'Question not found.')
            question['archived'] = True
            await unit.put('questions', question)
            await audit(unit, actor, 'Question archived', question['topic'])
            return {'message': 'Question archived. Published attempts keep their original question.'}
        return await execute(request, operation, 'admin')

    @app.post('/api/v1/admin/questions/import')
    async def import_questions(data: CSVImport, request: Request):
        text = data.csv.lstrip('\ufeff')
        preview = data.preview
        try:
            rows = list(csv.DictReader(io.StringIO(text)))
            if not 1 <= len(rows) <= 200:
                fail(422, 'Import between 1 and 200 questions per batch.')
            valid, errors = [], []
            for position, row in enumerate(rows, 2):
                try:
                    correct = (row.get('correct_option') or '').strip().upper()
                    answer = 'ABCD'.index(correct) if len(correct) == 1 and correct in 'ABCD' else int(correct)
                    valid.append((position, QuestionInput(subject=row['subject'], topic=row['topic'], question=row['question'], options=[row['option_a'], row['option_b'], row['option_c'], row['option_d']], answer=answer, explanation=row['explanation'], source=row.get('source') or 'Teacher CSV import', reviewed=(row.get('reviewed') or '').casefold() == 'true')))
                except (KeyError, ValueError, TypeError):
                    errors.append({'row': position, 'message': 'Invalid or missing fields; provide four distinct options and correct_option A-D or 0-3.'})
        except csv.Error:
            fail(422, 'The file is not valid CSV.')
        async def operation(unit, actor):
            existing = {q['question'].strip().casefold(): q for q in await unit.find('questions')}
            seen = {}
            for position, question in valid:
                text = question.question.casefold()
                if text in existing:
                    match = existing[text]
                    state = 'archived' if match.get('archived') else 'current' if match.get('isCurrent', True) else 'previous version'
                    errors.append({'row': position, 'message': f"Duplicate question text: already stored as {match['id']} ({match['subject']}, {state}).", 'duplicateType': 'existing', 'existingQuestionId': match['id']})
                elif text in seen:
                    errors.append({'row': position, 'message': f'Duplicate question text within this CSV; first appears on row {seen[text]}.', 'duplicateType': 'batch', 'firstRow': seen[text]})
                seen.setdefault(text, position)
            errors.sort(key=lambda item: item['row'])
            if errors or preview:
                return {'valid': len(valid), 'errors': errors, 'imported': 0, 'preview': True}
            for _, question in valid:
                await create_question(unit, actor, question)
            return {'valid': len(valid), 'errors': [], 'imported': len(valid), 'preview': False}
        return await execute(request, operation, 'admin')

    @app.patch('/api/v1/admin/tests/{test_id}')
    async def edit_test(test_id: str, data: TestUpdate, request: Request):
        async def operation(unit, actor):
            test = await unit.get('tests', test_id)
            if not test:
                fail(404, 'Test not found.')
            if test['status'] == 'PUBLISHED':
                fail(409, 'Published versions are immutable. Create a new test version.')
            if len(set(data.questionIds)) != len(data.questionIds):
                fail(422, 'Each question can appear only once in a test.')
            for question_id in data.questionIds:
                question = await unit.get('questions', question_id)
                if not question or question.get('archived'):
                    fail(422, 'Choose available, non-archived questions.')
                if test.get('subject') and question['subject'] != test['subject']:
                    fail(422, 'Subject practice tests must contain questions from that subject.')
            test.update(questionIds=data.questionIds, durationSeconds=data.durationSeconds, status='DRAFT', demo=False)
            await unit.put('tests', test)
            await audit(unit, actor, 'Test draft updated', test['title'])
            return test
        return await execute(request, operation, 'admin')

    @app.post('/api/v1/admin/tests/{test_id}/publish')
    async def publish(test_id: str, request: Request):
        async def operation(unit, actor):
            test = await unit.get('tests', test_id)
            if not test:
                fail(404, 'Test not found.')
            if test['status'] == 'PUBLISHED':
                return test
            if len(test['questionIds']) != 100 or len(set(test['questionIds'])) != 100:
                fail(422, 'Publishing requires exactly 100 distinct questions.')
            for question_id in test['questionIds']:
                question = await unit.get('questions', question_id)
                if not question or question.get('archived') or not question.get('reviewed'):
                    fail(422, 'Every question must be available and teacher-reviewed.')
            test.update(status='PUBLISHED', demo=False, publishedAt=time.time())
            await unit.put('tests', test)
            for previous in await unit.find('tests'):
                if previous['id'] != test['id'] and (previous.get('testKey') or previous['id']) == (test.get('testKey') or test['id']) and previous['status'] in ('PUBLISHED', 'DEMO'):
                    previous['superseded'] = True
                    await unit.put('tests', previous)
            await audit(unit, actor, 'Test published', test['title'])
            return test
        return await execute(request, operation, 'admin')

    @app.get('/api/v1/admin/tests/{test_id}/questions')
    async def test_questions(test_id: str, request: Request):
        async def operation(unit, actor):
            test = await unit.get('tests', test_id)
            if not test:
                fail(404, 'Test not found.')
            return [await unit.get('questions', question_id) for question_id in test['questionIds']]
        return await execute(request, operation, 'admin')

    @app.post('/api/v1/admin/tests/{test_id}/new-version')
    async def new_test_version(test_id: str, request: Request):
        async def operation(unit, actor):
            original = await unit.get('tests', test_id)
            if not original:
                fail(404, 'Test not found.')
            test_key = original.get('testKey') or original['id']
            versions = [test for test in await unit.find('tests') if (test.get('testKey') or test['id']) == test_key]
            version = max(test.get('version', 1) for test in versions) + 1
            # Touch metadata to make simultaneous version creation conflict/retry in MongoDB.
            original['versionCounter'] = original.get('versionCounter', 0) + 1
            await unit.put('tests', original)
            ids = []
            for question_id in original['questionIds']:
                question = await unit.get('questions', question_id)
                latest = await unit.find('questions', questionKey=question.get('questionKey') or question_id, isCurrent=True)
                ids.append(latest[0]['id'] if latest and not latest[0].get('archived') else question_id)
            test = dict(original, id=str(uuid4()), testKey=test_key, version=version, status='DRAFT', demo=False, superseded=False, questionIds=ids)
            test.pop('publishedAt', None)
            test.pop('versionCounter', None)
            test['title'] = original['title'].split(' · v')[0] + f' · v{version}'
            await unit.put('tests', test, create=True)
            await audit(unit, actor, 'Test version created', test['title'])
            return dict(test, questionCount=len(ids))
        return await execute(request, operation, 'admin')

    @app.get('/api/v1/admin/students/{student_id}/attempts')
    async def student_attempts(student_id: str, request: Request):
        async def operation(unit, actor):
            return await service.history(unit, student_id)
        return await execute(request, operation, 'admin')

    @app.get('/{path:path}', include_in_schema=False)
    async def frontend(path: str):
        if settings.production and path in ('docs', 'redoc', 'openapi.json'):
            fail(404, 'Not found.')
        if path.startswith('api/'):
            fail(404, 'API endpoint not found.')
        directory = Path(__file__).resolve().parents[2] / 'frontend' / 'dist'
        candidate = (directory / path).resolve()
        if not candidate.is_relative_to(directory.resolve()):
            fail(404, 'Page not found.')
        if candidate.is_file():
            return FileResponse(candidate, headers={'Cache-Control': 'public, max-age=31536000, immutable'} if path.startswith('assets/') else {'Cache-Control': 'no-cache'})
        if (directory / 'index.html').is_file():
            return FileResponse(directory / 'index.html', headers={'Cache-Control': 'no-cache'})
        fail(404, 'Run npm run dev for development, or npm run build to serve the compiled website.')

    return app


app = create_app()
