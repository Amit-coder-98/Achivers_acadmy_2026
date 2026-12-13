# DOCX question-bank import - 12 December 2026

**Imported and verified 1,000 source question placements in MITvpu / achivers_academy_dev / questions.** Seven identical questions shared between the mock papers reuse stored records, giving **993 distinct imported questions**. Nothing was imported into `practice_questions`.

All ten full tests are **DRAFT**, with 100 distinct question IDs each. Imported questions remain **unreviewed** and have not been published to students. The previous 32 sample questions and ten sample test definitions were preserved; the development database currently contains 1,025 question records.

## Imported sets

| Set | Source questions | Status |
| --- | ---: | --- |
| Current Affairs | 100 | DRAFT |
| Indian Polity | 100 | DRAFT |
| Indian History | 100 | DRAFT |
| Geography | 100 | DRAFT |
| Indian Economy | 100 | DRAFT |
| General Science I | 100 | DRAFT |
| General Science II | 100 | DRAFT |
| Reasoning and Mathematics | 100 | DRAFT |
| Mock Test I | 100 | DRAFT |
| Mock Test II | 100 | DRAFT |

Each mock preserves the source distribution: Current Affairs 10, History 10, Geography 15, General Science I 6, General Science II 9, Polity 15, Economy 15, and Mathematics/Reasoning 20.

## Source corrections requiring teacher approval

The original ZIP and all ten extracted DOCX files are unchanged. The import contains **52 logged draft field edits affecting 21 questions**. Correct answer letters were preserved. The correction log contains original values, proposed draft values and the reason for each change.

| Source set | Question numbers | Draft work |
| --- | --- | --- |
| Mathematics/Reasoning | 9, 19, 30, 39 | The source says "Find the missing number" but omits the series. Proposed series consistent with the rationale/key were added. These are draft reconstructions, not recovered source text. |
| Mathematics/Reasoning | 41 | The source repeats the correct answer in option C. The duplicate non-key slot was replaced with "None of the above"; answer A was retained. |
| Mock Test II | 89 | The source repeats the correct answer in option D. The duplicate non-key slot was replaced with "None of the above"; answer A was retained. |
| History | 50 | The source provides the key but omits a rationale. A short, independently checked draft rationale was added. |
| Indian Economy | 7, 32, 47, 49, 71, 72, 77, 81, 82, 83, 89, 92, 93, 99 | Detached acronym annotations and duplicated/truncated option suffixes were removed, retaining the complete English text and existing answer key. |

The History Q50 rationale was checked against the [Government of India Independence Day reference](https://www.rashtraparv.mod.gov.in/events/independence-day-2026). Other source rationales were retained. The import does not certify the factual accuracy of the entire bank; current-affairs dates/facts and proposed repairs require subject-teacher review.

Repeated stems also occur within individual practice papers: Geography Q2/Q31, Economy Q29/Q65, History Q24/Q52 and Q49/Q96, and General Science II Q28/Q30. Their option orders/content differ, so separate source variants were preserved. Review whether these repeated concepts should be replaced before publication.

## Verification

- Direct Atlas reads confirmed all 1,000 source mappings, content fingerprints and question order across the ten drafts.
- Every saved source question has four distinct options, one answer index from 0 to 3, a nonempty rationale and source-file/question/hash provenance.
- Thirty scoring scenarios passed using isolated SQLite copies of the ten imported papers: each paper scored 100 for all correct, -25 for all wrong and 0 for all skipped. Save/resume and completed-answer review passed for all ten papers.
- Publication/review flags used for those grading scenarios existed only in the isolated copies. No live source questions were marked reviewed or full tests published.
- The 32 existing sample questions and original sample test definitions were preserved. Temporary Atlas integration test collections were cleaned.
- A second read-only import plan proposed zero new records, confirming repeat-run reuse of the imported content.
- Real student access checks returned HTTP 403 for admin question/answer endpoints and excluded all ten full drafts from available student tests.
- All 34 local backend tests passed. The earlier 28-test Atlas run passed before the DOCX import, using isolated collections for its database tests. Six new DOCX/parser/operator tests passed locally.
- All 57 frontend tests passed using response snapshots captured after the 1,025-record bank was imported. The production build passed.
- Post-import checks passed 25 SPA deep links, 44 JavaScript/import URLs, authentication, refresh, results and answer-review reads.
- The browser visual check was stopped with Escape. Desktop/mobile visual approval, capacity tests, tested backup restoration, supported-runtime validation and pilot approval remain release work.

## Review in the application

Open http://127.0.0.1:5173 and sign in as a development teacher. Use **Question bank** for the content and **Test management** for the full v2 drafts. Refresh an already-open admin page to load the new records.

Approve the source content and repairs before publication. Reviewing/editing a question creates a new question version. After those reviews, create a new version of each imported full draft so its references resolve to the current reviewed questions, verify the 100-question selection, then publish. Clone the imported full draft rather than the original small sample test.

## Local audit files

- [Original source ZIP](../que_ans/drive-download-20261212T152932Z-1-001.zip)
- [Prepared bank and source inventory](../que_ans/import-2026-12-12/prepared-bank.json)
- [Draft correction log](../que_ans/import-2026-12-12/draft-corrections.json)
- [Saved question/test mapping](../que_ans/import-2026-12-12/import-report.json)
- [Content and grading verification](../que_ans/import-2026-12-12/verification-report.json)
- One CSV per source set is available under `que_ans/import-2026-12-12/`.
- A pre-import question/test backup and incremental progress log are retained privately under `backend/data/content-imports/`. The mapping report records the exact backup path.

Raw question sources, generated CSVs, database backups, private configuration and captured response fixtures are excluded by the source ZIP packager.

No public deployment was performed.
