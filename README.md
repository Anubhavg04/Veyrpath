# Veyrpath

A career workspace for comparing resumes against documented job requirements, reviewing draft outreach and tracking applications, contacts and follow-ups. The public demo runs on fictional examples. Match scores describe documented alignment, not hiring probability.

## Architecture

- Next.js App Router and React with TypeScript, Tailwind and local artwork. Node route handlers use custom password authentication, hashed sessions and [single-use verification codes](docs/authentication.md).
- Prisma 6 and PostgreSQL. Each protected workspace transaction sets its signed-in user scope. A restricted, non-owning runtime role works with forced row-level security. Only the separate migration runner should have owner access.
- Private PDF bytes and extracted text reside in PostgreSQL. A bounded child process parses PDFs. There is no persistent server filesystem dependency.
- Structured extraction and analysis feed deterministic evidence checks, resume ranking and recipient-specific outreach. Per-user reservations, reconciliation and caching protect the AI budget. AI and optional Gmail drafts are off by default. Manual CRM and the demo remain available.
- First-party product milestones are independent of optional production analytics. See [event inventory and dashboards](docs/analytics.md).

## Run locally

Use Node 24.11 or later in the 24.x line, npm 11.6.1, Git and PostgreSQL. The integration suite also needs Windows PowerShell 7 (pwsh), initdb, postgres, pg_ctl, pg_isready and psql on PATH. Use npm.cmd if PowerShell blocks npm.ps1.

1. Clone the repository and run `npm ci`. Copy .env.example to .env only if you have no .env. Keep personal settings untracked. Set the exact loopback origin, including the port.
2. Start with an empty development database and a separate non-owner login named jobpilot_app. Use an owner account for DIRECT_URL and the restricted account for DATABASE_URL. For local PostgreSQL remove the Neon-specific hostname and SSL parameters as appropriate for your loopback server. For Neon use separate dev and production projects and follow [the database checklist](docs/release.md).
3. Run `npm run db:generate`, `npm run db:validate`, `npm run db:deploy` and `npm run db:status` against that new development target. Run `psql -X -v ON_ERROR_STOP=1 -f scripts/runtime-grants.sql` with PGHOST, PGPORT, PGDATABASE and PGUSER targeting the same new database as the migrator. Supply the password via a secure prompt. The SQL is for a fresh installation only. Never run deploy/reset against an unverified database.
4. Run `npm run dev` and open http://127.0.0.1:3000. With JOBPILOT_LOCAL_RESET enabled in development, registration offers a loopback code shortcut. Disable it everywhere else. New passwords require a successful breach check. See [local testing](docs/authentication.md) before using offline defaults. For a production-like local build run `npm run build` and `npm start`. Local code shortcuts do not work in production mode.

The archived SQLite migrations are historical documentation only. The active migration tree is prisma/migrations. No database files, customer documents, credentials or private evaluation artifacts belong in Git.

## Checks

```sh
npm run typecheck
npm run lint
node scripts/quality.mjs
node scripts/test-analytics.mjs
node scripts/test-release.mjs
node scripts/test-delivery.mjs
npm test
npm run build
```

npm test creates an isolated local PostgreSQL cluster and loopback provider doubles. Never point scripts/test-workspace.mjs directly at a real database. scripts/verify-neon.mjs is an administrative development utility that can modify a database. It is **not** a production health check. The release build generates Prisma Client before compiling Next.js and does not run migrations.

## Beta deployment

Use [the release checklist](docs/release.md) before connecting a deployment provider. Keep production deployment disabled until backups, release gates, credential rotation, delivery and protected testing have been reviewed. Use [.env.example](.env.example) only for local development. Use the [production template](docs/vercel-production.env.example) for the Production scope in Vercel. Keep the migration URL off the hosting platform.
