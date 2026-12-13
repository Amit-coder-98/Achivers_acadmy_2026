FROM node:24-bookworm-slim AS frontend
WORKDIR /build/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

FROM python:3.13-slim-bookworm
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 APP_ENV=production SEED_DEMO=false QA_PREVIEW=false
WORKDIR /app/backend
COPY backend/requirements.txt backend/requirements.production.txt ./
RUN pip install --no-cache-dir -r requirements.production.txt -c requirements.txt && useradd --create-home academy
COPY --chown=academy:academy backend/app/ ./app/
COPY --chown=academy:academy backend/fixtures/catalog.json ./fixtures/catalog.json
COPY --from=frontend --chown=academy:academy /build/frontend/dist/ /app/frontend/dist/
USER academy
EXPOSE 10000
CMD ["sh", "-c", "exec uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-10000} --proxy-headers --forwarded-allow-ips '*' "]
