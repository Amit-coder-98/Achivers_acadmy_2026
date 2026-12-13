# Application and content verification - 12 December 2026

**Latest update:** The MITvpu connection and Atlas-backed HTTP workflow pass. All 1,000 DOCX source placements are imported as ten full drafts, with 993 distinct imported questions. The current checks passed 34 local backend tests, the earlier 28-test Atlas run, 57 frontend tests with the imported-bank snapshots, the build, and 30 isolated source-paper grading scenarios. See [the content import report](CONTENT_IMPORT_2026-12-12.md) and [current Atlas verification](ATLAS_SETUP.md). TLS blockers and local-only checks below describe earlier checkpoints.

**Decision: application checks passed on isolated local data; final question content is not yet verified. Deployment is pending.**

## Completed checks

| Check | Result |
| --- | --- |
| Frontend dependency installation | `npm ci` completed; npm reported zero known vulnerabilities. This is not a complete security audit. |
| Frontend interaction/route/unit tests | 57 passed across six files. |
| Production frontend build | Passed. |
| Backend tests on isolated SQLite | 28 passed after the Atlas inventory extension: the existing application suite plus CSV diagnostic and content-audit coverage. |
| SPA deep links | 25 passed. |
| Served JavaScript/import resources | 44 passed, including the shared chart modules. |
| Real HTTP workflow through Vite | Teacher login, enrollment/payment, student first password change, exam start/save/resume/submit, server scoring, answer review, teacher reporting and logout passed. |
| Live CSV error handling after the fix | Preview and import rejected malformed/duplicate rows with correct row numbers and matching question IDs; the question bank was unchanged. |
| Read-only inventory of the original local SQLite database | 32 sample questions, four per subject; zero reviewed questions; ten demo tests. |
| Atlas connection/content audit | Blocked by TLS connection negotiation failure. The final Atlas dataset was not read. |
| Desktop/mobile visual browser QA | Not completed; the browser access host is unavailable. Automated route checks do not replace this. |

The backend suite emitted one existing Starlette/httpx test-client deprecation warning. No application test failed in the completed final suite.

The initial live workflow used a separate local database at `backend/data/verification-2026-12-12.sqlite3` and created labeled mock workflow records there. The original local database was preserved. Later in this session the preview switched to MITvpu and received the DOCX import described in the latest update above.

## Fixes made during this check

- Incomplete CSV rows now produce validation feedback instead of an unexpected error when an answer cell is missing.
- Duplicate diagnostics retain the original CSV row numbers even when earlier rows are invalid.
- Existing-record duplicates identify the matching question ID, subject and current/previous/archived status.
- Within-file duplicates identify the first matching CSV row.
- The answer-format message states that A-D and 0-3 are accepted.
- Invalid batches remain atomic: no questions are imported when any row has an error. Existing duplicate protection remains enabled.
- Added `backend/scripts/audit_content.py`, a read-only database/CSV audit command, with tests. It does not initialize the application, seed records, create indexes, delete records or migrate content.

## Content issue reported by the teammate

The teammate reports eight subject CSVs with 100 questions each, 800 records in `practice_questions`, and 100 duplicate errors when previewing Current Affairs. Those remote totals have not yet been independently confirmed because Atlas cannot currently be reached from this computer. The updated CSVs and content-review status file are also absent from this workspace.

The code reads application content from **`questions`**, not `practice_questions`. Records stored only in `practice_questions` will not appear in the application. Copying or renaming collections without checking their schemas and existing question versions is not an approved migration method.

The current duplicate rule compares trimmed, case-insensitive question text against **all records in `questions`, including archived questions and previous versions**, as well as the current CSV batch. Records stored only in `practice_questions` do not trigger this check. Therefore the duplicate warning must be traced to actual `questions` records or repetitions inside the uploaded file; the exact cause remains unverified.

## Reconcile the content safely

1. Restore Atlas connectivity: confirm the cluster is running and the current computer's public IP is permitted in Atlas Network Access. Keep TLS verification enabled.
2. Obtain the updated CSV folder and the content-review status file. Confirm the database name used by the teammate matches the application's private `.env` configuration.
3. From a project copy containing the new audit script, run:

   ```powershell
   backend\.venv\Scripts\python.exe backend/scripts/audit_content.py --csv-dir "C:\path\to\subject-csvs" --output frontend/test-artifacts/atlas-content-audit.json
   ```

   Replace the CSV path with the actual folder. The command uses the configured database and never falls back from Atlas to SQLite. The output file is created locally, excludes question/answer text and credentials, and will not overwrite an existing report. A successful command means the audit ran; consult the report's checks before approving content.

4. Compare `questions` and `practice_questions` schemas, subject totals, active versions, review status and duplicate matches. The audit reports unknown staging field names rather than assuming how to transform them.
5. If a question already exists correctly in `questions`, reconcile it with the source instead of reimporting it. If only an older/archived version exists, use the application's edit/version workflow after teacher review. If records exist only in staging, prepare an explicit validated mapping/import for genuinely missing questions. Preserve source records and existing attempts.
6. Resolve conflicting answer keys and explanations with the teacher. A review-status file is evidence to inspect, not automatic permission to mark every record reviewed.
7. Validate and import new records in batches of no more than 200 through the teacher workflow; reconcile counts with the source inventory.
8. Configure and publish the eight subject tests and two mixed mocks. Each full test needs 100 distinct reviewed questions. An 800-question bank alone does not prove that the two mixed mocks are configured and approved; agree on cross-test reuse and distribution with the teacher.
9. Run student start/save/resume/submit/review and teacher-report checks against the final content in a controlled development environment, then repeat the Atlas integration suite using its isolated test collections.

For the original local bank only, a separate audit has already been saved under ignored `frontend/test-artifacts/content-audit-local-2026-12-12.json`. This report covers sample data and does not establish the status of the teammate's imported bank.

## Remaining deployment gates

After content reconciliation, complete visual responsive/accessibility QA, a teacher/student pilot, expected-volume checks, supported-runtime validation, a separate clean production database with demo seeding disabled and real teacher credentials, HTTPS hosting, monitoring and tested backup restoration. See [the team handoff](../TEAM_HANDOFF.md) and [the Atlas guide](ATLAS_SETUP.md).

No production database migration or public deployment was performed. The ZIP dated 9 December predates these import fixes and the new audit script; it must be regenerated before handing off this updated source.

Follow-up connection diagnostics and the database inventory/reconciliation commands are recorded in [the Atlas investigation](ATLAS_INVESTIGATION_2026-12-12.md). Both Python and Node fail TLS before authentication despite successful DNS and TCP checks; this investigation has not established the remote content totals.
