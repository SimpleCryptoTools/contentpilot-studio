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

## Release and operations guides

- [30-point completion tracker](docs/COMPLETION_TRACKER_30.md) — current completed work, remaining gates, and live Cloudflare findings.
- [Live D1 verification runbook](D1_LIVE_VERIFICATION_RUNBOOK.md) — read-only preflight, backup/restore proof, isolated migrations, and staging behavior tests.
- [Email verification and password reset setup](docs/EMAIL_AUTH_SETUP.md) — required staging email-provider configuration and verification cases.
- [Privacy and data-retention proposal](docs/PRIVACY_AND_DATA_RETENTION.md) — proposed handling and owner/legal decisions.
- [Privacy-safe operations and incident runbook](docs/PRIVACY_SAFE_OPERATIONS_AND_INCIDENT_RUNBOOK.md).
- [Frontend edge security-header specification](docs/FRONTEND_EDGE_SECURITY_HEADERS.md).
- [Staging desktop/mobile browser QA checklist](docs/STAGING_BROWSER_QA_CHECKLIST.md).
- [Production readiness checklist](docs/production-readiness.md).

## D1 database setup

The baseline schema is in [migrations/0001_initial_schema.sql](migrations/0001_initial_schema.sql). The idempotent quota/credit reservation triggers are in [migrations/0002_idempotent_generation_reservations.sql](migrations/0002_idempotent_generation_reservations.sql). Email verification and password reset schema is in [migrations/0003_email_verification_and_password_reset.sql](migrations/0003_email_verification_and_password_reset.sql).

- Apply the baseline only when creating a **new, empty** D1 database.
- For an existing database, inspect its tables and columns first and compare them with the migration. Back up existing data before any schema change.
- Apply `0002_idempotent_generation_reservations.sql` after the baseline and before deploying the Worker version that uses reservations.
- Migration 0003 is a **one-time** migration; verify `email_verified_at` is absent before applying it. Do not rerun it.
- Never run a destructive reset against a database containing user data.
- The Worker expects a D1 binding named `DB` and a Workers AI binding named `AI`.

Do not apply migrations to the discovered production database as part of this PR. Follow the live D1 runbook and use an isolated non-production database.

## Payments

Payments and credit top-ups remain disabled. Do not enable them until signed provider callbacks, replay protection, idempotent fulfillment, refunds, and sandbox end-to-end verification are complete.

## Release safety

No merge, production deployment, production migration, or DNS/nameserver change is authorized by these documents. Each requires explicit owner approval.
