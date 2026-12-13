"""Protected operator command: create up to exactly three individual teacher accounts."""
import argparse
import asyncio
import json
import secrets
import sys
import time
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from app.config import Settings
from app.database import Database
from app.security import passwords


async def provision(args):
    if len(args.username) != 3 or len(args.name) != 3 or len(set(name.casefold() for name in args.username)) != 3:
        raise ValueError('Supply three distinct --username values and three matching --name values.')
    settings = Settings()
    if settings.seed_demo:
        raise ValueError('Set SEED_DEMO=false before provisioning real teacher accounts.')
    settings.signing_key()
    database = Database(settings)
    await database.open()
    try:
        async def transaction(unit):
            existing = await unit.find('users', role='admin')
            names = {user['username'] for user in existing}
            if len(names | {username.casefold() for username in args.username}) > 3:
                raise ValueError('Provisioning would exceed three teacher accounts.')
            output = []
            for username, name in zip(args.username, args.name):
                username = username.casefold()
                if username in names:
                    output.append({'username': username, 'status': 'already provisioned'})
                    continue
                if await unit.find('users', username=username):
                    raise ValueError('A supplied username is already assigned to another account.')
                password = secrets.token_urlsafe(18)
                await unit.put('users', {'id': username, 'username': username, 'name': name, 'role': 'admin', 'status': 'Active', 'mustChangePassword': True, 'passwordHash': passwords.hash(password), 'tokenVersion': 1, 'createdAt': time.time()}, create=True)
                output.append({'username': username, 'temporaryPassword': password})
            return output
        print(json.dumps(await database.run(transaction), indent=2))
        print('Share the temporary credentials privately. They are displayed only by this command.', file=sys.stderr)
    finally:
        await database.close()


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--username', action='append', required=True)
    parser.add_argument('--name', action='append', required=True)
    asyncio.run(provision(parser.parse_args()))
