"""Read-only Atlas connection check. Never prints credentials or seeds data."""
import asyncio
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.config import Settings
from pymongo import AsyncMongoClient
from pymongo.errors import ConfigurationError, OperationFailure, ServerSelectionTimeoutError


async def check():
    settings = Settings()
    if not settings.mongodb_uri:
        print('No MONGODB_URI configured. The application will use local SQLite.')
        return 1
    client = None
    try:
        client = AsyncMongoClient(
            settings.mongodb_uri, serverSelectionTimeoutMS=10000,
            connectTimeoutMS=10000, socketTimeoutMS=10000,
        )
        await client.admin.command('ping')
        hello = await client.admin.command('hello')
        if not hello.get('setName') and hello.get('msg') != 'isdbgrid':
            print('Connected, but this server does not advertise replica-set or sharded transactions.')
            return 1
        # A harmless read also verifies permissions on the configured application database.
        await client[settings.mongodb_db].users.find_one({}, {'_id': 1})
        print('Atlas connection, authentication and database read: PASS')
        print('Database: ' + settings.mongodb_db)
        print('No application records were created or changed. Run the opt-in Atlas suite to verify writes and transactions.')
        return 0
    except ConfigurationError:
        print('Connection configuration/DNS failed. Check the Atlas driver URI and SRV DNS resolution.')
    except OperationFailure as error:
        if error.code == 18:
            print('Authentication failed. Check the database user and password in backend/.env.')
        elif error.code == 13:
            print('Permission denied. Grant the database user access to the configured application database.')
        else:
            print('Atlas rejected the database check. Error code: ' + str(error.code))
    except ServerSelectionTimeoutError as error:
        if 'SSL' in str(error) or 'TLS' in str(error):
            print('TLS negotiation failed before authentication. Check cluster status, the current IP access entry, and local network/TLS filtering.')
        else:
            print('Atlas could not be reached. Check cluster status, the current IP access entry, DNS and outbound network access.')
        print('TLS certificate verification remains enabled. No local-database fallback was performed.')
    except Exception as error:
        print('Database check failed: ' + type(error).__name__ + '. Connection details are hidden.')
    finally:
        if client is not None:
            await client.close()
    return 1


if __name__ == '__main__':
    sys.exit(asyncio.run(check()))
