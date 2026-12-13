# MPSC Staff Nurse Exam Preparation Platform

**Master development plan | Version 1.0 | 25 November 2026**

**Status:** Implementation in progress. Static UI completed; connected local development application implemented on 28 November 2026. See the implementation status below and `README.md` for current setup and remaining release work.
**Target:** Subscription-based, mobile-friendly preliminary examination preparation website.  
**Infrastructure budget:** ₹0/month for development and pilot, subject to free-tier limits. Students pay teachers directly; no online payment gateway is required.

---

## 1. Product objective and scope

Build a full-stack platform where three teachers administer paid student access, and students practice syllabus-aligned MCQs under examination conditions. Store student records centrally and allow every authorized teacher to review student performance.

### 1.1 Question bank

| ID | Subject | Practice questions |
|---|---|---:|
| CA | Current Affairs | 100 |
| POL | Indian Constitution and Civics | 100 |
| HIS | Indian History | 100 |
| GEO | Geography | 100 |
| ECO | Indian Economy | 100 |
| GS1 | General Science I – Physics and Chemistry | 100 |
| GS2 | General Science II – Biology, Hygiene and Public Health | 100 |
| MAT | Intelligence Test and Mathematics | 100 |
| | **Total practice questions** | **800** |

Two mixed mock tests, each containing 100 questions, bring the total to **1,000 question slots across 10 tests**. Prefer 200 additional distinct questions for the mocks; any reuse must be intentional and approved. A balanced mock can allocate 12–13 questions per subject (four subjects with 13 and four with 12); this is a proposed distribution, not an official MPSC weightage.

### 1.2 Examination rules

| Rule | Value |
|---|---|
| Questions per test | 100 |
| Duration | 60 minutes |
| Maximum marks | 100 |
| Correct answer | +1 |
| Incorrect answer | −0.25 |
| Unattempted | 0 |
| Submission | Manual or automatic at deadline |
| Answer review | After completion only |
| Retakes | Allowed by default; configurable later |

`score = correct_count - 0.25 * incorrect_count`

Example: 70 correct, 20 incorrect, 10 unattempted = 65 marks. Accuracy = 70/90 × 100 = 77.78%. Keep negative scores rather than silently clamping them to zero unless the teachers approve a different rule.

### 1.3 Scope decisions

- Preliminary exam only for V1. Nursing-specific mains syllabus is outside the initial release.
- No public registration. Only three pre-provisioned teacher accounts can create students.
- Teachers collect payments offline (UPI, cash, bank transfer) and record verified payments manually.
- Students use usernames and passwords provided by teachers; a temporary password must be changed on first login.
- All three teachers have equal administrative privileges initially; every admin action is attributable to an individual account.
- English-first interface and question bank proposed; Marathi/bilingual support can be added, or approved for V1 before content preparation.
- No paid email, SMS, AI, WhatsApp API, custom domain, or third-party payment gateway in V1.
- No online proctoring, native mobile app, public leaderboard or live classes in V1.

## 2. Technology stack

| Layer | Technology | Purpose |
|---|---|---|
| Frontend | React, Vite, Tailwind CSS | Responsive UI |
| Routing | React Router | Public, student and admin routes |
| State | Redux Toolkit | Exam and authentication state |
| API client | Axios | REST integration |
| Charts / icons | Recharts, Lucide React | Reports and navigation |
| Backend | Python, FastAPI, Uvicorn | REST API and business rules |
| Validation | Pydantic, pydantic-settings | Schemas and environment config |
| Database | MongoDB Atlas M0 | Persistent data |
| Driver | PyMongo Async API | Nonblocking database operations and pooling |
| Password hashing | Argon2id (pwdlib or argon2-cffi) | Secure password storage |
| Authentication | Short-lived JWT access token + rotating refresh token | Session management |
| Authorization | Server-side RBAC and ownership checks | Admin/student separation |
| Testing | Pytest, HTTPX, Vitest, React Testing Library | Automated tests |
| Load testing | Locust or k6 | Concurrent exam validation |
| Source control / CI | Git, private GitHub repository, GitHub Actions | Version control and checks |
| Frontend hosting | Cloudflare Pages free plan | Static React build |
| Backend hosting | Render free web service (pilot only) | Python service |
| Backup | MongoDB Database Tools | Encrypted off-host backups |

Pin compatible dependencies and commit lockfiles. Do not introduce Redis, Celery, Docker orchestration or microservices until there is a measured need. Docker is optional for reproducible local development.

## 3. Architecture

```mermaid
flowchart TD
    A[Three teacher admins] --> F[React frontend / Cloudflare Pages]
    S[Subscribed students] --> F
    F -->|HTTPS REST API| B[FastAPI / Render]
    B --> AUTH[Authentication and authorization]
    B --> SUB[Student, payment and subscription services]
    B --> EX[Question bank and examination engine]
    B --> REP[Results, reports and audit service]
    AUTH --> DB[(MongoDB Atlas M0)]
    SUB --> DB
    EX --> DB
    REP --> DB
    DB --> BK[Encrypted off-host backups]
```

Use a modular monolith: routers → service layer → repository layer → MongoDB. Keep business rules out of HTTP routes and React components. All data access goes through the backend; never expose the Atlas URI to frontend code. The frontend hosts only the application bundle, not private question banks or answer keys.

## 4. Users, permissions and workflows

| Action | Admin | Active student | Expired student |
|---|---|---|---|
| Login / change password | Yes | Yes | Yes |
| Create/reset/deactivate student | Yes | No | No |
| Verify payment / renew subscription | Yes | No | No |
| Manage questions and publish tests | Yes | No | No |
| View all student records/reports | Yes | No | No |
| Start new tests | No (admin preview separate) | Yes | No |
| Save answers / submit existing attempt | Admin cannot edit | Own eligible attempt only | Only according to documented grace policy |
| View own past scores | Not applicable | Yes | Yes (proposed) |
| Review correct answers/explanations | Yes | Own completed attempts | No (proposed) |

Disabled users cannot log in or continue authenticated access. No one can retrieve a stored password. Teachers can reset student passwords, not read them. Admin account provisioning is a protected operator script; never expose public admin registration.

### 4.1 Enrollment workflow

1. Teacher receives fees and verifies payment manually.
2. Teacher creates student with name, unique username and optional mobile number; set validity start/end and fee amount.
3. Backend creates account, subscription and payment record; link them through a unique enrollment operation ID to support safe retries. Use a transaction if supported and tested, otherwise implement recoverable pending state and reconciliation. Do not activate an account until all required records are committed.
4. Generate a cryptographically random temporary password; display once to the admin. Share credentials manually through a private channel, e.g. WhatsApp.
5. Student logs in and must change the temporary password before accessing exam APIs.
6. Access remains valid until `expires_at`, evaluated by the server. Renewal extends an active subscription from its current expiry, or starts from the chosen date if already expired.
7. Teacher can revoke access, reset password or inspect historical performance. Record all such actions in the audit log.

### 4.2 Subscription policy

- Validity is configurable (e.g. 30/90/180/365 days or a custom end date). No fixed fee assumed.
- Store timestamps in UTC; display in Asia/Kolkata. Use `starts_at <= now < expires_at`.
- Maintain separate account and subscription states. Payment verification alone does not grant access.
- Proposed grace rule: ordinary expiration prevents new attempts but lets an already started attempt finish within its original 60-minute deadline; manual suspension/revocation blocks access immediately. Confirm this with teachers.
- Preserve previous subscriptions/payments and exam history during renewal.
- Never use a TTL index on subscriptions, payments, or examination records that need historical retention.

## 5. UI and page requirements

### Public and authentication

- Landing page: course features, syllabus overview, contact instructions, login.
- Login: username/password, generic invalid-credentials error, contact teacher for password reset.
- Mandatory first-login password change.
- Privacy notice and terms of use; explain payment and access duration.

### Student portal

- Dashboard: subscription validity, eight subject cards, two mock tests, progress summary.
- Exam instructions: marking rules, time limit, start/resume action.
- Exam: timer, one question at a time, four options, previous/next, question palette, clear answer, mark for review, submit confirmation, sync indicator.
- Result: marks, correct/incorrect/skipped, accuracy, time taken, subject-wise breakdown for mocks.
- Review: selected and correct answers, explanation, question source where available.
- History: completed attempts, dates, scores and personal progress.
- Profile: change password, logout.

### Teacher/admin portal

- Dashboard: total/active/expired students, attempts, average marks, subject performance.
- Students: paginated searchable list, create, view, edit, reset password, activate/deactivate.
- Subscriptions: validity and renewal management; upcoming expirations.
- Payments: fee verification, amount, date, payment method, optional reference.
- Question bank: add/edit, validate and bulk import CSV; archive rather than destructive deletion.
- Test management: publish practice/mock versions; preview question lists and validate counts.
- Student report: individual attempt history and detailed performance.
- Reports: paginated aggregates and CSV exports, filtered by date, student and subject.
- Audit logs: identify teacher and action, with redacted sensitive information.

## 6. MongoDB data model

Use ObjectId references internally and stable public IDs where useful. Validate documents through backend schemas and optional MongoDB validators. Do not store the entire question text with each attempt. Published questions and tests are immutable versions.

| Collection | Key fields / purpose |
|---|---|
| `users` | `_id`, `username_normalized`, `full_name`, `mobile`, `password_hash`, `role`, `status`, `must_change_password`, `created_by`, `created_at`, `updated_at`, `token_version` |
| `subscriptions` | `_id`, `student_id`, `starts_at`, `expires_at`, `status`, `payment_id`, `activated_by`, `created_at`, `revoked_at`, `operation_id` |
| `payments` | `_id`, `student_id`, `amount_paise`, `currency`, `method`, `reference`, `paid_at`, `verified_by`, `status`, `operation_id` |
| `subjects` | `_id`, `code`, `name`, `description`, `status` |
| `questions` | `_id`, `question_key`, `version`, `subject_id`, `topic`, `difficulty`, `question`, `options`, `correct_answer`, `explanation`, `source`, `status`, `reviewed_by`, `created_at` |
| `tests` | `_id`, `test_key`, `version`, `type`, `title`, `subject_id` (nullable for mock), `question_ids`, `duration_seconds`, `marks_per_correct`, `negative_marks`, `status`, `published_at` |
| `exam_attempts` | `_id`, `student_id`, `test_id`, `subscription_id`, `answers`, `review_flags`, `started_at`, `deadline_at`, `status`, `revision`, `submitted_at`, `result` |
| `sessions` | `_id`, `user_id`, `refresh_token_hash`, `family_id`, `expires_at`, `revoked_at`, `created_at` |
| `audit_logs` | `_id`, `actor_id`, `action`, `target_type`, `target_id`, `metadata_redacted`, `created_at` |

Optional `rate_limits` collection or equivalent shared durable mechanism for authentication throttling. Keep transient data bounded and remove expired records. Never include passwords, tokens or full payment details in logs.

### 6.1 Example question (JSON representation)

```json
{
  "question_key": "GS1_001",
  "version": 1,
  "subject_code": "GS1",
  "topic": "Physics",
  "difficulty": "easy",
  "question": "What is the SI unit of force?",
  "options": ["Joule", "Newton", "Watt", "Pascal"],
  "correct_answer": 1,
  "explanation": "Newton is the SI unit of force.",
  "source": "Teacher-reviewed physics reference",
  "status": "PUBLISHED"
}
```

This example uses `subject_code` for imports; resolve to `subject_id` on persistence. Option index is zero-based. The student exam response omits `correct_answer`, `explanation` and other fields that reveal the answer.

### 6.2 Example attempt (abbreviated JSON)

```json
{
  "student_id": "<user ObjectId>",
  "test_id": "<immutable test version ObjectId>",
  "subscription_id": "<subscription ObjectId>",
  "answers": {"0": 1, "2": 3},
  "review_flags": [4, 6],
  "started_at": "2026-11-25T10:00:00Z",
  "deadline_at": "2026-11-25T11:00:00Z",
  "status": "IN_PROGRESS",
  "revision": 2,
  "submitted_at": null,
  "result": null
}
```

Answers reference fixed positions in the immutable test question list. Missing entries are unanswered. Store results with correct/incorrect/unattempted counts, score in quarter-mark integer units (e.g. 260 = 65.00), accuracy, time taken and per-subject aggregates. Question version references preserve historical review accuracy without duplicating text.

### 6.3 Index plan

| Collection | Index |
|---|---|
| users | unique `username_normalized`; `(role,status,created_at)` |
| subscriptions | `(student_id,expires_at)`; `(status,expires_at)`; unique `operation_id` |
| payments | `(student_id,paid_at)`; unique `operation_id` |
| subjects | unique `code` |
| questions | unique `(question_key,version)`; `(subject_id,status,topic)` |
| tests | unique `(test_key,version)`; `(type,status,subject_id)` |
| exam_attempts | `(student_id,started_at)`; `(test_id,status,submitted_at)`; `(status,deadline_at)`; unique partial index on `student_id` when `status=IN_PROGRESS` (one active test per student) |
| sessions | unique `refresh_token_hash`; `(user_id,revoked_at)`; TTL on `expires_at` |
| audit_logs | `(actor_id,created_at)`; `(target_type,target_id,created_at)` |

Confirm query plans with `explain()` and avoid excessive indexes because they consume storage. Ensure any expired attempt is finalized before starting another. Create indexes using an idempotent deployment script.

## 7. REST API contract

Use `/api/v1` prefix; JSON payloads; UTC ISO-8601 timestamps; documented Pydantic request and response models. Pagination must have a maximum page size. Standard errors include a stable `code`, user-safe `message`, and `request_id`.

| Method | Path (relative to `/api/v1`) | Access |
|---|---|---|
| GET | `/health` | Public; no sensitive diagnostics |
| POST | `/auth/login` | Public, rate limited |
| POST | `/auth/refresh` | Valid refresh session |
| POST | `/auth/logout` | Authenticated |
| POST | `/auth/change-password` | Authenticated |
| GET | `/auth/me` | Authenticated |
| GET | `/admin/dashboard` | Admin |
| GET/POST | `/admin/students` | Admin |
| GET/PATCH | `/admin/students/{id}` | Admin |
| POST | `/admin/students/{id}/reset-password` | Admin |
| GET/POST | `/admin/students/{id}/subscriptions` | Admin |
| POST | `/admin/subscriptions/{id}/revoke` | Admin |
| GET/POST | `/admin/payments` | Admin |
| GET/POST | `/admin/questions` | Admin |
| POST | `/admin/questions/import` | Admin |
| PATCH | `/admin/questions/{id}` | Admin; create new version if published |
| POST | `/admin/questions/{id}/archive` | Admin |
| GET/POST | `/admin/tests` | Admin |
| PATCH | `/admin/tests/{id}` | Admin; draft only |
| POST | `/admin/tests/{id}/publish` | Admin |
| GET | `/admin/students/{id}/attempts` | Admin |
| GET | `/admin/attempts/{id}` | Admin |
| GET | `/admin/reports` | Admin |
| GET | `/admin/reports/export` | Admin |
| GET | `/admin/audit-logs` | Admin |
| GET | `/student/subscription` | Student |
| GET | `/subjects` | Active subscriber |
| GET | `/tests` | Active subscriber |
| POST | `/tests/{id}/start` | Active subscriber |
| GET | `/attempts/active` | Student |
| GET | `/attempts/{id}` | Attempt owner, eligible access |
| PATCH | `/attempts/{id}/answers` | Attempt owner, eligible access |
| POST | `/attempts/{id}/submit` | Attempt owner, eligible access |
| GET | `/attempts/{id}/result` | Attempt owner, completed |
| GET | `/attempts/{id}/review` | Attempt owner, completed, active subscription |
| GET | `/student/history` | Student |

Suggested error codes: 400 invalid request, 401 invalid/expired authentication, 403 forbidden/subscription expired/password change required, 404 unavailable resource, 409 attempt revision conflict or active attempt exists, 422 validation error, 429 throttled, 503 temporary service unavailable. Use consistent 404/403 behavior to avoid exposing other students' records.

## 8. Examination engine specification

### 8.1 Start and resume

- Validate session, student ownership, account status, subscription and published test.
- Finalize any overdue previous attempt; prevent more than one active attempt using an atomic operation and unique partial index.
- Generate `started_at` and `deadline_at = started_at + 3600 seconds` on server. Return these plus `server_now` and the fixed versioned questions, without answer keys.
- Make start requests idempotent with a client request ID or existing active attempt return. Reload resumes the same attempt, not a new 60-minute timer.
- Fetch all 100 questions in a single authorized request; no API call for every next/previous click.

### 8.2 Timer and answer saving

- Browser renders countdown based on server deadline and server-clock offset; recalculate on tab focus/reconnect. Never trust the client's timestamp to accept late answers.
- Save changes locally as a temporary recovery buffer, scoped to user and attempt; clear after acknowledged submission or logout. Avoid persisting question text/answer keys locally; never store credentials or tokens there.
- Batch changed answers every 15–30 seconds (with jitter), on manual submit and when practicable before navigation. No write if nothing changed.
- Display `Saved`, `Saving`, `Offline – pending` and `Retry` states. Warn before leaving with unsynced changes.
- Every save validates question positions and option indices, checks deadline and account policy, and uses atomic compare-and-set revision checking to avoid conflicting tabs and stale updates. Validate request size and cap at 100 answer positions.
- Server acknowledges accepted revision; client retries transient failures with bounded backoff. On 409, refresh state and reconcile rather than blindly overwrite. Keep submission disabled while unresolved before deadline.
- If offline at deadline, only previously server-acknowledged answers count. Inform students clearly; client timestamps cannot extend the timer or prove an answer was selected before expiry.

### 8.3 Submit and finalize

- Manual submit sends any remaining answers before deadline, then locks attempt and computes score from server-side answer key. Prefer a single atomic submission workflow including final answer changes and result persistence, guarded by current revision and deadline.
- If deadline passed, reject new answers and finalize using last accepted answers. The state transition and result write must be idempotent; simultaneous submit/expiry requests must produce one result.
- For free Render deployment, do not depend on an always-running background worker. Finalize expired attempts on resume, history/report reads and subsequent authenticated interactions. Optional bounded reconciliation job later. UI should automatically request submission at zero and retry if network fails.
- If result computation fails, preserve answers, retain a recoverable state, and retry safely; never invent a score or duplicate an attempt.
- Result review references immutable published question versions. No editing of answers after completion.

### 8.4 State model

```mermaid
stateDiagram-v2
    [*] --> IN_PROGRESS
    IN_PROGRESS --> COMPLETED: manual submit before deadline
    IN_PROGRESS --> COMPLETED: deadline reached / finalize saved answers
    IN_PROGRESS --> CANCELLED: administrative revocation / approved invalidation
    COMPLETED --> [*]
    CANCELLED --> [*]
```

Record completion reason (`MANUAL`, `TIME_EXPIRED`) or cancellation reason. Do not delete cancelled attempts without an agreed retention policy.

## 9. Security and privacy requirements

- Hash passwords with Argon2id; tune parameters to available backend memory and concurrency. Never store or log plaintext passwords.
- Short-lived access tokens (proposed 10–15 minutes); refresh token rotation, hashed server-side records, replay detection, revocation on logout/password reset/account disable. Validate issuer, audience, expiry, token type and signature.
- Prefer same-origin API routing or a reviewed reverse proxy for Secure HttpOnly SameSite refresh cookies; keep access token in memory. If using separate `pages.dev` and `onrender.com` origins, test cross-site cookie restrictions and CSRF protections before launch. Do not solve blocked cookies by storing long-lived refresh tokens in LocalStorage. Same-origin proxy quotas must also be included in capacity planning.
- Restrict CORS to exact approved frontend origins. Use HTTPS everywhere and CSRF checks where cookie authentication is used.
- Enforce RBAC, account status, subscription eligibility, mandatory password change and ownership at backend level for every relevant endpoint. UI route protection is not a security boundary.
- Use rate limits on login, password reset, exports and expensive operations. Avoid username enumeration; restrict admin session lifetimes and consider MFA before commercial launch.
- Prevent NoSQL injection by validating typed inputs and never accepting raw client-defined query operators. Limit request body sizes, CSV imports and pagination. Escape spreadsheet formula cells in exports.
- Keep MongoDB credentials, JWT keys and admin bootstrap secrets in environment variables. No secrets in Git or frontend Vite variables. Use least-privilege DB credentials and restricted network access where host egress allows it.
- If free hosting requires broad Atlas network access, document the risk, enforce TLS and strong unique DB credentials, and prefer allowlisting known egress ranges where available.
- Collect only necessary student information. Do not store bank card data, UPI credentials or unrelated identity documents. Define retention, deletion, access correction and backup procedures with teachers before launch.
- No system can completely stop students from copying displayed question text or sharing credentials. This is a self-practice platform, not a proctored examination system.

## 10. Question bank preparation and quality control

Use a private CSV/JSON source bank and Python validation/import scripts. Suggested CSV columns:

```text
question_key,subject_code,topic,difficulty,question,option_a,option_b,option_c,option_d,correct_option,explanation,source,review_status
```

- Generate/collect 100 questions for each of eight subjects and 200 mock slots.
- Require exactly four distinct options and one correct answer. Map A–D to indices 0–3 on import.
- Detect duplicate IDs, normalized question text, missing fields and invalid options. Flag near-duplicates for teacher review.
- Ensure every question maps to the supplied syllabus and topic. Include difficulty mix and topic coverage; teachers approve distribution.
- Verify answer accuracy and explanations; use reliable references, particularly for public health and current affairs. Date-stamp time-sensitive questions and review outdated content periodically.
- Respect copyright; use original or licensed questions rather than copying commercial question banks.
- Preview import errors before writing; make repeated imports idempotent. Publish only teacher-approved versions; verify all ten tests contain 100 valid question references.

## 11. Free infrastructure and capacity planning

Free-tier figures below checked against provider documentation on 25 November 2026. Limits can change; review again before deployment. No production uptime or student capacity is guaranteed.

| Provider | Pilot limit / consideration |
|---|---|
| MongoDB Atlas M0 | 512 MB data plus indexes; 100 ops/s; up to 500 connections; no managed backup; idle pause after 30 days without connections |
| MongoDB transfer | 10 GB incoming and 10 GB outgoing separately per rolling seven-day period; excess traffic can be throttled |
| Render free | 750 instance-hours/month per workspace; sleeps after 15 minutes without inbound requests; restart/cold-start may take about a minute; bandwidth limits and external-traffic restrictions apply |
| Cloudflare Pages free | 500 builds/month, up to 20,000 files/site; static frontend; dynamic proxy/Functions have separate limits |
| GitHub | Private repository and free-plan CI subject to account quotas |

MongoDB storage is a hard limit: writes may fail when quota is exceeded. Render free is unsuitable for a guaranteed always-on paid service. Do not use artificial keep-alive traffic to bypass provider restrictions. Atlas and Render terms and limits must be reviewed before accepting paid students.

### 11.1 Storage estimate

Assumptions: fixed application data 5 MB; user/subscription/payment allowance 10 KB per student; 5 KB per attempt (including illustrative index allowance); 10 lifetime attempts/student. Decimal units for planning, not actual BSON measurement.

`estimated_MB = 5 + student_count * (10 + lifetime_attempts * 5) / 1000`

| Students | Lifetime attempts/student | Estimated MB |
|---:|---:|---:|
| 100 | 10 | 11 |
| 500 | 10 | 35 |
| 1,000 | 10 | 65 |
| 2,500 | 10 | 155 |
| 5,000 | 10 | 305 |
| 8,000 | 10 | 485 |
| 1,000 | 100 | 515 |

1,000 text-based MCQs alone are expected to occupy roughly 1–3 MB, depending on text lengths. Actual student records, indexes, repeat attempts, audit logs and sessions will alter estimates. Measure real collection sizes after seeding and pilot usage. These are storage projections, not supported concurrent-user counts.

### 11.2 Data transfer estimate

Assume 200 KB combined Atlas inbound/outbound traffic per completed test (illustrative; measure both directions independently). Ten attempts/student/week:

| Students | Combined estimated weekly transfer |
|---:|---:|
| 100 | 200 MB |
| 500 | 1 GB |
| 1,000 | 2 GB |
| 2,500 | 5 GB |
| 5,000 | 10 GB |

This does not include extra authentication, reporting, protocol overhead, backups or retries. A combined number is not directly comparable to either separate 10 GB allowance. Monitor actual Atlas transfer and Render bandwidth.

### 11.3 Concurrency estimate

For one batched write per active student every 30 seconds, average writes/s = concurrent students / 30.

| Concurrent students | Average answer-save writes/s |
|---:|---:|
| 50 | 1.7 |
| 100 | 3.3 |
| 200 | 6.7 |
| 500 | 16.7 |
| 1,000 | 33.3 |

These exclude reads, auth checks, final submissions and bursts. The 100 ops/s Atlas limit is not a promise of application throughput. Use pooled connections (start with a small pool e.g. 10–20; tune after tests), small projections, indexes, batched saves and immutable question-version caching. Never cache private responses at public CDNs. Avoid querying all 100 documents individually or re-reading all questions on every answer save.

### 11.4 Monitoring and growth plan

- Configure or manually monitor Atlas quota at 70%, 85%, 95%; check data transfer, operations/s, connections and slow queries. Review weekly during pilot.
- Track API error rates, latency, memory, login failures, unsaved-answer failures and submission success. Redact logs.
- Retain only necessary logs; archive older records securely only under approved retention rules. Never silently delete paid students' results to save space.
- Back up daily where feasible, verify weekly, test restore monthly. Use encrypted, access-controlled off-host storage; never public GitHub. Backups consume transfer quota.
- If pilot reliability or capacity fails, pause expansion. Choose a paid always-on backend if funding becomes available, or evaluate a portable alternative such as Cloudflare Workers + D1 (requires backend/database redesign). Keep exports and migration scripts available.
- ₹0 is a target within quotas, not a lifetime commitment or an SLA. Do not enable paid resources without owner approval.

## 12. Repository layout

```text
mpsc-nursing-exam/
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   ├── layouts/
│   │   ├── pages/{admin,student,auth}/
│   │   ├── routes/
│   │   ├── services/
│   │   ├── store/
│   │   ├── hooks/
│   │   └── utils/
│   ├── tests/
│   └── package.json
├── backend/
│   ├── app/
│   │   ├── main.py
│   │   ├── core/{config,security,dependencies,errors}.py
│   │   ├── database/{client,indexes}.py
│   │   ├── models/
│   │   ├── schemas/
│   │   ├── repositories/
│   │   ├── services/
│   │   ├── routers/{auth,admin,students,subscriptions,payments,questions,tests,attempts,reports}.py
│   │   └── utils/
│   ├── scripts/{create_admins,seed_subjects,import_questions,validate_questions}.py
│   ├── tests/
│   ├── requirements.txt
│   └── .env.example
├── question_bank/             # private sources; not in frontend build
├── docs/
├── .github/workflows/ci.yml
├── .gitignore
└── README.md
```

### Environment variables (examples only)

```dotenv
# Backend .env.example (no real secrets)
APP_ENV=development
MONGODB_URI=mongodb://localhost:27017
MONGODB_DB=mpsc_nursing
JWT_SECRET=REPLACE_WITH_RANDOM_SECRET
JWT_ISSUER=mpsc-exam-api
JWT_AUDIENCE=mpsc-exam-web
ACCESS_TOKEN_MINUTES=15
REFRESH_TOKEN_DAYS=7
ALLOWED_ORIGINS=http://localhost:5173
```

```dotenv
# Frontend .env.example (public config only)
VITE_API_BASE_URL=http://localhost:8000/api/v1
```

## 13. Local development and deployment

### 13.1 Local setup (after project scaffolding)

```bash
# Backend
cd backend
python -m venv .venv
source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env
# Start local MongoDB or configure a separate development Atlas database.
uvicorn app.main:app --reload --port 8000
```

```bash
# Frontend, in a second terminal
cd frontend
npm ci
npm run dev
```

Use isolated test storage: temporary SQLite databases by default, or randomly prefixed collections in an explicitly selected Atlas development/test database for the opt-in integration suite. Never seed synthetic students into production. The implemented backend initializes indexes and seeds eight subjects and mock development content. The protected teacher-provisioning script and reviewed CSV import are available; production teacher accounts and the full reviewed question bank still need preparation.

### 13.2 Deployment checklist

- [ ] Create private GitHub repository; commit no secrets or actual student data.
- [x] Configure the development Atlas cluster, database-scoped read/write user and approved network access; verify real integration tests. Production database/account setup remains separate.
- [ ] Configure Render backend with `backend` root, install command `pip install -r requirements.txt`, start command `uvicorn app.main:app --host 0.0.0.0 --port $PORT`, health endpoint and secret environment variables.
- [ ] Configure Cloudflare Pages frontend with `frontend` root, `npm ci && npm run build`, output `dist`, public API base URL and SPA navigation fallback.
- [ ] Verify HTTPS, CORS, refresh-cookie strategy, API security and correct environment isolation.
- [ ] Bootstrap exactly three individual admin accounts; securely deliver temporary credentials.
- [ ] Seed subjects and publish ten validated test versions.
- [ ] Run automated tests, end-to-end exam, backup/restore and load tests.
- [ ] Conduct teacher and student pilot; verify real quotas and reliability before opening paid access.
- [ ] Document recovery steps, support contacts and manual operations.

### 13.3 Backup example

```bash
# Run in a trusted environment with MONGODB_URI configured securely.
# Protect the output immediately using approved encryption and access controls.
mongodump --uri="$MONGODB_URI" --db=mpsc_nursing --archive=mpsc-backup.archive --gzip
```

Restore to an isolated database first, using appropriate namespace mapping. Verify users, question counts, subscriptions and exam records. Avoid secrets in command history/process logs; prefer supported secure configuration files where applicable. Schedule backups only on a trusted machine that is available when needed; no assumption that free hosting provides scheduled backups.

## 14. Testing and release acceptance criteria

### Unit and integration tests

- [ ] Score: all correct = 100, all incorrect = −25, all skipped = 0, 70/20/10 = 65; accuracy handles zero attempts.
- [ ] Test publishing rejects invalid question counts, duplicate positions and missing/unreviewed questions.
- [ ] Login rejects wrong credentials; forced password change, logout, reset and token revocation work.
- [ ] Student A cannot view Student B's attempt or access admin routes; expired subscription cannot start a test.
- [ ] Subscription renewal and manual revocation are correct at boundary timestamps.
- [ ] Start/retry does not create duplicate active attempts; timer does not reset on refresh or browser restart.
- [ ] Answer saving rejects invalid options, stale revisions and late updates.
- [ ] Concurrent submit/expiry requests create one final result; duplicate submit returns same result.
- [ ] No answer key appears in pre-submission payloads or public assets.
- [ ] Published version edits do not change old results; dashboard/report totals are correct.
- [ ] Audit logs identify the responsible teacher without exposing secrets.
- [ ] Import and enrollment retries cannot duplicate payment records or silently grant unpaid access.

### End-to-end and reliability tests

- [ ] Teacher creates account after verifying payment; student logs in, changes password and takes a test; all three admins can see the resulting record.
- [ ] Mobile, tablet, desktop layout; keyboard navigation, readable contrast, screen-reader labels and timer warnings.
- [ ] Browser refresh, multi-tab, disconnect/reconnect, network delay, Render cold start, service restart and expired deadline recovery.
- [ ] Unsynced answers clearly indicated; last saved answers recover after interruption.
- [ ] Load test with 50, 100, then 200 simultaneous simulated students; include burst login, start, saves and simultaneous submission. Use synthetic data and test environment; stop before provider quotas are exhausted.
- [ ] Proposed pilot thresholds: warm API p95 below 2 seconds for routine requests, no lost acknowledged answers, no duplicate results, no cross-user data leaks. Measure cold-start separately and document actual results. These are targets, not measured performance.
- [ ] Backup restoration succeeds and report/export accuracy is confirmed.

**Launch gate:** all critical security and exam integrity tests pass, teachers approve question bank, operational recovery is documented, free-tier risks are disclosed and accepted, expected user volume is known, and pilot reliability meets agreed thresholds. Do not claim production readiness solely because the website deploys successfully.

## 15. Master implementation roadmap

| Phase | Deliverables | Completion gate |
|---|---|---|
| P0 – Requirements | Teacher policy decisions, scope, expected usage | Teachers approve requirements |
| P1 – Foundation | Git repository, frontend/backend skeleton, config, DB client/indexes, CI | Both apps run locally; tests pass |
| P2 – Auth & roles | Login, refresh, logout, password change, admin bootstrap, guards | 3 admin accounts; no public registration; RBAC tests pass |
| P3 – Enrollment | Student CRUD, payment verification, subscriptions, renewals, reset | End-to-end enrollment; no unpaid access |
| P4 – Content | 8 subjects, question CRUD/import, immutable test publishing | Sample tests validated; teachers can manage content |
| P5 – Exam engine | Start/resume, deadline, save/retry, submit, server scoring | Timer and idempotency tests pass |
| P6 – Student UI | Dashboard, exam UI, result, review and history | Full exam journey works on mobile/desktop |
| P7 – Teacher UI | Dashboard, student records, reports, CSV, audits | All admins can inspect student performance |
| P8 – Question bank | 800 practice slots + 200 mock slots, explanations and review | All 10 tests published, content teacher-approved |
| P9 – Hardening | Auth security, privacy, backup/restore, concurrency and accessibility | Critical acceptance tests pass |
| P10 – Deployment | Atlas, Render, Cloudflare Pages, pilot and monitoring | Teacher-approved pilot and launch decision |

Content creation can run in parallel with P1–P7. Do not mark phases complete without working code, tests and documentation. Implement small, reviewable changes instead of generating the whole application in one untested step.

## 16. Pending decisions for the teachers

1. Expected number of registered students and peak simultaneous exams (not yet supplied).
2. Subscription fee, duration, renewal rules and refund/access terms.
3. Language: English, Marathi or bilingual at initial launch.
4. Whether unlimited retakes are permitted and whether expired users can see detailed historical answers.
5. Final mock-test subject distribution and whether mock questions must be unique.
6. Teacher permissions: all equal (current proposal) or a separate owner role.
7. Student data retention, backup owner and support procedure for outages.
8. Whether the free-tier reliability trade-off is acceptable before commercial enrollment.

## 17. Source references

### User-provided source documents

- `MPSC_Group_C_Staff_Nurse_Prelims_2026_English_Syllabus copy.docx`: eight subject divisions and their topic-level syllabus.
- `5_6300650352454673843.pdf`: Marathi overview specifying preliminary examination rules (100 questions, 100 marks, 60 minutes, 1/4 negative marking, Marathi and English), plus separate mains syllabus.
- Project conversation: three teacher-admins, paid student subscriptions, manual account creation and student access, centralized records, React/FastAPI/MongoDB stack and ₹0 infrastructure goal.

The supplied documents are the planning basis; independently confirm official MPSC notification and syllabus before publishing the exam platform as exam-aligned. The mock distribution, technical implementation and capacity projections are design proposals, not official examination rules.

### Official technology documentation

- MongoDB Atlas free limits: https://www.mongodb.com/docs/atlas/reference/free-shared-limitations/
- MongoDB storage FAQ: https://www.mongodb.com/docs/atlas/reference/faq/storage/
- Render free service restrictions: https://render.com/docs/free
- Cloudflare Pages limits: https://developers.cloudflare.com/pages/platform/limits/
- FastAPI: https://fastapi.tiangolo.com/
- PyMongo: https://www.mongodb.com/docs/languages/python/pymongo-driver/current/
- React: https://react.dev/
- Vite: https://vite.dev/
- Tailwind CSS: https://tailwindcss.com/
- OWASP guidance: https://cheatsheetseries.owasp.org/

---

**Next action (updated 5 December 2026):** Run `npm run dev` to use the privately configured Atlas development database; `npm run dev:local` explicitly selects SQLite. All 21 backend integration tests passed on Atlas and SQLite, and the Atlas-backed HTTP workflow passed. Review `docs/ATLAS_SETUP.md` and `docs/DYNAMIC_IMPLEMENTATION.md`. Next priorities are teacher policy approval, the complete reviewed question bank, browser visual QA, backup/restore, load testing and deployment/pilot acceptance. Production readiness has not been claimed.
