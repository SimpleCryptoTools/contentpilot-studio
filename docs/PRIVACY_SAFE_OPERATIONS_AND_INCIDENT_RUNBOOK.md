# Privacy-Safe Operations and Incident Runbook

**Status:** Operational draft for owner review. This is not a substitute for a legal, security, or regulatory assessment.

## 1. Operating boundaries

- Keep payments and credit top-ups disabled until a provider integration has signature verification, replay protection, idempotency, refund handling, and sandbox evidence.
- Keep production D1 separate from staging. Never use production customer records for tests.
- Do not deploy, migrate, change DNS/nameservers, rotate production secrets, or alter billing without an explicit change approval and a documented rollback plan.
- Use least-privilege Cloudflare access. Prefer read-only for inspection; grant narrowly scoped write access only for an approved staging task.
- Never put credentials, API tokens, raw session tokens, password hashes, email action tokens, full authorization headers, or customer content in chat, tickets, screenshots, or CI logs.

## 2. Data handling and support

- Collect the minimum diagnostic data needed: UTC timestamp, request/correlation ID, environment, route/action, outcome, sanitized error class, and software version.
- Do not log full prompts, generated content, email addresses, passwords, bearer tokens, reset/verification links, payment data, or secret values.
- Use synthetic accounts and synthetic content for staging and support reproduction.
- When sharing evidence, redact account IDs where not necessary, all personal data, tokens, secret names' values, and provider response bodies.
- Treat browser-local drafts/calendar as user-controlled local data; clearing browser storage can remove them. Do not promise server-side recovery or account sync.

## 3. Severity and initial response

### SEV-1 — suspected account compromise, secret exposure, unauthorized data access, or material data loss
1. Stop the affected workflow and preserve relevant sanitized evidence.
2. Notify the designated service owner through the approved private incident channel.
3. Revoke affected sessions and rotate exposed credentials through the provider dashboard, not through chat.
4. Restrict affected credentials/resources using the provider's approved controls.
5. Do not delete logs or modify customer/accounting rows to conceal or repair the incident.
6. Engage qualified security/privacy/legal support as appropriate; assess notification duties and deadlines.

### SEV-2 — service unavailable, widespread generation failure, D1 errors, or email-provider outage
1. Record the start time, affected environment/routes, request IDs, and sanitized error classes.
2. Check Cloudflare Worker health/logs and provider status using read-only access.
3. Determine whether the issue is isolated to staging or affects production.
4. Avoid speculative schema changes, automatic refunds, or redeployments.
5. Escalate to the service owner with evidence and a proposed reversible remediation.

### SEV-3 — isolated UI defect, intermittent error, or non-sensitive support issue
1. Reproduce with a synthetic account and supported browser.
2. Capture browser/version, viewport, route, steps, and sanitized console/network error.
3. File a repository issue or PR with a minimal reproduction and expected behavior.

## 4. D1 accounting and reservation incidents

- Use `scripts/inspect-stale-reservations.sql` as a read-only candidate finder only.
- Fifteen minutes is a review threshold, not proof that a request has stopped.
- Check Worker execution evidence and confirm the request is no longer active before proposing recovery.
- Never issue an unconditional age-based refund.
- Never edit wallet, usage, ledger, or reservation rows ad hoc. Any repair must reconcile all related state atomically, be reviewed, and be tested on a disposable database first.
- Preserve sanitized request IDs and reservation IDs; do not export customer rows into tickets.

## 5. Backup, recovery, and change control

Before any schema or data change:
1. Confirm account, environment, database name, and database ID independently.
2. Confirm the target is non-production unless a separately approved production change explicitly says otherwise.
3. Create a backup and prove it can be restored to a separate disposable database.
4. Review the exact SQL and expected schema/data effects.
5. Record an operator, approver, maintenance window, validation plan, and rollback/restore plan.
6. Apply only the approved change, then run integrity and application checks.
7. Stop immediately on unexpected schema, migration history, row counts, or errors.

A backup file without a successful restore proof is not a verified backup.

## 6. Privacy requests and retention

- Route access, correction, deletion, and complaint requests to the designated owner; verify requester identity before acting.
- Do not promise a deletion deadline until applicable legal/accounting holds and backup expiry are understood.
- Keep only the minimum financial/accounting records required by applicable obligations; restrict access and document the reason.
- Retention periods in `docs/PRIVACY_AND_DATA_RETENTION.md` are proposals, not approved policy.
- Account deletion and automated retention cleanup are not implemented by this runbook.

## 7. Incident closure

Record: impact window, affected systems, sanitized evidence, containment, recovery, data/privacy assessment, root cause, corrective actions, owner, and due date. Do not include secrets or unnecessary personal data. Obtain owner approval before declaring a security/privacy incident closed.
