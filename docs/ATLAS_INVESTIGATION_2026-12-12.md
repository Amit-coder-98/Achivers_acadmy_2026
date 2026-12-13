# Atlas question storage investigation - 12 December 2026

**Later update:** The user switched to MITvpu. Its connection and application checks pass, and all 1,000 DOCX source placements have been imported as full drafts; see [current Atlas verification](ATLAS_SETUP.md) and [content import/review status](CONTENT_IMPORT_2026-12-12.md). The diagnostics below describe the previous `achiverscluster` connection and remain a historical record.

**Status: connection diagnostics completed; remote content location/counts are still unverified because TLS fails before authentication. No remote data was changed.**

## What is confirmed

| Item | Finding |
| --- | --- |
| Configured cluster | `achiverscluster` |
| Configured application database | `achivers_academy_dev` |
| Collection the application reads/writes | `questions` |
| Collection reported by the teammate | `practice_questions`, reportedly 800 records; not yet independently read |
| Correct-answer storage used by the app | `questions.answer`, an integer index from 0 to 3, linked to the four `options` |
| Explanations used by the app | `questions.explanation` |
| Test selection | `tests.questionIds` references the application question `id` values |
| Imported source CSVs/review file | Not found in this workspace or in a downloaded updated project archive |

The application does not query `practice_questions`. If the final records exist only there, they are staging content and will not appear in the application. If the same content already exists in `questions`, a second import is unnecessary. The live database must be inspected to distinguish these cases.

The 100 Current Affairs duplicate errors are not explained merely by the existence of `practice_questions`: the CSV preview checks `questions`, including archived and historical versions, and repetitions inside the submitted file. The improved preview identifies matching question IDs and original CSV row numbers.

## Connection findings from this computer

- DNS SRV lookup succeeds and returns three cluster hosts.
- TCP connections to port 27017 succeed for all three hosts.
- Verified TLS handshakes fail with `TLSV1_ALERT_INTERNAL_ERROR` on all three hosts, using both system trust and the certifi trust bundle.
- A separate Node.js 24 client using OpenSSL 3.5.4 fails with the same alert. This is not isolated to the Python client's older OpenSSL runtime.
- Explicit TLS 1.2 and TLS 1.3 checks also fail. Certificate and hostname verification remained enabled.
- No proxy environment variables are configured for the diagnostic processes.
- The Atlas browser session is signed out, so cluster settings could not be inspected through the UI.

These checks establish a failure before database login. They do not prove the exact server/network cause, validate credentials, or reveal database contents. Atlas project IP restrictions and network/TLS filtering still require verification by the Atlas owner. MongoDB documents IP access rules and other connection checks in its [connection troubleshooting guide](https://www.mongodb.com/docs/atlas/troubleshoot-connection/).

## Immediate access step for the Atlas owner

1. Open the Atlas project containing `achiverscluster` and confirm the cluster is active.
2. Under **Security > Network Access**, verify that **`152.58.45.152/32`** is an active entry. This is this computer's public IPv4 address at the time of the investigation; the address may change after changing networks.
3. Wait for the entry to become active, then retry from this project:

   ```powershell
   backend\.venv\Scripts\python.exe backend/scripts/check_database.py
   ```

4. If the entry was already active and TLS still fails, compare the same read-only connection check on the teammate's working network. Escalate the cluster/network TLS failure with the collected DNS, TCP and TLS results if necessary. Do not disable certificate verification or change stored questions to troubleshoot a transport failure.

The application database credentials do not provide an Atlas web-account session. An owner with project access must verify project network settings.

## Find where the questions are actually stored

The new audit command can run on the teammate's working computer immediately, or here after connectivity is restored. Use a project copy containing the updated `backend/scripts/audit_content.py` and the private local database configuration.

First locate question collections across databases this database account can already access:

```powershell
backend\.venv\Scripts\python.exe backend/scripts/audit_content.py --inventory --output frontend/test-artifacts/atlas-inventory.json
```

The inventory reports database names, question collection counts, whether each database matches the app configuration, and a sample's field **types**. It omits question/answer text and credentials. It requests only already-authorized databases, using MongoDB's [authorized database discovery](https://www.mongodb.com/docs/manual/reference/command/listdatabases/). Permission errors are reported without requesting broader privileges.

Then inspect the actual application database. Replace the name below if the inventory identifies a different intended development database:

```powershell
backend\.venv\Scripts\python.exe backend/scripts/audit_content.py --database achivers_academy_dev --output frontend/test-artifacts/atlas-content-audit.json
```

To compare the source CSVs too, add `--csv-dir "C:\path\to\subject-csvs"`. Use a new output filename on subsequent runs; existing reports are not overwritten.

The detailed report includes:

- Application question totals, current/reviewed/valid counts by subject and sample-content matches.
- Staging field names, subject totals and records incompatible with the app schema.
- Unique staging question texts missing from `questions`.
- Staging records already represented in `questions`, with existing question IDs.
- Comparable matching question texts whose subject/options/answer/explanation differ and require review.
- Test references, full-test publication rules, and the eight subject/two mock configuration status.

A successful audit command means the report was generated; it is not an automatic production or factual-answer approval. If permissions prevent inspecting another database, the inventory cannot establish whether that inaccessible database contains content.

## How to correct the content after the audit

| Finding | Correct action |
| --- | --- |
| Correct content is already in `questions` | Reconcile it with the CSV and review status. Do not import a second copy. Check whether tests reference the approved questions and are published. |
| Content exists only in `practice_questions` | Check its actual field schema, map it to the application's CSV template, and import only the genuinely missing valid records through the teacher workflow. Preserve the staging source. |
| Matching text has a different answer/options/explanation | Get teacher review. Use the application's edit/version workflow for approved corrections so historical attempts retain their original question versions. |
| Matching text exists only in an old/archived question version | Inspect the existing question/version history and use the application's version workflow. Do not delete historical records to bypass duplicate detection. |
| Content is in a different database from the app configuration | Decide which development database is authoritative, then align configuration or perform a deliberate reviewed import. Do not point production at an unreviewed development database. |
| Source records have unsupported/missing fields | Resolve missing options, answer keys, explanations, source references and subject mapping with the content owner before import. Do not guess answer-index conventions. |

Before a real migration, take a recoverable snapshot/export of the affected content and retain source IDs for reconciliation. Application imports accept at most 200 questions per batch and create the required IDs/version metadata. Mark questions reviewed only after actual teacher approval. Configure eight full subject tests and two approved mixed mocks, each with 100 distinct reviewed questions, then test the final bank through student submission/review and teacher reports.

**No collection rename, bulk copy, deletion, answer conversion or live content migration was performed in this investigation.** The precise migration can be implemented once the inventory and content report establish the actual records and schema.
