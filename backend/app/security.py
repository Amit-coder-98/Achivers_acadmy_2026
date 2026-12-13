import hashlib
import secrets
import time
from uuid import uuid4
from fastapi import HTTPException, Request, Response
from pwdlib import PasswordHash
import jwt

passwords = PasswordHash.recommended()
DUMMY_HASH = passwords.hash(secrets.token_urlsafe(24))


def fail(status, message, code=None):
    raise HTTPException(status, {'code': code or {401: 'UNAUTHENTICATED', 403: 'FORBIDDEN', 404: 'NOT_FOUND', 409: 'CONFLICT'}.get(status, 'INVALID_REQUEST'), 'message': message})


def token_hash(value):
    return hashlib.sha256(value.encode()).hexdigest()


def public_user(user):
    return {key: user[key] for key in ('id', 'name', 'username', 'role', 'mustChangePassword', 'status')}


async def audit(unit, actor, action, detail):
    await unit.put('audit', {'id': str(uuid4()), 'actor': actor['name'], 'actorId': actor['id'], 'action': action, 'detail': detail, 'time': time.time()}, create=True)


async def issue_session(unit, user, settings, key, family=None):
    refresh = secrets.token_urlsafe(48)
    session = {'id': str(uuid4()), 'userId': user['id'], 'family': family or str(uuid4()), 'tokenHash': token_hash(refresh), 'expires': time.time() + settings.refresh_days * 86400, 'revoked': False, 'version': user['tokenVersion']}
    await unit.put('sessions', session, create=True)
    token = jwt.encode({'sub': user['id'], 'sid': session['id'], 'version': user['tokenVersion'], 'iss': 'achivers-academy', 'aud': 'academy-web', 'type': 'access', 'iat': int(time.time()), 'exp': int(time.time() + settings.access_minutes * 60)}, key, algorithm='HS256')
    return {'user': public_user(user), 'access': token, 'refresh': refresh}


def set_cookies(response: Response, session, settings):
    options = {'httponly': True, 'secure': settings.production, 'samesite': 'lax', 'path': '/api/v1'}
    response.set_cookie('academy_access', session['access'], max_age=settings.access_minutes * 60, **options)
    response.set_cookie('academy_refresh', session['refresh'], max_age=settings.refresh_days * 86400, **options)


async def authenticate(unit, request: Request, key, role=None, allow_change=False):
    try:
        payload = jwt.decode(request.cookies.get('academy_access', ''), key, algorithms=['HS256'], issuer='achivers-academy', audience='academy-web', options={'require': ['sub', 'sid', 'version', 'exp', 'iat', 'type']})
        if payload['type'] != 'access':
            raise ValueError()
    except (jwt.PyJWTError, ValueError):
        fail(401, 'Your session has expired. Please sign in again.')
    user = await unit.get('users', payload['sub'])
    session = await unit.get('sessions', payload['sid'])
    if not user or user['status'] == 'Suspended' or user['tokenVersion'] != payload['version'] or not session or session['userId'] != user['id'] or session['revoked'] or session['expires'] <= time.time():
        fail(401, 'Your session is no longer available. Please sign in again.')
    if role and user['role'] != role:
        fail(403, 'This action is not available for your account.')
    if user['mustChangePassword'] and not allow_change:
        fail(403, 'Change your temporary password to continue.', 'PASSWORD_CHANGE_REQUIRED')
    return user
