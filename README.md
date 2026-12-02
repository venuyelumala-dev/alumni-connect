# Alumni Connect

[Open the live site](https://alumni-connect-campus-9b9518.vercel.app/)

Alumni Connect is a college-scale alumni knowledge and mentorship platform. It gives students a verified campus network, makes alumni career knowledge searchable, and preserves account history as students graduate.

| Role | Workflows |
| --- | --- |
| Student | Profile and skills, verified alumni search, mentor recommendations, mentorship requests, booking, messages, progress, bookmarks, and graduation requests |
| Alumni | Professional profile and milestones, availability, request decisions, session history, learning tasks and feedback, bulletin publishing, and resource contributions |
| Administrator | Verification, graduation transitions, account suspension, reported content moderation, analytics, and audit history |

The stack is React, React Router, Vite, Node.js, Express, PostgreSQL, JWT, and bcrypt via bcryptjs. See [architecture](docs/architecture.md), the [API reference](docs/api.md), and [verification results](docs/verification.md).

## Run locally

Use Node.js 22.12+ (Node.js 24 was used for verification), npm, and PostgreSQL 16 or newer. Create an empty database, then run the following in the project root.

```bash
npm ci
touch .env
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

In the project-root `.env`, set `DATABASE_URL` to your PostgreSQL connection string, paste the generated secret as `JWT_SECRET`, and choose a `DEMO_PASSWORD` of at least 10 characters. Then run:

```bash
npm run migrate
npm run seed
npm start
```

In another terminal, run `npm run dev` and open [the app](http://localhost:5173). Check [API health](http://localhost:3001/api/health). The Vite dev server proxies requests to Express.

### Demo accounts

All demo accounts use the local `DEMO_PASSWORD` you chose before running the seed command.

| Account | Demonstration |
| --- | --- |
| `student@alumniconnect.example` | Profile, matching, and a new mentorship request |
| `alumni@alumniconnect.example` | Verified backend mentor with bookable slots |
| `isha@alumniconnect.example` | Existing mentorship and assigned learning task |
| `daniel@alumniconnect.example` | Verified frontend mentor |
| `maya@alumniconnect.example` | Verified cloud mentor |
| `pending@alumniconnect.example` | Alumni verification queue |
| `admin@alumniconnect.example` | Verification, moderation, and analytics |

Seed into a fresh demo database when rehearsing. Seeded appointments are relative to the first seed date. Existing users keep their original passwords when the seed runs again.

1. Open a student account and update skills. Check Mentor matches and send Priya Sharma a request.
2. Use a second browser session for Priya. Accept the request and add an availability slot if needed.
3. Return to the student session, book an available time, exchange messages, and mark a mentor-assigned task complete.
4. Publish and find a bulletin and a resource. Save one to Bookmarks.
5. Use an eligible student account to request graduation. Approve the request in the admin dashboard, then reopen the student's profile. Check the role, profile history, and earlier mentorships.

## Tests and measurements

```bash
TEST_DATABASE_URL='postgresql://…/alumni_test' npm test
TEST_DATABASE_URL='postgresql://…/alumni_test' npm run benchmark
npm run build
```

Use a disposable test database and a role with permission to create schemas. The API suite and benchmark create isolated schemas and clean them up. Running `npm test` without the test database runs matching unit tests only.

For browser smoke tests, run the app with freshly seeded local data. Set `DEMO_PASSWORD`, set `CHROMIUM_PATH` to an installed Chromium binary if it differs from `/usr/bin/chromium`, then run `npm run test:browser`. The browser suite creates a student, books a demo slot, and verifies a pending demo alumnus. Use a disposable demo database.

## Deployment

The project includes `vercel.json` for Vite and `render.yaml` for Express. Provision PostgreSQL first, publish the API, then deploy the frontend.

1. Push the source to a repository you control. Create a Neon PostgreSQL database. Copy the TLS-enabled connection string for the API. A direct connection is suitable for the migration and bounded API pool.
2. Import the repository as a Render Blueprint using `render.yaml`. In the project-root `.env`, set `DATABASE_URL` and `FRONTEND_ORIGIN` to the expected Vercel origin. Render supplies `PORT` and generates `JWT_SECRET`. Startup applies pending migrations before listening. Verify `/api/health` returns `{"status":"ok"}`.
3. Import the same repository into Vercel with the project root at the repository root. Set `VITE_API_URL` to the Render URL ending in `/api`, then deploy. If Vercel assigns a different production origin, update Render's `FRONTEND_ORIGIN`. The setting accepts comma-separated exact origins.
4. From a trusted shell with the hosted database connection, set `ADMIN_EMAIL` and `ADMIN_PASSWORD` and run `npm run admin:create`. Protect database credentials and remove the bootstrap password from your shell afterward. Production registration supports student and alumni roles.
5. Verify sign-in, a direct route such as `/dashboard`, and a request from the Vercel origin. For a college demo with fictional data, use a separate database and deployment.

Provider references: [Vite on Vercel](https://vercel.com/docs/frameworks/frontend/vite) · [Render Blueprints](https://render.com/docs/infrastructure-as-code) · [Neon connection strings](https://neon.com/docs/connect/connect-from-any-app).

## Scope and limitations

- Resources use validated HTTP(S) links, including links to PDFs. File upload and file storage are outside the delivered scope.
- Messages use manual refresh. Sessions record times and state changes. Video calls, reminders, external news ingestion, and email delivery are outside the delivered scope.
- Alumni verification and graduation are manual administrator decisions. The graduation year is self-reported and the administrator checks eligibility before approval.
- Session completion and cancellation are handled by the mentor. A completed or cancelled mentorship stays in history. Another request can start a new mentorship.
- Account deletion can remove submitted content or keep visible contributions without an author record. Content text can still include information entered by the author. Backup retention must be managed by the operator.
- JWTs expire after two hours. Role, verification, and account status are read from PostgreSQL on each authenticated request.
- The previous site included a searchable directory, separate role entry points, mentor profiles, news, and networking. The current platform implements these core workflows with PostgreSQL persistence and uses fictional demo profiles.

## Application screenshot

The screenshot below was captured from the local browser run with fictional demo data.

![Alumni dashboard](docs/alumni-dashboard.png)

### Live hosting

The public Vercel origin forwards /api requests to the Express service on Render. Render follows the main branch of venuyelumala-dev/alumni-connect and connects to Neon. The alternative Vercel function entrypoint remains available for installations that configure a local-function rewrite and the required server secrets. The landing page's interactive demo and the private recommendation API import the same matcher from shared/matching.js.
