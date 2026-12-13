# Atlas setup and verification

The local `backend/.env` now selects the **MITvpu** Atlas cluster and the separate `achivers_academy_dev` database. The account was changed on **12 December 2026**. It contains private credentials and must never be committed, pasted into frontend variables, or included in a shared ZIP. The checked-in `.env.example` contains no credentials.

Development mode seeds mock questions, students, payments and demo accounts when the API first starts successfully. This is not a production database. Existing SQLite data is preserved locally and is not automatically migrated.

**13 December revision:** The updated DOCX bank is imported into `questions`: five question versions replaced the revised source positions, 988 distinct records were reused, and ten selected full drafts contain 1,000 placements using 993 records. Atlas has 1,030 total question records including samples and historical versions. See [the verified import report](CONTENT_IMPORT_2026-12-13.md) and [remaining author corrections](QUESTION_BANK_REVIEW_2026-12-13.md). Older checkpoints below describe the previous bank state.

## Teammate access steps

1. Sign in to Atlas and select the project containing `MITvpu`.
2. Check that the cluster is running. Resume it if it is paused.
3. Open **Security > Network Access > Add IP Address**. Add the public IP of the computer running the backend, not just the teammate's computer. Add a single IP, then wait until the entry is active. Avoid opening access to all addresses.
4. Under **Database Access**, verify that the supplied database user has read/write access to `achivers_academy_dev`.
5. Ask the backend operator to repeat the check below. An IP address can change when switching Wi-Fi, mobile data or VPNs. The backend operator can read the current public IP using `Invoke-RestMethod https://api.ipify.org`.

No Atlas account password is needed in the application. The backend uses a database user. A TLS negotiation failure occurs before authentication, so changing the database password alone does not establish the cause.

## Read-only connection check

Run from the project root:

```powershell
backend\.venv\Scripts\python.exe backend/scripts/check_database.py
```

This checks reachability, authentication, replica-set/sharded transaction capability and a read from the configured database. It does not seed data, create indexes, or test writes. It exits with status 1 on failure and hides credentials and raw driver errors. TLS verification stays enabled; there is no automatic SQLite fallback when a configured MongoDB connection fails.

If the IP entry is active and TLS still fails, check outbound TCP 27017 access, DNS, firewall/VPN/TLS filtering and the Atlas-generated driver URI. See the [official Atlas connection troubleshooting guide](https://www.mongodb.com/docs/atlas/troubleshoot-connection/).

## Start and check the application

For hands-on testing of all ten current full papers before content approval, use `npm run dev:qa`; it runs a separate SQLite preview with a testing notice. The ordinary Atlas command below continues to use the real development database. See [testing the existing questions](TEST_EXISTING_QUESTIONS.md).

The current testing preview passed 40 backend tests, 58 frontend tests, the build and the full HTTP workflow. Tester IDs, browser recovery drafts and local history are separate. Source-bank reads confirmed that all 1,000 placements and ten real Atlas drafts remained unchanged.

```powershell
npm run dev
```

- Website: http://127.0.0.1:5173
- API liveness: http://127.0.0.1:8000/api/v1/health
- Database readiness: http://127.0.0.1:8000/api/v1/ready

On successful startup the backend creates indexes and seeds development records transactionally. Readiness returns HTTP 503 if the running API cannot reach its database. Liveness only indicates that the process responds. Database outages return a safe HTTP 503 to API clients; they do not expose connection strings.

`npm run dev:local` remains available to explicitly select the existing local SQLite development database with mock data. It preserves `backend/.env` and does not contact Atlas. Ordinary `npm run dev` uses the configured Atlas connection. The running development website has now been switched to Atlas; sign in again if an old SQLite session is open.

## Automated checks

Normal checks remain isolated SQLite tests even when `backend/.env` contains Atlas credentials:

```powershell
backend\.venv\Scripts\python.exe -m pytest -q backend/tests -c backend/pytest.ini
npm test
npm run build
```

Explicitly run the same backend tests against Atlas:

```powershell
backend\.venv\Scripts\python.exe -m pytest -q backend/tests -c backend/pytest.ini --atlas --tb=short
```

The opt-in suite uses collections prefixed `test_<24 random hex characters>__` in the configured development database. Each test gets its own prefix; all repositories, indexes and transactions use that prefix, and cleanup drops only the exact prefixed collections created for that test. Ordinary application collections are not changed by the test fixtures, and the database itself is never dropped. This works with the existing database-scoped read/write account; cross-database privileges are not needed.

The suite refuses a production environment or a database name that does not end in `_dev` or `_test`. Collection prefixes are available only to test-mode database instances injected by the test factory, not through an application environment setting. Normal application startup continues to use the ordinary collection names. Never pass credentials as command-line arguments or commit them to CI.

Tests include authentication, linked enrollment/payments, transaction rollback, simultaneous starts/saves, compact answer acknowledgements, ordered batch question reads, scoring, immutable question versions, 100-question publication, restart persistence and safe outage responses. This integration suite is not a load test or a backup/restore test.

If the process is interrupted, collections with its generated `test_...__` prefix may remain; an operator can identify and remove those specific test collections in Atlas. Never delete ordinary application collections or the database as test cleanup.

## Production boundary

Use a separate `achivers_academy` database and a dedicated restricted database user, rotate any development/shared credentials, set `APP_ENV=production`, `SEED_DEMO=false`, a strong `JWT_SECRET` and the actual HTTPS origin. Provision real teachers with the protected operator script. Disabling seeding does not remove existing demo users, so start with a clean production database. Deployment, browser QA, supported-runtime verification, monitoring, tested backups, expected-volume testing and pilot approval remain required.

## Current verification status

### MITvpu - 12 December 2026

- The new connection, authentication, transaction-capable topology and configured-database read passed.
- A read-only inventory found no question collections in the accessible existing databases. The intended application database initially contained zero questions, zero staging questions and zero tests.
- Ordinary application startup created the development collections/indexes and prepared 32 labeled sample questions and ten small demo test definitions in `achivers_academy_dev`.
- Both the direct API and Vite-proxied readiness endpoints report `database: mongodb`.
- The real HTTP enrollment-to-result workflow and authenticated data/refresh/result/review reads passed against the new Atlas-backed application.
- The served-resource checks passed 25 SPA deep links and 44 JavaScript/import URLs.
- The 28-test Atlas run passed, including the database-backed application tests and content-audit checks. All generated test collections were cleaned.
- All 34 local backend tests passed after adding DOCX import coverage. All 57 frontend tests passed using snapshots captured after the content import, and the production build passed.

The original DOCX bank has now been imported from the user's Drive ZIP: **1,000 source placements, 993 distinct imported questions, and ten 100-question DRAFT tests**. Seven exact copies shared across the mock papers reuse question IDs. The 32 earlier sample records were retained, giving 1,025 question records. The application reads `questions`, where correct option indices and explanations are stored with the question; `practice_questions` remains empty.

Imported source content remains unreviewed. Draft repairs affecting 21 questions and repeated source stems need teacher review before publication. Direct Atlas content/order checks and 30 scoring scenarios on isolated copies passed. See [the content import and review report](CONTENT_IMPORT_2026-12-12.md).

The browser visual check was stopped with Escape; no desktop/mobile visual approval has been recorded. A separate clean production database, backups/restore, capacity tests, supported-runtime validation, monitoring and pilot approval remain release work.

### Historical achiverscluster verification - 5 December 2026

The following checks refer to the previous cluster and do not establish the content of the new MITvpu database:

- Connection, authentication, replica-set capability and database reads passed.
- Development collection/index initialization and mock seeding passed.
- All 21 backend tests passed against Atlas, including rollback, concurrent starts/saves, 100-question publication, immutable question versions, scoring and restart persistence. The same 21 tests also passed on SQLite.
- All generated test collections were removed; ordinary development collections were preserved.
- The complete HTTP enrollment, payment, password-change, exam save/resume, submission, answer-review and teacher-report workflow passed against the Atlas-backed API.
- Both the direct API readiness endpoint and the website's Vite-proxied readiness endpoint report `database: mongodb`.

The latest frontend verification passed 57 tests and the production build; 37 route/interaction checks also passed with captured development Atlas responses. A served-resource check passed 25 SPA deep links and 44 JavaScript/import URLs. SQLite records remain local and were not migrated. No production database or public hosting has been configured by this step. Browser visual approval, load testing, backup/restore and production launch approval remain separate release work.
