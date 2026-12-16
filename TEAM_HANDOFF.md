# Achivers Academy - team handoff

Updated: **16 December 2026**

Project: MPSC Staff Nurse preparation website  
Status: **Live Free deployment verified; ten supplied papers published; content corrections and pilot acceptance remain.**

**Production setup:** **https://achivers-academy.onrender.com** is live on Render Free. The clean `achivers_academy` database contains the three requested administrators and selected draft content. Demo people/fees/attempts were not copied. Responsive layouts, custom initial student passwords and **Copy sign-in details** are deployed; login demo shortcuts are removed. Source is pushed to [the team repository](https://github.com/Amit-coder-98/Achivers_acadmy_2026). Linux CI, the Render Docker build, MongoDB readiness, all three public admin logins and public browser checks passed. Local verification includes 55 backend tests, 58 frontend tests, three startup checks and six viewport sizes. See [production checks](docs/PRODUCTION_CHECKS_2026-12-13.md) and [deployment/Free limits](docs/DEPLOY_RENDER.md). The private local `backend/data/production/ADMIN_LOGINS.txt` contains each admin's temporary password and live login URL; share individually. Secrets, original DOCX/ZIP files, question exports and dependencies are excluded from Git.

## Handover checklist — 16 December 2026

**Later 16 December publication update:** At the owner's explicit request, all eight practice papers and two mocks are published with 100 questions each. The archived question was restored. The student service returns **1,000 test slots using 993 unique current questions**; all ten exam starts passed isolated in-memory verification without production attempt writes. Source mappings/order were reconciled, and the existing Current Affairs attempt retains its previous version. The bank screen now separates unique questions from published test question slots. See [publication evidence and unresolved source issues](docs/CONTENT_PUBLICATION_2026-12-16.md).

**Ready for team and administrator handover.** The public login, process health and MongoDB readiness checks returned HTTP 200. The earlier handover inventory, before account use and the publication update above, confirmed **3 admins awaiting their first password change, 0 students, 0 demo users, 993 questions, 0 reviewed questions, 10 draft tests, 0 published tests and 0 attempts**. That read-only inventory did not change any accounts or content.

1. Give the receiving team access to the GitHub repository, Render service and Atlas project through each service's account/team controls. Confirm who owns deployment, database support and student support; account ownership/access transfer has not been performed by this checklist.
2. Share each admin's own entry from the private local `backend/data/production/ADMIN_LOGINS.txt`. Each admin signs in at **https://achivers-academy.onrender.com/login** and chooses a permanent password. Keep infrastructure secrets separate from the admin password sheet.
3. Have teachers resolve [the source correction list](docs/QUESTION_BANK_REVIEW_2026-12-13.md). All ten supplied papers are now published at the owner's request; apply corrections in new question/test versions to preserve existing attempts.
4. Enroll a real pilot student from **Students**, choose the initial password, record verified offline payment/access details, and use **Copy sign-in details**. Confirm the shared message contains the live URL, username and password; the student must change it at first sign-in.
5. With an approved paper, confirm student start/save/resume/submit, history/performance and the admin's student result/payment reports. Record the academy's acceptance before wider enrollment.
6. Assign backup/restore, monitoring and support ownership. Render Free sleeps after inactivity and may take time to wake; use the [documented limits](docs/DEPLOY_RENDER.md) when scheduling the pilot.

Deliverables are the repository, this handoff, [deployment instructions](docs/DEPLOY_RENDER.md), [verification report](docs/PRODUCTION_CHECKS_2026-12-13.md), [publication report](docs/CONTENT_PUBLICATION_2026-12-16.md) and the private administrator credentials shared individually. Original source documents stay with the content team. The owner authorised publication; source corrections, account-access transfer, backup restoration, expected-volume testing and pilot acceptance are still open.

**13 December update:** The revised DOCX ZIP is imported into Atlas: five question versions replaced the five source positions, 988 distinct records were reused, and four full v3 drafts were created. All 1,000 placements and 30 isolated scoring scenarios passed. The author still needs to address 19 paraphrased/repeated-problem pairs and incomplete/ambiguous source questions. Send [the correction list](docs/QUESTION_BANK_REVIEW_2026-12-13.md); see [the revision import report](docs/CONTENT_IMPORT_2026-12-13.md). No full tests were published.

**Testing the existing questions:** Run `npm run dev:qa` for the refreshed local full-paper preview. Student tester: `student.preview / Student@12345`; teacher tester: `teacher.preview / Teacher@12345`. Normal restarts reopen the saved copy without Atlas. To sync later changes, stop the preview and run `npm run dev:qa -- --refresh`. Wait for **Testing preview is ready** and keep the terminal open. Previous copies/results remain on disk. The current source passed all 51 backend tests, three Node startup checks, all source mappings and the 25-route/44-module resource checks. The preceding frontend suite/build passed before these source/tooling changes. See [the testing guide](docs/TEST_EXISTING_QUESTIONS.md).

**12 December checkpoint:** The user switched to **MITvpu / achivers_academy_dev**. All 1,000 DOCX source placements are now imported into `questions`, using 993 distinct records and ten full 100-question DRAFT tests. Questions remain unreviewed; proposed repairs affecting 21 questions require teacher approval. The 32 existing samples were retained. Checks passed: 34 local backend tests, the earlier 28-test Atlas run, 57 frontend tests with imported-bank snapshots, the build, and 30 isolated scoring scenarios. See [content import and corrections](docs/CONTENT_IMPORT_2026-12-12.md) and [current Atlas verification](docs/ATLAS_SETUP.md). No production deployment has been performed.

## 1. What is included

The source ZIP has one `Achivers-Academy/` folder containing both `frontend/` and `backend/`, installation/startup scripts, tests and project documentation. The frontend uses React and TypeScript; the API uses FastAPI with SQLite for local development and MongoDB Atlas support.

Dependencies, generated builds, private `.env` files, signing keys, local databases, test artifacts and older ZIPs are excluded. Install dependencies after extraction. Existing development records and private Atlas credentials are not transferred. Raw question DOCX/PDF source files are not bundled; collect the originals from the shared Drive separately.

## 2. What is completed

| Area | Implemented behavior |
| --- | --- |
| UI and navigation | Student and teacher workspaces, navy/white/gold styling, responsive layouts and top navigation with all workspace options. |
| Authentication | Student/teacher login, password hashing, HttpOnly session cookies, refresh/logout, role and ownership checks, temporary passwords and required first-login password change. |
| Enrollment and fees | Teacher-managed enrollment, verified offline payment records, subscriptions, renewals, access suspension/restoration and password reset. |
| Question bank | Create/edit, version history, review status, archive, CSV template, validation preview, duplicate checks and CSV import. |
| Test management | Draft configuration and publication checks. Full published tests require exactly 100 distinct, available, teacher-reviewed questions. Published versions preserve the content used by existing attempts. |
| Exam workflow | Timed exams, one active attempt per student, answer saving/retry, resume, clear answers, mark for review, question navigation and confirmed submission. |
| Scoring and results | Server-side scoring (+1 correct, -0.25 incorrect, 0 skipped), answer explanations after submission, history, performance charts and reports/exports. |
| Administration | Student records, payment records, academy metrics and teacher-attributed activity logs. |
| Persistence | Local SQLite and Atlas adapters. Development Atlas connectivity, indexes, transactions and application workflows have been verified. |
| Page fixes | Performance/History shared chart loading fixed; visible refresh feedback, detail/review refresh, pagination recovery and page error boundaries added. |

The fixture seed is **development sample data**, including 32 questions and two small mixed mocks of 16 questions each. Separately, the active Atlas database now contains the imported original DOCX bank and full drafts described above. Sample records and payments remain development-only; a clean local setup without the private Atlas configuration shows only the fixture seed.

### Recorded verification

The historical baseline below was recorded on **5 December 2026**. Current 12 December import/test results are in the checkpoint above and the content import report:

- 57 frontend tests and the production frontend build passed.
- 21 backend tests passed on SQLite; the same 21 passed against development Atlas.
- A real HTTP enrollment-to-exam-to-result workflow passed.
- 37 route/interaction checks passed with captured development API responses; these are part of the frontend coverage, not an additional 37 unique tests.
- 25 SPA deep links and 44 served JavaScript/import URLs passed resource checks.

These historical results do not establish production capacity. Current browser/device verification is recorded above; backup restoration, expected-volume load testing, broader accessibility/physical-device acceptance and academy pilot approval remain outstanding. Packaging checks on 9 December verify archive contents and integrity; they do not repeat the application suites.

## 3. Install and run after extracting

Install Node.js 24 (with npm) and Python. The recorded Windows development environment was Node.js 24.13.0, npm 11.6.2 and Python 3.10.9. The deployed Docker image and successful Linux CI use Python 3.13.

Open PowerShell inside the extracted `Achivers-Academy` folder, where `package.json` is located:

```powershell
npm run setup
npm run dev:local
```

`setup` installs the backend and frontend dependencies. `dev:local` starts both services with SQLite and sample data, without needing Atlas credentials.

- Website: http://127.0.0.1:5173
- API documentation: http://127.0.0.1:8000/docs
- Stop both services: **Ctrl+C**

| Development role | Username | Password |
| --- | --- | --- |
| Student | `student.demo` | `Student@12345` |
| Teacher | `teacher.shreya` | `Teacher@12345` |

These public demo credentials must never be used for real accounts.

### Use the shared development Atlas database only when configured

```powershell
Copy-Item backend/.env.example backend/.env
```

Have the database owner provide credentials privately and allow this computer's IP in Atlas Network Access. Configure `MONGODB_URI` and `MONGODB_DB=achivers_academy_dev` in the private `backend/.env`, then run:

```powershell
backend\.venv\Scripts\python.exe backend/scripts/check_database.py
npm run dev
```

Ordinary `dev` uses the configured database. A configured Atlas connection does not silently fall back to SQLite. Local SQLite records are not automatically migrated. Never put database credentials in frontend variables or share `.env` in a ZIP. See [the Atlas guide](docs/ATLAS_SETUP.md).

## 4. Content intake workflow and current review task

**Initial import is completed:** ten DOCX files (eight subject sets and two mocks), each with 100 questions, were supplied and imported on 12 December. The current task is teacher review of the bank and its [logged source repairs](docs/CONTENT_IMPORT_2026-12-12.md), followed by publication. Use the workflow below for future source updates and report missing/unclear content to the team.

**The teacher website accepts CSV rather than direct DOCX upload.** Operator scripts now prepare the supplied DOCX ZIP and import it as drafts, with hashes, backups and a correction log. They are tailored to these document formats. Simply copying DOCX files into the project does not add them to the application.

1. Keep the original DOCX files unchanged. Make a working copy and inventory each filename, subject, question count, answer-key availability and reviewer.
2. Confirm how source documents map to the eight subjects. The first import contained eight subject papers and two mixed mocks; general-science mock subsections map to GS1 or GS2 using their source headings.
3. Extract and clean each question, its four options, one correct answer, explanation and source reference. Preserve the original wording, language, symbols and option order. Record the source filename and original question number in `source`.
4. Ask the teacher to resolve missing keys, ambiguous answers, duplicate questions, incorrect option ordering and any tables/figures/formulas that do not transfer correctly. Do not invent answers or explanations. Recheck time-sensitive current-affairs content.
5. Sign in as a teacher, open **Question bank**, and download the CSV template from the import controls. Use that template as the source of truth.
6. Save CSV files as UTF-8, with at most **200 questions per import batch**. Properly quote values containing commas, quotes or line breaks. Prefer answer letters **A, B, C or D**; numeric indices are **0-3**, not 1-4.
7. Start with a small batch. Run the validation preview, fix every reported error and duplicate, then import. Reconcile imported counts against the file inventory; keep unresolved questions in a separate working list.
8. Inspect the imported questions and answers in the UI against the originals. Keep `reviewed=false` until a teacher has actually approved the content, then mark approved questions reviewed.
9. Configure the planned eight subject practice tests and two mixed mock tests. Each full publication needs 100 distinct reviewed questions. This is 1,000 question placements; agree with the teacher whether questions may be reused across different tests and how mocks should be distributed.
10. Verify a complete test as a student: question order, options, answer saving/resume, submission, marks, explanations and reports. Get teacher approval before publishing content for real students. Use new versions for later corrections so old attempts retain their original content.

CSV header:

```csv
subject,topic,question,option_a,option_b,option_c,option_d,correct_option,explanation,source,reviewed
```

| Subject code | Subject |
| --- | --- |
| `CA` | Current Affairs |
| `POL` | Indian Constitution & Civics / Indian Polity |
| `HIS` | Indian History |
| `GEO` | Geography |
| `ECO` | Indian Economy |
| `GS1` | General Science I |
| `GS2` | General Science II |
| `MAT` | Intelligence & Mathematics / Reasoning & Mathematics |

Content is ready when every source document is accounted for, approved question counts reconcile, all publication rules pass, and teachers confirm that questions, keys and explanations match the source documents.

## 5. Remaining work before paid production launch

Adding the original questions alone does **not** finish production readiness.

| Priority | Work remaining | Suggested owner |
| --- | --- | --- |
| 1 | Review the imported bank, approve/correct proposed repairs and source repetitions, then publish approved full tests. The initial DOCX import is complete. | Content team + teachers |
| 1 | Confirm the official syllabus, question language, exam duration/marking and test distribution. Approve subscription expiry, retakes, payment/refund and correction policies. | Academy owner + teachers |
| 1 | Each real administrator should change their temporary password, review/publish content, then enroll the first pilot student and confirm the shared credentials and student workflow. The clean production database and three admins are already deployed. | Academy admins + QA |
| 1 | Rehearse code rollback using a prior successful Render deployment. Hosting, HTTPS, origins, secure cookies and readiness checks are configured and verified. A code rollback does not undo database content changes. | Backend / operations |
| 1 | Schedule database backups with retention and successfully test restoration. | Database owner |
| 1 | Test expected peak login, answer-save and submission traffic; review runtime/dependency support, password-hashing concurrency, session/rate-limit cleanup and concurrent multi-tab refresh behavior. | Backend + QA |
| 1 | Extend the completed six-size browser checks with keyboard/accessibility, physical devices and slow/disconnected network acceptance. | Frontend + QA |
| 1 | Add monitoring, useful error logs, database readiness/uptime alerts and support ownership. | Operations |
| 1 | Run a teacher/student pilot, resolve defects and record launch approval. | Whole team |
| 2 | Add server-side filtering/pagination and focused queries for larger admin datasets; current client snapshots need capacity validation. | Backend + frontend |
| 2 | Keep GitHub CI green on future changes and check the deployed commit/readiness after automatic Render deployments. Initial source publication and Python 3.13 CI are complete. | Engineering |

Manual verified offline payments are already the V1 workflow. A payment gateway, live classes or a separate mobile app can be planned later if required.

## 6. Checks for the next development changes

From the project root after setup:

```powershell
npm test
npm run build
backend\.venv\Scripts\python.exe -m pytest -q backend/tests -c backend/pytest.ini
```

With the development services running, check served routes/modules:

```powershell
backend\.venv\Scripts\python.exe scripts/check_frontend.py
```

Default backend tests use temporary SQLite databases. Atlas integration tests are opt-in and use temporary prefixed collections inside the development database; follow [the Atlas guide](docs/ATLAS_SETUP.md) before running them. The HTTP smoke script creates labeled development workflow records, so use it only in development.

For implementation detail, see [README](README.md), [dynamic implementation](docs/DYNAMIC_IMPLEMENTATION.md), and [the master development plan](MPSC_Staff_Nurse_Master_Development_Plan.md). The master plan describes the intended product; this handoff records the current implementation and remaining work.
