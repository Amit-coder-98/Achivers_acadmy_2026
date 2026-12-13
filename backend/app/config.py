from pathlib import Path
import os
from typing import Literal
from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parents[1]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=BACKEND_DIR / '.env', extra='ignore')
    app_env: Literal['development', 'test', 'production'] = 'development'
    seed_demo: bool = True
    qa_preview: bool = False
    sqlite_path: str = str(BACKEND_DIR / 'data' / 'academy.sqlite3')
    mongodb_uri: str = Field(default='', repr=False)
    mongodb_db: str = 'achivers_academy_dev'
    jwt_secret: str = Field(default='', repr=False)
    allowed_origins: str = 'http://127.0.0.1:5173,http://localhost:5173,http://127.0.0.1:8000,http://localhost:8000'
    public_url: str = ''
    access_minutes: int = 15
    refresh_days: int = 7

    @property
    def production(self):
        return self.app_env == 'production'

    @property
    def origins(self):
        origins = [value.strip().rstrip('/') for value in self.allowed_origins.split(',') if value.strip()]
        public = (self.public_url or os.environ.get('RENDER_EXTERNAL_URL', '')).rstrip('/')
        return list(dict.fromkeys(origins + ([public] if public else [])))

    def signing_key(self):
        if self.production:
            if self.seed_demo or self.qa_preview or not self.mongodb_uri or len(self.jwt_secret) < 48:
                raise RuntimeError('Production requires MongoDB, SEED_DEMO=false and a JWT_SECRET of at least 48 characters.')
            if self.mongodb_db.endswith(('_dev', '_test')):
                raise RuntimeError('Production requires a separate database, not the development or test database.')
        if self.jwt_secret:
            return self.jwt_secret
        import secrets
        directory = Path(self.sqlite_path).parent
        directory.mkdir(parents=True, exist_ok=True)
        key_file = directory / '.jwt-secret'
        if not key_file.exists():
            try:
                with key_file.open('x', encoding='utf-8') as stream:
                    stream.write(secrets.token_urlsafe(64))
            except FileExistsError:
                pass
        return key_file.read_text(encoding='utf-8').strip()
