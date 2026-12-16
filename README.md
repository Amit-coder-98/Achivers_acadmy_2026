# Achivers Academy — MPSC Staff Nurse Preparation

A connected React and FastAPI application based on [the master development plan](MPSC_Staff_Nurse_Master_Development_Plan.md). The original navy, white and gold interface now uses authenticated API requests and persistent records.

For the current completion status, remaining launch work and DOCX-to-CSV content instructions, start with [the team handoff](TEAM_HANDOFF.md).

**Live website:** **https://achivers-academy.onrender.com**. Responsive device layouts, removal of demo login shortcuts, administrator-chosen student passwords and a one-click credential-sharing message are deployed on Render Free. The separate `achivers_academy` Atlas database contains the three requested real admins, with no demo users. All ten supplied papers are now published at the owner's request: **1,000 test question slots using 993 unique questions**. The accidentally archived question was restored. See [publication and remaining source corrections](docs/CONTENT_PUBLICATION_2026-12-16.md), [deployment details](docs/DEPLOY_RENDER.md) and [verification](docs/PRODUCTION_CHECKS_2026-12-13.md). Private passwords remain locally under ignored `backend/data/production/`.

The active Atlas account uses **MITvpu** with `achivers_academy_dev`. The revised 13 December bank is imported: **1,000 placements, 993 selected distinct questions and ten full DRAFT tests**, awaiting review. Five corrected questions use new versions; historical content is retained. See [the current import report](docs/CONTENT_IMPORT_2026-12-13.md), [remaining author corrections](docs/QUESTION_BANK_REVIEW_2026-12-13.md) and [Atlas configuration](docs/ATLAS_SETUP.md). Earlier checks are in [the test report](docs/TEST_REPORT_2026-12-12.md).

## Install and run

Tested with **Node.js 24.13.0, npm 11.6.2 and Python 3.10.9**. Install Node.js 24 and Python 3.10 or newer, then open a terminal in this project folder.

```powershell
npm run setup
npm run dev
```

`setup` creates an isolated Python environment, installs pinned backend packages, and runs `npm ci` for the frontend. `dev` starts both services in one terminal:

- Website: **http://127.0.0.1:5173**
- Interactive API documentation: **http://127.0.0.1:8000/docs**
- Health check: **http://127.0.0.1:8000/api/v1/health**

Keep the terminal open. Press **Ctrl+C** to stop both services. Restart `npm run dev` after changing backend source. Frontend changes reload automatically.

If Atlas is configured but network access is still being resolved, `npm run dev:local` explicitly runs against local SQLite and mock data without editing the private Atlas configuration. Ordinary `npm run dev` continues to use the configured database.

To test the full papers before teacher approval, run **`npm run dev:qa`**. It opens a separate local preview with ten 100-question papers and a testing notice. Use `student.preview / Student@12345` or `teacher.preview / Teacher@12345`. Attempts, edits and results stay local; Atlas drafts and review flags are unchanged. Normal restarts reopen the saved copy without Atlas. To sync later source changes, stop the preview and run `npm run dev:qa -- --refresh`; `--fresh` forces a new copy. Previous copies and results remain on disk. Wait for **Testing preview is ready** and keep the terminal open. See [the testing guide](docs/TEST_EXISTING_QUESTIONS.md).

## Development accounts

These accounts are seeded only when `SEED_DEMO=true`, which is the local development default. Enter them manually for local testing. The login has no demo buttons, and these accounts are absent from production.

| Role | Username | Development password |
| --- | --- | --- |
| Student | `student.demo` | `Student@12345` |
| Teacher 1 | `teacher.shreya` | `Teacher@12345` |
| Teacher 2 | `teacher.anil` | `Teacher@12345` |
| Teacher 3 | `teacher.meera` | `Teacher@12345` |

The fixture seed includes **32 development sample questions**, four per subject, and two mixed mock tests with sixteen questions each. The active development Atlas database also contains the separately imported DOCX bank; these source records are not bundled into a clean source ZIP or automatically seeded locally. Smaller sample tests are explicitly labelled. Publishing a full test requires **100 distinct, teacher-reviewed questions**.

Sample names, payments and historical attempts are development fixtures. New records and actions are real database writes. Previously completed static preview results are not migrated into authenticated accounts.

## Connected workflows

- **Authentication:** username/password login, Argon2 password hashes, short-lived JWT access cookies, rotating refresh cookies, refresh replay detection, sign-out and server-enforced teacher/student permissions. Tokens stay in HttpOnly cookies.
- **Enrollment:** verified offline fees create a student, payment and subscription in one transaction. Temporary passwords are shown once; first sign-in requires a password change. Enrollment operation identifiers protect retries from duplicate records.
- **Student management:** search, filters, pagination, access suspension/restoration, password resets, renewals with linked payments, and individual attempt reports.
- **Question bank:** create, edit into new versions, review, archive, CSV template download, batch validation, duplicate detection and CSV import. Old attempts keep their original question references.
- **Tests:** configure question lists, save drafts and publish validated full tests. Published test definitions are immutable; create a new draft version to update future tests while existing attempts keep their originals.
- **Examinations:** one active attempt per student, server deadlines, resume after reload, single-choice answers, clearing, flags, question palette, batched saving, explicit retry and revision-conflict handling, submission confirmation, and server scoring.
- **Results:** correct/incorrect/skipped counts, negative marks, accuracy, time, subject breakdowns, answer explanations after submission, history, charts and CSV export.
- **Administration:** persisted payment records, academy metrics calculated from completed attempts, and a teacher-attributed audit trail.

The dashboard and account pages show each signed-in user's own data. Expired subscriptions block new attempts; a previously started attempt may finish within its original deadline. Suspension immediately blocks authenticated access. Expired students retain aggregate historical results but cannot open detailed answer review.

## Workspace design

The student and teacher workspaces use a full-width layout with a navy-and-gold top navigation, concise page titles, clearer typography, visual metrics and responsive cards. All workspace sections, settings and support are available in the top navigation; on smaller screens the navigation row scrolls horizontally. Students have an illustrated practice entry, subject coverage cards, a weekly activity chart and recent-result links. Teachers have student/access metrics, content-review readiness, renewal links and direct management actions. Counts and charts use authenticated academy records; decorative illustrations contain no fabricated statistics.

Question lists use compact previews with the full question available through the preview action. Test preparation retains scoring, deadline and offline-save instructions. The styles include mobile layouts, keyboard focus states and reduced-motion support. Browser checks cover six viewport sizes from 320 to 1920 pixels across public, student, exam and admin routes. The actual public login and first-password flow were also verified in a browser.

## Storage and configuration

**Local development:** no external account is needed. Data persists in `backend/data/academy.sqlite3`. SQLite writes use transactions and an index that enforces one active attempt per student. The development signing key is generated under `backend/data/`. This directory is excluded from version control and shareable archives.

**MongoDB:** the repository includes a PyMongo Async adapter. Copy `backend/.env.example` to `backend/.env`, set `MONGODB_URI` and `MONGODB_DB`, then restart. Use `achivers_academy_dev` for mock data and a separate database for production. It uses transactions and unique indexes, so the MongoDB deployment must support transactions, such as an Atlas replica set. Existing SQLite data is not automatically migrated. Follow [Atlas setup and verification](docs/ATLAS_SETUP.md) for network access, a credential-safe connection check and opt-in cloud integration tests.

```powershell
backend\.venv\Scripts\python.exe backend/scripts/check_database.py
```

`/api/v1/health` reports process liveness; `/api/v1/ready` checks database availability and returns HTTP 503 on failure. A configured Atlas connection never silently falls back to SQLite. Answer saves acknowledge revisions without rereading or returning the test's questions; start/resume, scoring and review read question documents in batches. The frontend drains pending edits before confirming a successful save and exit.

For a real deployment, set:

```dotenv
APP_ENV=production
SEED_DEMO=false
MONGODB_URI=<private MongoDB connection string>
MONGODB_DB=achivers_academy
JWT_SECRET=<random secret of at least 48 characters>
ALLOWED_ORIGINS=https://<your-website-host>
```

Production configuration refuses to start with demo seeding enabled, without MongoDB, or without a sufficient signing secret. Use a separate database from the development seed. No credentials or MongoDB URI belong in frontend `VITE_*` variables.

The frontend uses `/api/v1` by default. Vite forwards these requests to FastAPI during development. After `npm run build`, FastAPI can also serve the compiled frontend directly at `http://127.0.0.1:8000`, including SPA routes, for local testing. The deployed Render service serves the frontend and API at one HTTPS origin with secure session cookies. Its Docker image and GitHub CI use Python 3.13.

### Provision the three real teachers

With demo seeding disabled and a separate configured database, run the protected operator command:

```powershell
backend\.venv\Scripts\python.exe backend/scripts/create_admins.py --username teacher.one --name "Teacher One" --username teacher.two --name "Teacher Two" --username teacher.three --name "Teacher Three"
```

The command creates at most three teacher accounts, displays temporary passwords once, and requires password changes on first login. There is no public account-registration endpoint. A lost enrollment password can be replaced using the teacher's reset-password action.

## Checks

```powershell
npm test
npm run build
node --test scripts/dev.test.mjs
backend\.venv\Scripts\python.exe -m pytest -q backend/tests -c backend/pytest.ini
```

Alternatively, `cd backend` and run `.venv\Scripts\python.exe -m pytest -q`. A GitHub Actions workflow runs frontend and backend checks when the project is placed in a GitHub repository.

Tests cover authentication, role and ownership boundaries, forced password changes, refresh replay and reset revocation, enrollment idempotency and linked payments, expiry and suspension, answer-key isolation, revision conflicts, scoring including negative marks, late answers, question versions, CSV imports, persistence across restart, and connected frontend form/exam behavior.

The backend suite now contains **55 tests**, covering application workflows, transaction rollback, simultaneous starts/saves, CSV diagnostics, content audits, DOCX revision import planning, teacher-edit protection and preview isolation/cache reuse. Three Node regressions cover startup exits, readiness timeouts and port conflicts. The frontend suite verifies save-and-exit during an in-flight request, failed saves, server-completed attempts and preview notice/account selection. Standard backend tests ignore local `.env` settings and use temporary SQLite databases where storage is required.

The 13 December revision passed **51 local backend tests**, **three Node startup tests**, all 1,000 saved source mappings and 30 isolated full-paper scoring scenarios. Student draft/answer-access boundaries and the refreshed QA preview were verified. The preceding frontend checks passed **58 tests** and the production build using full-bank response snapshots; no frontend source changed in this revision. A prior **28-test Atlas run** passed before the DOCX/preview checks were added. The 37 route/interaction checks belong to the frontend total. These checks do not establish production capacity or replace content approval, backup/restore and pilot testing.

### Page and refresh checks

The expanded checks cover all student, teacher and public pages, direct navigation, first sign-in, the exam and result screens, populated/empty history, filters, pagination after refresh, teacher question preview/test configuration, refresh success/failure and lazy-page recovery. Result details, open answer reviews and student-attempt details reload when academy records are refreshed.

Performance and History previously shared a chart dependency that the running development server returned as HTTP 504. Vite now uses separate development, test and build caches and pre-bundles the runtime dependencies used by lazy pages. Page error boundaries provide recovery actions if a page fails to load. The top refresh control shows a pending state and completion/error feedback.

With the development services running, verify deep links and the complete served module graph:

```powershell
backend\.venv\Scripts\python.exe scripts/check_frontend.py
```

Development resource checks passed 25 SPA deep links and 44 JavaScript/import URLs, including the chart module. Public deployment checks separately verified 25 deep links and executed compiled assets in a browser. Device checks cover six viewport sizes; physical device and academy pilot acceptance remain useful before opening enrollment broadly.

To repeat route checks using the development API's actual response shapes:

```powershell
backend\.venv\Scripts\python.exe scripts/check_frontend.py --capture-fixtures
$env:ACADEMY_UI_FIXTURES = (Resolve-Path frontend/test-artifacts/route-fixtures.json).Path
npm --prefix frontend test -- src/Routes.test.tsx
Remove-Item Env:\ACADEMY_UI_FIXTURES
```

Capture is restricted to seeded development mode and uses the documented demo accounts. The generated file is ignored and excluded from source archives; it contains no passwords or cookies. Without this environment variable, tests use deterministic isolated fixtures and do not contact Atlas.

To run the backend suite against Atlas, explicitly add `--atlas`. Each test uses isolated collections with a random `test_<24 hex characters>__` prefix inside the permitted development database. Cleanup drops only those exact generated collections; ordinary application records and the database are preserved. No cross-database privileges are needed. Production environments and database names without a `_dev` or `_test` suffix are rejected. See the [Atlas guide](docs/ATLAS_SETUP.md) before running it.

A previous real HTTP smoke test also exercised teacher enrollment through student submission and teacher reporting via the Vite API proxy. With `npm run dev` running, `backend\.venv\Scripts\python.exe scripts/smoke_api.py` repeats that check against seeded development data and creates a labelled workflow-check student. It refuses to run when development seeding is disabled.

To prepare a clean source ZIP, run `python scripts/package_source.py`. The archive excludes dependencies, generated output, local databases, signing keys and environment files.

## Project layout

```text
backend/
  app/                 API routes, security, schemas, domain services, storage adapters
  fixtures/demo.json   Development-only question and student seed
  scripts/             Protected teacher provisioning
  tests/               Isolated SQLite tests and opt-in Atlas collection-isolated integration tests
  requirements.txt     Exact versions of installed backend dependencies
frontend/
  src/
    components/        Shared accessible UI components
    hooks/             Exam recovery, saving, deadlines and conflicts
    layouts/           Teacher and student workspaces
    pages/             Login, account, practice, exams, results and administration
    services/          API client and session refresh
    store/             Authenticated data loading and Redux exam state
scripts/               Cross-platform installation and development startup
```

## Remaining release work

- Resolve the imported bank's logged source issues and proposed repairs, then publish corrected question/test versions. The ten supplied papers are already published at the owner's request; the local fixture seed remains development sample data.
- Complete backup/restore and capacity validation on Atlas. The separate production database is deployed; earlier concurrency/scoring checks used development or isolated test data.
- Expand accessibility, physical device and slow/disconnected-network acceptance with the academy team. Six emulated device sizes and the public login flow have passed browser checks.
- Complete expected-volume load testing, backup/restore, teacher policy approvals and pilot acceptance from the master plan.
- Extend large-dataset reporting to server-driven paging and date ranges; current administration screens load the academy snapshot and paginate/filter it in the client.

The Free deployment is available for initial admin setup and a controlled pilot after content publication. Render sleeps after inactivity; continuous exam availability and production capacity have not been certified.
