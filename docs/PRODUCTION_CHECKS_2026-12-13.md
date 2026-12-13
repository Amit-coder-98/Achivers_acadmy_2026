# Responsive production preparation: verification

The production code and clean Atlas database are prepared. Public deployment is not complete until the Render build, database connection and HTTPS sign-in are verified.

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

## Remaining hosting and launch steps

Connect the prepared GitHub repository to Render, supply private environment values, complete the Docker build and verify the actual public HTTPS address. Atlas may need the Render service's outbound IP ranges added to Network Access. The current computer has Python 3.10 and no Docker installation; Python 3.13 runs in the deployment image/CI, so the remote build/checks remain necessary.

The selected question papers are still drafts and questions remain unreviewed. Teachers need to resolve [the outstanding source issues](QUESTION_BANK_REVIEW_2026-12-13.md), review questions and publish full validated papers before students can attempt them in production.

Free Render hosting sleeps after inactivity and can restart; continuous exam availability is not guaranteed. See [deployment steps and limits](DEPLOY_RENDER.md). Backup/restore drills, expected-volume load testing and pilot acceptance remain launch work.
