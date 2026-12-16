# Free deployment on Render

The deployment runs the React website and FastAPI API together at one HTTPS address, with MongoDB Atlas as persistent storage. This keeps session cookies on the same origin and avoids cross-site sign-in problems.

## Live on 13 December 2026

- Website: **https://achivers-academy.onrender.com**. Sign in at **https://achivers-academy.onrender.com/login**.
- Source: [Amit-coder-98/Achivers_acadmy_2026](https://github.com/Amit-coder-98/Achivers_acadmy_2026). Render runs the repository's Free Docker Blueprint in Singapore. The Docker build and MongoDB readiness check passed.
- [GitHub Actions](https://github.com/Amit-coder-98/Achivers_acadmy_2026/actions/runs/49119750723) passed on Linux with Node 24 and Python 3.13 for application commit `985f7e6`.
- Public HTTPS checks passed for all three administrator logins, mandatory password changes, secure session cookies, logout, blocked demo accounts and private API restrictions. A real browser loaded the compiled assets at 320, 768 and 1440 pixels without horizontal overflow, JavaScript errors or CSP violations, and reached the first-password screen after signing in. No real passwords were changed and no students were created by these checks.

- A separate Atlas database, `achivers_academy`, contains the three requested real administrators, 993 selected source questions and ten full draft papers.
- No demo users, sample questions, payments, subscriptions or attempts were copied. Admin passwords were generated separately and verified without changing them. First sign-in requires each admin to choose a new password.
- Infrastructure secrets and administrator passwords are kept under ignored `backend/data/production/`. They are excluded from Git, the Docker context and shareable source ZIPs.
- The production login has no demo buttons or prefilled credentials. Student enrollment accepts an initial password chosen by the administrator and offers **Copy sign-in details**, including the live website's login URL.
- The production image uses Node 24 for the frontend build and Python 3.13 for the server, runs as an unprivileged user, disables API documentation and demo seeding, and uses secure HttpOnly cookies and restrictive browser security headers.

## Recreate the deployment

1. Push only the prepared application source to the team's GitHub repository and connect it to Render. Keep private environments, credentials, question exports, original DOCX files and dependencies excluded.
2. In Render, choose **New > Blueprint**, select the repository and use its `render.yaml`. It defines one **Free** Docker web service in Singapore with `/api/v1/ready` as its health check.
3. Enter `MONGODB_URI` and `JWT_SECRET` from the private `backend/data/production/.env.production` file. The Blueprint already sets `MONGODB_DB=achivers_academy`, `APP_ENV=production`, `SEED_DEMO=false` and `QA_PREVIEW=false`.
4. Use the supplied signing secret, which exceeds 48 characters. Render's automatic generated value is a 256-bit base64 value of about 44 characters and does not meet this application's length guard.
5. Add the service's documented outbound IP ranges to Atlas **Network Access**, if the deployment cannot connect. Use the ranges displayed by Render for this service. The database user must have read/write access to `achivers_academy`.
6. Deploy and wait for the build and readiness check to pass. The public URL is the actual `onrender.com` address assigned by Render. `RENDER_EXTERNAL_URL` automatically supplies the allowed website origin; no frontend secret or API hostname is needed.
7. Verify HTTPS sign-in, required password change, creating a real student, copying the sharing message, student sign-in, enrollment/payment reporting and an approved test before inviting students.

The actual Render Docker build, database connection and public HTTPS/browser checks passed for this deployment. For future releases, check the deployed commit and readiness status in Render and repeat the relevant public checks. Automatic deployment is connected to the repository's `main` branch. For rollback, use a previously successful deployment in the Render dashboard; content changes require their own review because a code rollback does not reverse Atlas records.

## Administrator credentials

The private `backend/data/production/ADMIN_LOGINS.txt` file contains the three requested names, email usernames and generated temporary passwords. It does not include database credentials or the signing secret. Share each person's credentials privately; do not upload this file to GitHub.

The student account form requires a name, username, an initial password of at least 12 characters, an access expiry and verified payment details. The chosen password is hashed in the database and displayed only in the one-time credential dialog. Repeated enrollment requests do not reveal it again. The student changes it at first sign-in. Password resets use the same sharing dialog.

## Content publication

All ten supplied papers were published on 16 December at the owner's explicit request: 1,000 test question slots using 993 unique current questions. The accidental archive was restored. See [the publication report](CONTENT_PUBLICATION_2026-12-16.md). Teachers should resolve the remaining source corrections, create new full test versions using corrected question versions and publish after the 100-question validation passes. Existing attempts retain the content used when they started.

See [the author correction list](QUESTION_BANK_REVIEW_2026-12-13.md). The outstanding paraphrased pairs and incomplete/ambiguous Maths questions were not silently approved or published during deployment preparation.

## Free-plan limits

Render's Free web service sleeps after 15 minutes without traffic and can take about a minute to wake. The workspace receives 750 free instance hours per month. The free filesystem is temporary, so records are stored in Atlas. A restart can occur during a session; the application saves answers and supports resuming within the original deadline, but free hosting does not provide uninterrupted exam availability.

Use the free service for the initial pilot. Plan for an always-on server when continuous availability becomes necessary. Current limits: [Render Free services](https://render.com/docs/free), [Blueprint configuration](https://render.com/docs/blueprint-spec).

## Verification commands

```powershell
npm test
npm run build
backend\.venv\Scripts\python.exe -m pytest -q backend/tests -c backend/pytest.ini
node --test scripts/dev.test.mjs
npm --prefix frontend run test:devices
```

Device checks use an isolated browser and intercepted test API responses, covering public, student, exam and admin screens at 320, 390, 768, 1024, 1440 and 1920 pixels. They include the full 100-question palette, enrollment, credential messages and horizontal overflow checks. They do not create students or payments in Atlas. The test browser defaults to installed Microsoft Edge; change the Playwright channel when using a different test environment.

The development and old QA databases remain separate. Production preparation refuses to overwrite an occupied unrecognised database and never resets existing user passwords on repeat runs. Future live content changes should use the admin version/review workflow, rather than reinitialising production.
