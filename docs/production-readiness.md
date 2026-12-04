# Production readiness and release checklist

This document separates checks that can be performed in GitHub Actions from checks that require access to the actual Cloudflare account or business-owner decisions.

For the consolidated status, see [the 30-point completion tracker](COMPLETION_TRACKER_30.md). For operational response, edge headers, and browser validation, see the [privacy-safe operations runbook](PRIVACY_SAFE_OPERATIONS_AND_INCIDENT_RUNBOOK.md), [frontend edge-header specification](FRONTEND_EDGE_SECURITY_HEADERS.md), and [staging browser QA checklist](STAGING_BROWSER_QA_CHECKLIST.md).

## Verified in CI

- Frontend and Worker JavaScript syntax.
- Static checks for the frontend, Worker routes, bindings, and payment-disabled safeguard.
- HTTP smoke tests for CORS preflight, POST-only behavior, malformed JSON, missing bindings, unauthenticated account/generation routes, logout token hashing, malformed bearer tokens, expired-session SQL guard, disabled accounts, unknown actions, and unsupported content formats.
- Baseline D1 schema presence and key quota constraints.
- SQLite migration smoke tests for reservation accounting, refunds, rollback, cascade deletion, repeatable migrations, foreign-key integrity, uniqueness, wallet constraints, session expiry, and provider transaction uniqueness.
- Email verification/password-reset Worker smoke tests and local SQLite migration/schema checks are included in the PR branch's automated quality workflow.

These checks use mocked Worker bindings and local SQLite. They are **not** proof of live Cloudflare D1 transaction/concurrency behavior, real email delivery, or deployed Worker behavior.

## Live Cloudflare audit findings (read-only)

The connected Cloudflare account was inspected using read-only requests:
- The only returned D1 database was `contentpilot-db`, labelled production.
- The only returned Worker script was `contentpilot-ai`, bound to that production-labelled D1.
- Live `users` schema does not contain `email_verified_at`; `auth_action_tokens` is absent.
- The deployed Worker does not contain the new email verification/password-reset actions.
- The `contentpilot.ir` zone is pending with activation failure reason `unresolvable`.
- No separately named staging D1 database or staging Worker was found.

No D1 writes, migration, export/restore, Worker deployment, DNS change, secret read, or payment change was performed. Do not apply migration 0003 or deploy this PR branch to the discovered production resources.

## Must be tested against a non-production Cloudflare environment

- Provision a dedicated staging D1 database and staging Worker, isolated from production.
- Confirm the exact account/database/Worker identity and verify that staging cannot access production D1.
- Prove backup restoration into a separate disposable database before schema changes.
- Apply and validate migrations 0001–0003 on the isolated database in order; 0003 is one-time and must not be rerun.
- Test quota/credit accounting, refunds, rollback, concurrency, stale-reservation review, and authentication against live D1 using synthetic accounts.
- Configure a staging-only AI binding and test success, failure, timeout, and output validation.
- Configure a verified staging email sender and test verification and password-reset delivery without using production secrets.
- Run desktop/mobile browser QA and capture sanitized evidence.
- Configure CSP and frontend edge headers in staging; review report-only violations before enforcement.
- Verify backup/restore, monitoring, and incident response ownership.

## Domain and owner decisions

- Resolve Cloudflare zone activation for `contentpilot.ir` (`pending / unresolvable`) by verifying registrar nameservers and DNS delegation.
- Approve legal operator identity/contact, privacy notice, and retention schedule after legal/accounting review.
- Decide account-deletion UX and implement deletion plus retention cleanup with documented financial-record holds.
- Confirm support and incident contact, monitoring ownership, and backup schedule.
- Keep payment functionality disabled until a provider is selected and its signed callbacks, replay protection, idempotency, refund handling, and sandbox E2E are complete.

## Final release gate

The PR remains unmerged. Production merge/deployment, D1 migrations, DNS/nameserver changes, and enabling email/payment functionality in production require explicit owner approval after the relevant environment and legal gates pass.
