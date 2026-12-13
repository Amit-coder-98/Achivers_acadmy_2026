"""Small document repository. SQLite is local-only; MongoDB uses transactions."""
import asyncio
import json
import re
from pathlib import Path
from collections.abc import Awaitable, Callable
from typing import Any, TypeVar
import aiosqlite
from pymongo import AsyncMongoClient, ReplaceOne
from pymongo.errors import DuplicateKeyError
from pymongo.read_concern import ReadConcern
from pymongo.write_concern import WriteConcern
from .config import Settings

T = TypeVar('T')
COLLECTIONS = ('users', 'sessions', 'subjects', 'questions', 'tests', 'attempts', 'payments', 'subscriptions', 'audit', 'operations', 'rate_limits')


class Conflict(Exception):
    pass


class SQLiteUnit:
    def __init__(self, connection):
        self.connection = connection

    async def get(self, collection, key):
        async with self.connection.execute('SELECT document FROM documents WHERE collection=? AND id=?', (collection, key)) as cursor:
            row = await cursor.fetchone()
        return json.loads(row[0]) if row else None

    async def find(self, collection, **filters):
        async with self.connection.execute('SELECT document FROM documents WHERE collection=?', (collection,)) as cursor:
            rows = await cursor.fetchall()
        documents = [json.loads(row[0]) for row in rows]
        return [doc for doc in documents if all(doc.get(key) == value for key, value in filters.items())]

    async def get_many(self, collection, keys):
        """Read existing documents in requested order without one query per key."""
        keys = list(keys)
        unique = list(dict.fromkeys(keys))
        documents = {}
        for offset in range(0, len(unique), 500):
            batch = unique[offset:offset + 500]
            placeholders = ','.join('?' for _ in batch)
            async with self.connection.execute(
                f'SELECT document FROM documents WHERE collection=? AND id IN ({placeholders})',
                (collection, *batch),
            ) as cursor:
                for row in await cursor.fetchall():
                    document = json.loads(row[0])
                    documents[document['id']] = document
        return [documents[key] for key in keys if key in documents]

    async def put(self, collection, doc, create=False):
        command = 'INSERT INTO documents(collection,id,document) VALUES(?,?,?)' if create else 'INSERT INTO documents(collection,id,document) VALUES(?,?,?) ON CONFLICT(collection,id) DO UPDATE SET document=excluded.document'
        try:
            await self.connection.execute(command, (collection, doc['id'], json.dumps(doc, ensure_ascii=False)))
        except aiosqlite.IntegrityError as error:
            raise Conflict from error

    async def put_many(self, collection, documents):
        try:
            await self.connection.executemany('INSERT INTO documents(collection,id,document) VALUES(?,?,?) ON CONFLICT(collection,id) DO UPDATE SET document=excluded.document',
                                              [(collection, doc['id'], json.dumps(doc, ensure_ascii=False)) for doc in documents])
        except aiosqlite.IntegrityError as error:
            raise Conflict from error


class MongoUnit:
    def __init__(self, database, session, collection_prefix=''):
        self.database, self.session = database, session
        self.collection_prefix = collection_prefix

    def collection(self, name):
        return self.database[self.collection_prefix + name]

    async def get(self, collection, key):
        return await self.collection(collection).find_one({'id': key}, {'_id': 0}, session=self.session)

    async def find(self, collection, **filters):
        return await self.collection(collection).find(filters, {'_id': 0}, session=self.session).to_list()

    async def get_many(self, collection, keys):
        keys = list(keys)
        if not keys:
            return []
        rows = await self.collection(collection).find(
            {'id': {'$in': list(dict.fromkeys(keys))}}, {'_id': 0}, session=self.session,
        ).to_list()
        documents = {row['id']: row for row in rows}
        return [documents[key] for key in keys if key in documents]

    async def put(self, collection, doc, create=False):
        try:
            if create:
                await self.collection(collection).insert_one(dict(doc), session=self.session)
            else:
                await self.collection(collection).replace_one({'id': doc['id']}, dict(doc), upsert=True, session=self.session)
        except DuplicateKeyError as error:
            raise Conflict from error

    async def put_many(self, collection, documents):
        if documents:
            await self.collection(collection).bulk_write([ReplaceOne({'id': doc['id']}, dict(doc), upsert=True) for doc in documents], session=self.session)


class Database:
    def __init__(self, settings: Settings, collection_prefix=''):
        if collection_prefix and (settings.app_env != 'test' or not re.fullmatch(r'test_[0-9a-f]{24}__', collection_prefix)):
            raise ValueError('Collection prefixes are reserved for isolated test runs.')
        self.settings = settings
        self.collection_prefix = collection_prefix
        self.lock = asyncio.Lock()
        self.client = None
        self.opened = False

    def collection(self, name):
        return self.mongo[self.collection_prefix + name]

    async def open(self):
        if self.settings.mongodb_uri:
            self.client = AsyncMongoClient(
                self.settings.mongodb_uri, maxPoolSize=10, serverSelectionTimeoutMS=10000,
                connectTimeoutMS=10000, socketTimeoutMS=15000, waitQueueTimeoutMS=10000,
                appname='AchiversAcademy',
            )
            self.mongo = self.client[self.settings.mongodb_db]
            await self.client.admin.command('ping')
            for collection in COLLECTIONS:
                await self.collection(collection).create_index('id', unique=True)
            await self.collection('users').create_index('username', unique=True)
            await self.collection('attempts').create_index('studentId', unique=True, partialFilterExpression={'status': 'IN_PROGRESS'})
            await self.collection('sessions').create_index('tokenHash', unique=True)
            await self.collection('attempts').create_index([('studentId', 1), ('startedAt', -1)])
            await self.collection('subscriptions').create_index([('studentId', 1), ('createdAt', -1)])
            await self.collection('payments').create_index('studentId')
            await self.collection('sessions').create_index('family')
            await self.collection('tests').create_index([('status', 1), ('superseded', 1)])
        else:
            Path(self.settings.sqlite_path).parent.mkdir(parents=True, exist_ok=True)
            async with aiosqlite.connect(self.settings.sqlite_path) as connection:
                await connection.execute('PRAGMA journal_mode=WAL')
                await connection.execute('CREATE TABLE IF NOT EXISTS documents (collection TEXT NOT NULL, id TEXT NOT NULL, document TEXT NOT NULL, PRIMARY KEY(collection,id))')
                await connection.execute("CREATE UNIQUE INDEX IF NOT EXISTS unique_username ON documents(json_extract(document,'$.username')) WHERE collection='users'")
                await connection.execute("CREATE UNIQUE INDEX IF NOT EXISTS active_attempt ON documents(json_extract(document,'$.studentId')) WHERE collection='attempts' AND json_extract(document,'$.status')='IN_PROGRESS'")
                await connection.commit()
        self.opened = True

    async def check_ready(self):
        if not self.opened:
            raise RuntimeError('Database is not open.')
        if self.client is not None:
            await self.mongo.command('ping')
        else:
            async with aiosqlite.connect(self.settings.sqlite_path) as connection:
                await connection.execute('SELECT id FROM documents LIMIT 1')

    async def run(self, operation: Callable[[Any], Awaitable[T]]) -> T:
        if self.client is not None:
            async with self.client.start_session() as session:
                async def callback(current_session):
                    return await operation(MongoUnit(self.mongo, current_session, self.collection_prefix))
                return await session.with_transaction(
                    callback, read_concern=ReadConcern('snapshot'),
                    write_concern=WriteConcern('majority'), max_commit_time_ms=10000,
                )
        async with self.lock:
            async with aiosqlite.connect(self.settings.sqlite_path, timeout=30) as connection:
                await connection.execute('BEGIN IMMEDIATE')
                try:
                    result = await operation(SQLiteUnit(connection))
                    await connection.commit()
                    return result
                except BaseException:
                    await connection.rollback()
                    raise

    async def close(self):
        self.opened = False
        if self.client is not None:
            await self.client.close()
