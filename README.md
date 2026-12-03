# ContentPilot Studio

Static frontend: GitHub Pages  
API: Cloudflare Worker in `worker.js`  
Database: Cloudflare D1 (`contentpilot-db`)  
AI: Cloudflare Workers AI binding (`AI`)

## Local quality checks

Requires Node.js 22 or newer.

```bash
node scripts/validate.mjs
node scripts/quality-check.mjs
node --test scripts/worker-smoke.test.mjs
python3 scripts/schema-smoke.py
```

These checks cover static frontend/Worker requirements and HTTP behavior with mocked or absent bindings. They do **not** prove that the production D1 database or Workers AI models are correctly configured.

## D1 database setup

The baseline schema is in [migrations/0001_initial_schema.sql](migrations/0001_initial_schema.sql). The idempotent quota/credit reservation triggers are in [migrations/0002_idempotent_generation_reservations.sql](migrations/0002_idempotent_generation_reservations.sql).

- Apply it only when creating a **new, empty** D1 database.
- For an existing database, inspect its tables and columns first and compare them with the migration. Back up existing data before any schema change.
- Apply `0002_idempotent_generation_reservations.sql` after the baseline and before deploying the Worker version that uses reservations.
- For an existing database, inspect and back up first; apply only the incremental migration after confirming the baseline tables/columns are compatible.
- The Worker creates `auth_rate_limits` automatically on the first register/login request if it is missing.
- Never run a destructive reset against a database containing user data.

For a new database, after confirming the database name and ID in `wrangler.toml`:

```bash
npx wrangler d1 execute contentpilot-db --remote --file=./migrations/0001_initial_schema.sql
npx wrangler d1 execute contentpilot-db --remote --file=./migrations/0002_idempotent_generation_reservations.sql
```

The Worker expects these bindings:

- `DB`: the D1 database named `contentpilot-db`
- `AI`: Cloudflare Workers AI

## Stuck generation reservations

A Worker termination after reservation but before commit/refund can leave a row in `reserved` and temporarily consume free quota or one credit. Do not automatically refund old rows: a long-running generation may still be active, and an unconditional refund can create free-generation/credit abuse.

After checking Worker execution logs and confirming the associated request is no longer running, inspect candidates with this read-only query:

```bash
npx wrangler d1 execute contentpilot-db --remote --file=./scripts/inspect-stale-reservations.sql
```

The query lists reservations older than 15 minutes but changes no data. Treat 15 minutes as a review threshold, not proof that a request is dead. Record the reservation ID and reconcile it against logs before any manual repair. Do not update reservation status or wallet/usage rows directly without a reviewed, transaction-safe recovery procedure.

## Payments

Payments and credit top-ups are intentionally **disabled**. The `orders` and `credit_ledger` tables are groundwork only; there is no verified payment-provider webhook or automatic credit fulfillment. Do not enable a checkout button or credit fulfillment until provider signature verification, idempotency, refund handling, and sandbox end-to-end tests are implemented.

## Release checklist

1. Confirm the D1 schema against the live database without changing data.
2. Run the quality checks above.
3. Test registration, login, logout, session expiry, daily quota, concurrent generation, and refund paths against a non-production D1 database.
4. Test text and image generation with the configured Workers AI binding.
5. Review privacy/terms and operational monitoring.
6. Review the pull request and explicitly approve merge/deployment.

No deployment is performed by these checks.

## Existing D1 database: read-only preflight

Before applying migrations to an existing database, run:

```bash
npx wrangler d1 execute contentpilot-db --remote --file=./scripts/preflight-existing-d1.sql
```

This file only reads schema metadata and foreign-key consistency. Review the output and back up the database before planning changes. Never apply the baseline migration to a populated database without compatibility review.
