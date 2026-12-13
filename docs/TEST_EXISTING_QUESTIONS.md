# Test the existing question bank

The application has a separate local testing preview with the current eight subject papers and two mocks, each containing 100 questions. It copies question/test content from the configured development Atlas database. Real student accounts, payments, sessions and attempts are not copied.

## Start the preview

From the project root, after the usual dependency setup:

```powershell
npm run dev:qa
```

Wait for **Testing preview is ready**, then open **http://127.0.0.1:5173**. Keep the terminal open. You do not need to activate Python manually. If it reports **Testing preview is already running**, open the website; no second server was started. A port conflict or unexpected exit now produces an explicit error.

The page displays a **Testing preview** notice. Use the demo-fill buttons or these dedicated tester accounts:

| Role | Username | Password |
| --- | --- | --- |
| Student | `student.preview` | `Student@12345` |
| Teacher | `teacher.preview` | `Teacher@12345` |

These are public development credentials for the local preview only. Tester account IDs differ from the normal demo accounts so browser recovery drafts and tester history stay separate.

The source provides 1,000 placements using 993 distinct records. The 13 December revision is imported; see [the import report](CONTENT_IMPORT_2026-12-13.md) and [remaining author corrections](QUESTION_BANK_REVIEW_2026-12-13.md). The preview retains repeated concepts, draft repairs and source labels for assessment. It does not establish factual approval.

## Manual test flow

1. Sign in as the student. Open **Subjects** and choose a practice paper, or open **Mock tests**. Confirm that the paper contains 100 questions and the expected time limit.
2. Start the paper. Select answers, clear an answer, mark a question for review and move between questions, including question 100.
3. Reload the page and resume. Confirm that answers, review flags, question position and the original deadline are restored.
4. Use **Save and exit**, then resume again. Check that the last changes were saved.
5. Submit and open the result and answer review. Check +1 for correct, -0.25 for incorrect and zero for skipped answers, together with the source rationales.
6. Open **History** and **Performance**. Confirm that the new attempt appears and that refresh, filters and result links work.
7. Sign out and sign in as the teacher. Check **Question bank**, **Test management**, student reports, and enrollment/renewal/password-reset flows with disposable tester records.

## Persistence and returning to Atlas

Restarting `npm run dev:qa` opens the saved local preview without contacting Atlas and retains that copy's attempts, users, edits and results. First preparation requires Atlas. To check for updated Atlas papers, stop the preview with Ctrl+C and run:

```powershell
npm run dev:qa -- --refresh
```

If content is unchanged, refresh reuses the copy. If changed, it creates a new copy; the old database/results remain on disk and are not merged into the new copy. To force a new copy from Atlas while retaining the old file:

```powershell
npm run dev:qa -- --fresh
```

Both `--refresh` and `--fresh` contact Atlas and require the running preview to be stopped first. Progress is printed during source loading and server startup. A failed refresh leaves the saved copy available for ordinary offline startup.

Stop the services with **Ctrl+C**. To return to the ordinary Atlas-backed application:

```powershell
npm run dev
```

Sign in again when changing between environments. The QA command leaves the private `.env` configuration unchanged. Preview results live under ignored `backend/data/qa-preview/`; the command performs no Atlas writes. The API rejects preview mode with MongoDB or production settings and requires a prepared preview marker before startup.

Preview papers use the existing development **DEMO** workflow. The real Atlas papers remain **DRAFT**, and their question-review flags remain unchanged. Any teacher edits or test publication performed in the preview affect only that local copy.

## Automated verification

The current checks cover the 40-test backend suite, the 58-test frontend suite, production compilation, served routes/resources, tester login and a real enrollment-to-result HTTP workflow against the preview. All ten source papers also passed 30 scoring scenarios on isolated copies: scores of 100, -25 and 0 for all-correct, all-wrong and all-skipped responses, plus saving, resuming and answer review.

These checks verify application behavior against the stored keys. Content corrections, factual approval and visual desktop/mobile acceptance remain separate tasks. See [the import and correction report](CONTENT_IMPORT_2026-12-12.md).
