# Revised DOCX bank imported: 13 December 2026

The updated ZIP was checked and imported into **MITvpu / achivers_academy_dev / questions**. All **1,000 placements across ten 100-question papers** were verified against the prepared source. The selected bank uses **993 distinct question records**, including seven identical records shared by the mocks.

Five source questions changed: Geography Q31, Economy Q65, History Q52 and Q96, and Science II Q30. They were saved through the normal question-version API. Previous records keep their original content and existing attempts retain their question references. The other **988 distinct content records were reused**.

Geography, Economy, History and Science II now have full **v3 DRAFT** papers. The six unchanged full papers retain their **v2 DRAFT** definitions. No source questions were marked reviewed and no full papers were published.

Atlas now contains **1,030 question records**: the selected bank, 32 retained development samples and five historical replaced records. The 20 previous test definitions were retained and four new drafts added. `practice_questions` remains empty.

## Content review findings

The five previously reported identical-text pairs were replaced. However, repeated concepts and incomplete questions remain:

- **19 paraphrased/repeated-problem pairs** were flagged for author review, including the new Science II Q30 and existing Q59.
- Nine additional related or inverse pairs need a teacher's judgment about coverage.
- No identical within-paper question text remains in the prepared bank after previous logged repairs. The raw Maths DOCX still has identical incomplete placeholders at Q9, Q19, Q30 and Q39.
- Missing series, incomplete Maths prompts, equivalent correct options, a two-answer Maths question and smaller source issues remain.
- The previous **52 logged draft field edits affecting 21 questions** were retained. No additional guessed content was added for this revision.

Send the author [the complete correction list](QUESTION_BANK_REVIEW_2026-12-13.md). It uses numbers from the revised DOCX files. Original ZIP/DOCX bytes are unchanged. This review does not certify all answer keys or Current Affairs facts.

## Verification

- Every source position, stored content fingerprint and question order matched across all ten drafts.
- All 1,025 pre-existing question records retained their content; only five replaced records changed `isCurrent` to false. Replacements share the original question key and increment the version.
- All 20 previous test definitions retained IDs, titles, status, questions, duration and version. Normal draft-version counters changed where new drafts were created.
- Thirty isolated SQLite scenarios passed: all-correct **100**, all-wrong **-25**, all-skipped **0**, with save/resume and answer review for every paper. Atlas review/publication flags were unchanged.
- The Atlas student dashboard excluded all ten imported drafts; teacher answer-bank access returned HTTP 403.
- Repeating the revision import plan proposed **zero new questions and zero replacements**.
- All **51 backend tests** and three Node startup regressions passed. New importer checks cover renamed sources, safe question versions, repeat-run reuse and refusal to overwrite teacher changes. Saved-preview startup also passed with an intentionally unreachable Atlas URI supplied only to the check process.
- The refreshed preview passed both tester logins, all ten full papers, all 1,000 revised content mappings, 25 SPA deep links and 44 served JavaScript/import URLs.

## Test the updated bank

The local QA copy was refreshed from Atlas and verified. Run `npm run dev:qa`, then open **http://127.0.0.1:5173**. Sign in again after the preview refresh. Student: `student.preview / Student@12345`; teacher: `teacher.preview / Teacher@12345`.

The launcher reports startup progress, waits for both services before announcing readiness, reports unexpected exits and recognises an already-running healthy preview. Normal startup reopens the saved copy without contacting Atlas. For later source changes, stop the preview and run `npm run dev:qa -- --refresh`.

Source changes create a separate preview copy. The previous database remains on disk with its six attempts; those attempts are not merged into the new copy. Ordinary restarts retain the current copy's results. See [the testing guide](TEST_EXISTING_QUESTIONS.md).

## Audit files

- [Prepared source bank](../que_ans/import-2026-12-13/prepared-bank.json)
- [Saved Atlas IDs and source mappings](../que_ans/import-2026-12-13/import-report.json)
- [Content review and comparison evidence](../que_ans/import-2026-12-13/content-review.json)
- [Existing draft corrections](../que_ans/import-2026-12-13/draft-corrections.json)
- [Content and scoring verification](../que_ans/import-2026-12-13/verification-report.json)

The mapping report identifies the private pre-import backup under `backend/data/content-imports/`. CSVs for all ten papers remain in `que_ans/import-2026-12-13/`. Sources, local databases, credentials and backups are excluded from clean source ZIPs. No deployment was performed.
