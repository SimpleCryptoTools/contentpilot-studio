# Live Cloudflare D1 Verification Runbook

This runbook is an operator-controlled release gate. Repository CI uses local SQLite and mocked Worker bindings; neither is evidence of live Cloudflare D1 behavior.

## Safety rules

- Use a dedicated **non-production** D1 database and a staging Worker only.
- Never point these steps at the production database.
- Do not paste API tokens, passwords, database credentials, or secrets into issues, pull requests, or chat.
- Stop if the database identity, account, environment, or migration history is ambiguous.
- Take and verify a recoverable backup before any schema change.
- Apply migrations only after reviewing the exact SQL and confirming the target is non-production.
- Keep payments disabled. Do not merge or deploy production as part of this runbook.

## 1. Read-only identity and schema preflight

1. Authenticate to Cloudflare locally using the operator's approved method.
2. Confirm the Cloudflare account and the exact non-production D1 database name/ID in the dashboard or CLI.
3. Run `scripts/preflight-existing-d1.sql` against that database using a **remote, read-only** query invocation.
4. Capture the output of the database identity check, `sqlite_master` schema inventory, migration history (if present), and `PRAGMA foreign_key_check`.
5. Run `scripts/inspect-stale-reservations.sql` read-only and record any stale reservations. Do not auto-refund or mutate them during preflight.
6. Compare the live schema with the expected baseline and migrations in `migrations/`. Stop on unexpected tables, columns, indexes, triggers, migration versions, or foreign-key violations.

**Pass criteria:** correct non-production database identity; schema differences are understood; foreign-key check returns no violations; no unreviewed migration is pending.

## 2. Backup and restore proof

1. Create a D1 export/backup using the currently supported Cloudflare D1 backup/export workflow.
2. Store the backup in an access-controlled location outside the repository. Never commit database exports.
3. Restore/import the backup into a separate disposable D1 database.
4. Re-run the read-only schema inventory and integrity checks against the restored copy.
5. Verify representative account, wallet, ledger, session, and reservation rows are present and internally consistent without exposing personal data in logs.

**Pass criteria:** a separate disposable database can be restored and passes schema/integrity checks. A backup file existing by itself is not proof of recoverability.

## 3. Apply migrations on an isolated database

1. Confirm the isolated database is empty before applying the baseline migration. The baseline is not intended for an existing populated database.
2. Apply the baseline migration using the repository's migration workflow.
3. Apply subsequent versioned migrations in order: `0002_idempotent_generation_reservations.sql`, then the one-time `0003_email_verification_and_password_reset.sql` if email authentication is being enabled. Migration 0003 adds a column and must not be re-run; confirm the target schema does not already contain `email_verified_at` before applying it.
4. Verify 0003 preserved existing accounts as verified and that a newly inserted account has `email_verified_at IS NULL` until verification.
5. Inspect the migration history, tables, indexes, four reservation triggers, and `auth_action_tokens` indexes/foreign key.
6. Re-run the repository's read-only preflight and integrity queries.
7. Re-run only migrations explicitly designed to be repeatable (0001 and 0002); never rerun 0003. Verify no duplicate schema objects or data changes occur.

**Pass criteria:** migration history is ordered and complete; required triggers/indexes exist; foreign-key and uniqueness checks pass; no unexpected data mutation occurs.

## 4. Live D1 behavior tests

Use disposable test accounts and synthetic data only. Do not use real customer accounts.

- Verify free-quota reservation at the configured cap and rejection beyond the cap.
- Verify paid-credit reservation debits the wallet and writes exactly one ledger entry.
- Verify commit consumes a reservation once; repeated commit/refund attempts do not double-account.
- Verify a refund restores the correct balance once and cannot refund a committed reservation.
- Force a ledger-write failure and verify the wallet/reservation transition rolls back atomically.
- Delete a disposable account and verify the intended cascade behavior.
- Run simultaneous reservation requests for the same disposable account and verify quota/credit invariants under contention.
- Simulate Worker interruption between reservation and completion; verify stale-reservation inspection and the documented recovery procedure.
- Verify session expiry and disabled-account behavior against the real D1 binding.

Record request IDs, timestamps, outcome counts, and sanitized error classes only. Never log bearer tokens, password hashes, email addresses, or payment data.

**Pass criteria:** no duplicate debit, credit, ledger entry, refund, or quota increment; no negative wallet; no over-cap free usage; no orphaned reservation/account references; deterministic recovery after interrupted requests.

## 5. Staging Worker end-to-end verification

- Bind the staging Worker to the isolated D1 database.
- Confirm AI bindings and model permissions in the staging environment without enabling billing or payment functionality.
- Exercise registration/login/logout, text generation, image generation, failure paths, and reservation completion/refund using disposable accounts.
- Verify browser flows on desktop and mobile, including expired sessions and API error feedback.
- Confirm the staging Worker cannot access production D1 and that payment routes remain disabled.

## 6. Evidence and release decision

Attach sanitized evidence to the release record:

- target environment and non-production database identifier (no credentials);
- backup and restore proof;
- preflight output and migration history;
- schema/trigger/integrity results;
- concurrency and failure/recovery test results;
- staging Worker and browser QA results;
- operator, date, and any unresolved issues.

A release owner must review the evidence and explicitly approve any later production migration, merge, or deployment. This runbook does not authorize those actions.

## Current repository-only evidence

The automated SQLite migration/integrity smoke suite and Worker HTTP mock suite run in GitHub Actions. They are valuable regression checks but do **not** substitute for the live D1, concurrency, backup/restore, Workers AI, or browser tests above. No remote D1 operation is performed by CI.
