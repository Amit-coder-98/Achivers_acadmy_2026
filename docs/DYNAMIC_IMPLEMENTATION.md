# Dynamic implementation handoff — 28 November 2026

The Achivers Academy source now includes a connected React frontend and FastAPI backend. Run `npm run setup`, then `npm run dev` from the project root. See the root README for development credentials and database configuration.

## Working locally

- Teacher and student authentication, HttpOnly cookies, rotating refresh sessions, role checks, forced first-login password changes, password resets and session revocation.
- Transactional enrollment, verified offline payment recording, configurable expiry, renewals, suspension/restoration and attributable audit events.
- Question creation, answer/explanation editing through immutable versions, review status, archiving, CSV validation/import, and validated test publication.
- Server-controlled examination start/resume, one active attempt per student, answer revisions, retry/conflict handling, deadlines, idempotent submission, server scoring and completed answer review.
- Dashboard, progress, reports and history sourced from persisted attempts. Teacher screens support inspection of each student's attempts.
- SQLite local development storage plus a configurable PyMongo Async/MongoDB transaction adapter.

The original static source ZIP remains a historical deliverable. Its browser-local preview behavior no longer describes this connected source tree.

## Samples and policies

Development data includes three teacher accounts, eight illustrative student records, verified sample fee records, 32 original public sample questions, and small sample practice/mock tests. They are seeded only in development mode. Sample history is generated and scored from the corresponding stored question references, rather than presented as fabricated 100-question results.

Full tests require 100 distinct, reviewed questions before publication. Teachers still need to prepare, verify and approve the full bank. All demo credentials must be excluded from a real production database; production mode requires demo seeding to be disabled.

Ordinary subscription expiration blocks new tests while allowing an existing attempt to finish within its original deadline. Suspension blocks current authenticated access. Detailed answer review requires active access; aggregate history remains accessible after expiry. These follow the plan's proposed policies and still need teacher approval before paid launch.

## Verification and limits

Backend tests use isolated temporary SQLite databases. They cover authentication, permissions, ownership, enrollment linkage/idempotency, password reset revocation, forced changes, refresh replay, expiry, suspension, score boundaries, answer validation, deadline behavior, question versions, CSV imports and restart persistence.

Frontend tests exercise connected enrollment, errors, exam saves, retry, submission, post-completion review, score formatting and CSV escaping. Production compilation is also checked.

Frontend coverage now includes 57 tests across all registered pages and key interactions. The 37 route/interaction checks also pass using actual development Atlas response snapshots, stored only in ignored test artifacts. Refresh now visibly reports progress and updates detailed result/review records; pagination clamps to valid pages after record counts change. The HTTP asset checker verifies 25 SPA deep links and 44 served JavaScript/import URLs. It reproduced the shared chart dependency's HTTP 504 failure; separate Vite caches for development/tests/build and explicit dependency optimization resolve it. Error boundaries provide recovery actions for future page-load failures. These component and HTTP checks do not replace visual browser QA.

Atlas network access is resolved. The separate `achivers_academy_dev` database is configured privately and seeded with mock data. All 21 backend tests passed against the real cluster, including transactions, concurrent saves, scoring, publication and restart persistence; the same suite also passed on isolated SQLite. A real HTTP enrollment-to-result workflow passed against the Atlas-backed API. Follow [Atlas setup and verification](ATLAS_SETUP.md) to repeat these checks. Desktop/mobile visual approval, backup restoration, capacity checks and production deployment remain outstanding; these integration results are not a production launch gate.

Exam saves now return compact revision acknowledgements without loading question documents. Start/resume, scoring and review batch-load question versions in the original test order. Pending edits made during an in-flight save are drained before save-and-exit succeeds, and failed saves keep the student in the exam. API liveness and database readiness are separate endpoints. Standard backend tests stay isolated from local Atlas credentials; `--atlas` is an explicit opt-in that uses randomly prefixed test collections inside the permitted development database. Cleanup removes only those generated collections, and no cross-database privileges are required.

## Next team work

1. Review the local workflows with teachers and approve policies and content language.
2. Prepare the complete reviewed question bank and publish validated tests.
3. Configure the separate production Atlas database and verify backup/restore, retention, quotas and expected-volume behavior. Development Atlas indexes, transactions and concurrent attempts have passed integration checks.
4. Complete desktop/mobile visual QA and keyboard/screen-reader review.
5. Extend administration to server-driven large-dataset paging and date-range reports, including database query-plan review. The current UI paginates its loaded academy snapshot.
6. Complete expected-volume load testing, recovery procedures, HTTPS hosting, final privacy/terms, and a controlled pilot.

The backend is a modular starting point, not a completed claim for every hardening or deployment milestone in the original master plan.
