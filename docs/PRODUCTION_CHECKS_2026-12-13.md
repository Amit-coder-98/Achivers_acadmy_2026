# Responsive production deployment: verification

**Later 16 December update:** All ten supplied papers were published at the owner's request, with 1,000 test question slots using 993 unique current questions. The accidental archive was restored and source order reconciled while preserving the existing attempt. Student visibility and ten in-memory exam starts passed. The updated frontend suite passed 59 tests and its production build. See [the publication report and remaining content corrections](CONTENT_PUBLICATION_2026-12-16.md). Earlier draft-state inventories below are historical.

The application is live at **https://achivers-academy.onrender.com** on Render's Free Docker service, backed by the separate production Atlas database. The remote Docker build, database readiness, HTTPS authentication and compiled browser assets were verified on 13 December 2026. Content approval and pilot acceptance remain separate launch steps.

**16 December handover recheck:** Public login, process health and MongoDB readiness returned HTTP 200. A read-only production inventory found 3 real admins (all still require a first password change), no students/demo users/attempts, 993 questions, no reviewed questions and ten draft papers with none published. No passwords or content were changed. See [the handover checklist](../TEAM_HANDOFF.md).

## Changes

- Removed demo login buttons, embedded sample login passwords and development-policy labels from the public experience.
- Added larger touch controls, phone-sized dialogs and forms, mobile student cards, tablet/laptop layout corrections, long-text wrapping and compact Performance cards. Fixed the smallest-phone progress/percentage overflow.
- Added administrator-selected initial student passwords and a one-click message containing the live login URL, username and password. Clipboard failures leave a selectable message. Password resets use the same sharing dialog.
- Added a separate `achivers_academy` database with three requested real administrators, 993 selected questions and ten draft papers. No demo people, sample questions, fees or attempts were copied. Existing development/QA databases remain separate.
- Added Render Free/Docker configuration, a non-root Python 3.13 runtime, runtime-only dependency installation, production origin handling, secure cookies, browser security headers and disabled production API docs.

## Passed checks

- **55 backend tests**, including enrollment/password hashing, mandatory first-password change, idempotency, payment transactions, exam scoring, permissions, source imports, production separation and preservation of later real users on preparation retries.
- **58 frontend tests**, including selected passwords, one-time credentials, copying a complete message and clipboard fallback. Login shortcuts remain absent even when development preview metadata is returned.
- **Three Node startup regressions** and the production frontend build.
- Browser checks at **320, 390, 768, 1024, 1440 and 1920 pixels**, covering 21 public/student/exam/admin routes, a 100-question palette, enrollment and copied credential messages. Device runs use intercepted fixture APIs and do not write to Atlas. These are Edge viewport/touch emulations, not physical Safari/iOS certification.
- All three actual production administrator email/password combinations authenticated successfully with password-change requirements intact. Test sessions were logged out. No administrator password was changed by the verification.
- Both former teacher and student demo credentials were rejected by the production API. The database was initially verified with zero students, payments, subscriptions, attempts and sessions. Login verification subsequently added revoked test sessions and rate-limit records only.
- Git staging excludes private environments, generated passwords, local databases, raw DOCX/PDF/ZIP sources, question-bank exports and dependencies. Production credentials and database URI were checked against staged source before publication.
- [Linux GitHub Actions](https://github.com/Amit-coder-98/Achivers_acadmy_2026/actions/runs/49119750723) passed for application commit `985f7e6`, including clean frontend dependency installation/build/tests and Python 3.13 backend tests. Conditional dependency markers and missing WASM lockfile entries were corrected before deployment.
- Render's actual Docker build passed and the service reported **Live**. Public `/api/v1/health` confirms production flags, and `/api/v1/ready` confirms MongoDB availability.
- All three real admins authenticated over the public HTTPS endpoint with Secure, HttpOnly, SameSite=Lax cookies. `/auth/me`, logout and forced-password-change restrictions passed. Demo accounts, unauthenticated admin requests and production API documentation were blocked.
- Public browser checks at **320, 768 and 1440 pixels** loaded six compiled assets, found no horizontal overflow, JavaScript errors or CSP violations, and confirmed the login has no demo shortcuts. An actual admin sign-in reached the first-password screen. No administrator passwords were changed and no production student/payment records were created during verification.
- **25 public SPA deep links** returned HTML. Compiled JavaScript/CSS execution was checked in the browser; the development module checker alone does not validate a production bundle graph.

## Remaining launch steps

Each administrator should use their private temporary credentials and choose a permanent password at first sign-in. The private `backend/data/production/ADMIN_LOGINS.txt` includes the live login URL. After content approval, enroll the first real pilot student, copy their sign-in message, and confirm the student's password change, approved test, results and reporting with the academy team. Those account/content changes are deliberately left to their real owners.

The selected question papers are still drafts and questions remain unreviewed. Teachers need to resolve [the outstanding source issues](QUESTION_BANK_REVIEW_2026-12-13.md), review questions and publish full validated papers before students can attempt them in production.

Free Render hosting sleeps after inactivity and can restart; continuous exam availability is not guaranteed. See [deployment steps and limits](DEPLOY_RENDER.md). Backup/restore drills, expected-volume load testing and pilot acceptance remain launch work.
