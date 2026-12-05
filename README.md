# EngiNet

EngiNet is a lightweight community workspace for engineers. It takes the anonymous-ID idea from the original prototype and gives it a clearer home: a Slack-inspired workspace for public communities, friend requests, and private conversations.

## What it does

- Create an account with a generated or custom community ID; no email address is required.
- Browse communities and preview up to 20 recent public messages without an account.
- Browse and create open communities, then chat in real time.
- Collaborate on a shared project board in each community, with To do, In progress, and Done lanes, optional details/due dates, and live updates.
- Start an engineering build journey inside a community: define a real problem and demoable outcome, recruit teammates, plan milestones, and record design notes, experiments, decisions, and lessons. Journey creators can mark the project complete after every milestone is done.
- Use Career Studio to track developing skills, save project highlights, shape a private professional profile, and print or save a portfolio as PDF.
- Send and respond to friend requests by community ID.
- Start private conversations with accepted friends. Direct-message history is persisted.
- Set a display name and short profile bio.
- Send a private, authenticated feedback report from the workspace; reports include only the selected view and screen size, not message content.
- See the total number of connected members.

## Run locally

```bash
npm install
npm start
```

Open [http://localhost:3000](http://localhost:3000). If that port is in use, the server tries the next available port.

Run the syntax checks with `npm run check` and the focused automated tests with `npm test`.

Without `DATABASE_URL`, local development uses JSON files under `data/`. The JSON store is for development only; production startup refuses to run without PostgreSQL.

## Project layout

```text
enginet/
├── data/                   # Local JSON persistence
├── public/                 # Browser UI, styles, and client scripts
├── src/
│   ├── config/             # Storage adapter selection
│   ├── realtime/           # Socket.IO event handlers
│   ├── routes/             # HTTP routes and request/response mapping
│   ├── services/            # Auth, community, social, messaging, task, journey, and career actions
│   ├── scripts/             # Data migration and backup commands
│   ├── storage/             # JSON development and PostgreSQL adapters
│   ├── app.js               # Express app and middleware setup
│   └── server.js            # HTTP/Socket.IO composition and startup
├── test/                   # Automated tests
├── package.json
└── Procfile
```

### Service responsibilities

- `services/auth.js` — generate IDs, validate custom IDs/passwords, register accounts, and verify sign-ins.
- `services/identifiers.js` — normalize IDs and enforce the shared ID format.
- `services/communities.js` — list and create communities.
- `services/social.js` — profiles, friend requests, and friendship checks.
- `services/messages.js` — community and private message history.
- `services/tasks.js` — community task creation and status transitions.
- `services/journeys.js` — build-journey validation, team membership, milestones, build logs, and completion rules.
- `services/growth.js` — private career-profile validation and persistence actions.
- `services/feedback.js` — validates authenticated feedback reports before storing them.
- `services/admin.js` — owner-only feedback review and account-count actions.
- `services/sessions.js` — hashed session-token storage with a 30-day expiry (PostgreSQL in production; in-memory for local JSON development).
- `routes/` — validate the current session, invoke services, and return HTTP responses.
- `realtime/` — authenticate sockets, authorize chat actions, and broadcast messages and presence.

## PostgreSQL deployment

1. Provision a hosted PostgreSQL database and set `DATABASE_URL` in the deployment platform's secret/environment settings. Keep `NODE_ENV=production`; the server fails closed if `DATABASE_URL` or `TRUST_PROXY_HOPS` is missing. Set `TRUST_PROXY_HOPS` to the exact trusted reverse-proxy hop count documented by your hosting provider; do not use Express's broad `true` setting.
2. Set `DATABASE_URL` in your local shell for migration. For PowerShell:

   ```powershell
   $env:DATABASE_URL = 'postgresql://USER:PASSWORD@HOST:5432/DATABASE?sslmode=require'
   npm run db:migrate-json
   ```

   For a POSIX shell, use `export DATABASE_URL='postgresql://USER:PASSWORD@HOST:5432/DATABASE?sslmode=require'` before running the migration. `.env.example` is a reference template; Node does not automatically load `.env` files.

   The command validates the local JSON files, creates a timestamped untouched copy under `backups/`, then imports users, communities, friend links/requests, community messages, direct conversations, project tasks, private career profiles, and build journeys in one transaction. Source JSON files are not deleted. It refuses to merge into a database that already contains user data and marks successful imports so repeating the command is safe. If the original JSON import was already completed, it imports career profiles and journeys once under separate migration markers without overwriting existing PostgreSQL profiles.
3. Configure the application service to run `npm start` and provide the same database URL. Set the provider's `PORT` as usual. Schema setup happens before the server starts. `/health` checks the database connection.

Sign-up is limited to 10 attempts per client IP per hour. Sign-in is limited to 10 unsuccessful attempts per client IP per 15 minutes; successful sign-ins do not count toward the limit. The limiter uses in-memory state, so run one application instance initially. Horizontal scaling requires a shared rate-limit store and a Socket.IO adapter for cross-instance delivery and presence.

The migration command requires the local `data/users.json`, `communities.json`, `messages.json`, and `conversations.json` files; `data/tasks.json`, `data/career-profiles.json`, and `data/build-journeys.json` are optional for projects upgrading from an earlier version. Direct-conversation keys must be the legacy `userId:userId` format; the migration stops rather than guessing if they cannot be mapped.

Career Studio data is private to the signed-in account and is never included in public profile responses. Portfolio links are restricted to HTTP(S), and the print action uses the browser's print dialog so users can save a local PDF copy.

Feedback reports are stored locally in `data/feedback.json` or in PostgreSQL's private `feedback_reports` table. The admin dashboard displays reports and the total number of registered IDs; this count is accounts, not verified unique people. Admin access uses the normal EngiNet login, with the account ID allowlisted through the `ADMIN_USER_IDS` environment variable. Set it in the local shell before `npm start` and in Render's private environment settings; separate admin credentials are not used. Keep the ID out of source code. The admin API verifies access server-side and returns no-store responses; other accounts receive a forbidden response.

To run locally as the configured admin in PowerShell:

```powershell
$env:ADMIN_USER_IDS = 'your-enginet-id'
npm start
```

For production, add `ADMIN_USER_IDS` to the Render service's environment settings and redeploy. Multiple admin IDs can be separated by commas. To review reports directly in PostgreSQL, use a private database session:

```sql
SELECT id, user_id, type, summary, details, current_view, viewport, created_at
FROM feedback_reports
ORDER BY created_at DESC
LIMIT 100;
```

Feedback submission is limited to five reports per client IP per hour using in-memory rate-limit state.

## Backups and recovery

- Enable the database provider's automated backups and point-in-time recovery; set retention in the provider dashboard. This remains the primary production recovery option.
- For an additional manual dump, configure `DATABASE_URL` and run `npm run db:backup`. It calls PostgreSQL's `pg_dump` (which must be installed and available on `PATH`) and writes a timestamped custom-format dump under `backups/`. Keep these backups in protected off-host storage; this local folder is not a backup service.
- Restore a custom-format dump into a new or intentionally selected database with `pg_restore --no-owner --no-acl --dbname="$env:DATABASE_URL" .\backups\postgres-2025-01-31T12-30-45-123Z.dump` in PowerShell, or `pg_restore --no-owner --no-acl --dbname="$DATABASE_URL" backups/postgres-2025-01-31T12-30-45-123Z.dump` in a POSIX shell, replacing the example filename with your dump. Verify the target carefully before restoring because restore may modify existing database objects.
- The database and dump contain password hashes, private messages, and private feedback reports. Restrict access, use TLS for hosted connections, and never commit `.env`, `data/*.json`, or backup files.

Hosted PostgreSQL is now the production storage path; JSON remains for local development. No hosted database has been configured or verified by this repository change. A successful response from `/health` reports the active storage mode.

The public landing page at `/` offers read-only community previews. Account creation and sign-in are at `/auth.html`; posting, friend requests, and direct messages remain account-only. Accounts do not require email, so users must save their ID and password: there is no password-reset flow.

On signup, users can keep the suggested community ID or type their own. IDs are 3–24 letters/numbers with single hyphens between groups; matching is case-insensitive, and the database enforces uniqueness so an existing ID cannot be claimed again. Passwords must be at least 6 characters and include a letter, number, and special character; inputs are limited to 72 UTF-8 bytes to match bcrypt's effective input limit.

## Optional Microsoft Clarity analytics

Clarity is optional and is disabled unless `CLARITY_PROJECT_ID` is configured. When enabled, it loads automatically on the public landing page in no-cookie mode. The app sends Clarity a denied analytics-storage signal, so Clarity does not set analytics cookies and uses limited, per-page tracking rather than persistent cross-session identity. Community preview content is masked, and no Clarity script is included on sign-in or workspace pages. This mode is not equivalent to full cookie-based analytics.

To enable it:

1. In Microsoft Clarity, open your project and copy its Project ID from **Settings → Setup**. In the project's cookie settings, turn off setting cookies by default so the denied consent signal prevents analytics cookies.
2. In Render, open the EngiNet web service's **Environment** settings and add `CLARITY_PROJECT_ID` with that ID. Do not put the value in GitHub. Redeploy or wait for the service to restart.
3. Visit the public landing page and check Clarity after it has had time to process visits. If full cross-session analytics is needed, use a consent flow and follow the requirements for your visitors' regions.

This site integration is intended for an adult (18+) audience. Microsoft advises against using Clarity on sites targeting people under 18. Review Microsoft's [consent mode](https://learn.microsoft.com/en-us/clarity/setup-and-installation/consent-mode) and [masking guidance](https://learn.microsoft.com/en-us/clarity/setup-and-installation/clarity-masking); the app masks its community preview content, but keep private or sensitive information off the public landing page.
