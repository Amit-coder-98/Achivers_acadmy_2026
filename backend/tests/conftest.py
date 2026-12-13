"""SQLite by default; --atlas opts into isolated collections in a development DB."""
import asyncio
import re
from uuid import uuid4

import pytest
from pymongo import AsyncMongoClient

from app.config import Settings
from app.database import COLLECTIONS, Database
from app.main import create_app


def pytest_addoption(parser):
    parser.addoption('--atlas', action='store_true', help='Run with isolated temporary collections in the configured development Atlas database.')


@pytest.fixture(scope='session')
def atlas_uri(request):
    if not request.config.getoption('--atlas'):
        return ''
    local = Settings()
    uri = local.mongodb_uri
    if not uri:
        pytest.fail('--atlas requires MONGODB_URI in backend/.env or the environment.', pytrace=False)
    if local.production or not local.mongodb_db.endswith(('_dev', '_test')):
        pytest.fail('--atlas requires development mode and a database ending in _dev or _test.', pytrace=False)

    async def probe():
        client = None
        try:
            client = AsyncMongoClient(uri, serverSelectionTimeoutMS=10000, connectTimeoutMS=10000)
            await client.admin.command('ping')
        except Exception as error:
            pytest.fail('Atlas preflight failed (' + type(error).__name__ + '). Run backend/scripts/check_database.py; credentials are hidden.', pytrace=False)
        finally:
            if client is not None:
                await client.close()
    asyncio.run(probe())
    return uri


@pytest.fixture
def application_factory(tmp_path, atlas_uri):
    name = Settings().mongodb_db if atlas_uri else 'isolated_sqlite'
    prefix = 'test_' + uuid4().hex[:24] + '__' if atlas_uri else ''
    settings = Settings(
        _env_file=None, app_env='test', qa_preview=False, mongodb_uri=atlas_uri, mongodb_db=name,
        sqlite_path=str(tmp_path / 'test.sqlite3'), seed_demo=True,
        jwt_secret='isolated-test-signing-key-' * 4,
    )
    try:
        def factory():
            return create_app(settings, database=Database(settings, collection_prefix=prefix))
        yield factory
    finally:
        if atlas_uri:
            # Drop only this fixture's exact generated collection names, never the database.
            assert re.fullmatch(r'test_[0-9a-f]{24}__', prefix)
            assert name.endswith(('_dev', '_test'))

            async def cleanup():
                client = AsyncMongoClient(atlas_uri, serverSelectionTimeoutMS=10000, connectTimeoutMS=10000)
                try:
                    for collection in COLLECTIONS:
                        await client[name][prefix + collection].drop()
                finally:
                    await client.close()
            asyncio.run(cleanup())
