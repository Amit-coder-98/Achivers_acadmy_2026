# Full supplied bank publication — 16 December 2026

Following the owner's explicit request, the live production bank now has **eight subject practice papers and two mock papers, each containing 100 questions**. Students can access **1,000 published test question slots**. These use **993 unique current questions** because seven records are shared across the mock papers; no extra questions were fabricated to increase the unique count.

- Restored the accidentally archived Polity question used by Polity and Mock Test 01. No current questions remain archived.
- Reconciled all ten papers against the prepared 13 December DOCX source mappings, including question order and content fingerprints. The changed Polity draft selection was restored.
- Restored the original Current Affairs source selection in a new published version. The previous published definition and the existing attempt keep their original question references.
- Recorded the owner's publication approval in the audit trail and saved reviewed question versions without changing question text, options, keys or explanations. Source documents, historical versions, existing accounts and payments were retained.
- Verified ten student-visible papers, 1,000 slots and 993 unique current questions. All ten exam starts were exercised with live content and student access checks using writes held only in memory; verification created no production attempts or enrollments. Answer keys were absent from the exam responses.

The question-bank screen distinguishes unique questions from published test questions and excludes superseded test versions from the published total. The frontend suite passed **59 tests**, including a regression for shared questions and historical/draft test counts, and the production build passed.

Publication records the owner's release instruction; it does not resolve or certify [the previously reported source issues](QUESTION_BANK_REVIEW_2026-12-13.md). Incomplete/ambiguous Maths items and the other logged corrections still need teacher attention. Apply future corrections through question and test versions so existing attempts retain their content. Backups and detailed operation/verification reports are private local files under ignored `backend/data/production/`.
