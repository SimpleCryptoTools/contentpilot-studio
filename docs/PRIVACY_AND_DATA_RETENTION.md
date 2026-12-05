# Privacy, Data Retention, and Account Lifecycle Recommendation

**Status:** Proposed owner policy for review; not legal advice and not yet a published privacy notice.

## 1. Data-minimization principles

ContentPilot should collect only information needed to provide accounts, content generation, usage limits, and support.

| Data | Purpose | Recommended handling |
|---|---|---|
| Email address | Login, verification, account notices | Keep while account is active |
| Password hash and salt | Authentication | Never store plaintext passwords |
| Session token hash | Session authentication | Store only SHA-256 hash; expire after 30 days or revoke on password reset |
| Email action-token hash | Verification and password reset | Store only hash; one-time use; 24-hour verification / 1-hour reset expiry |
| Hashed rate-limit keys | Abuse prevention | Retain active counters briefly; delete after 48 hours |
| Wallet and credit ledger | Accurate balance and dispute prevention | Retain while account exists and as long as required for accounting/legal obligations |
| Generated prompts and output | Deliver the requested result | Do not persist on the server unless a separately disclosed save/sync feature is introduced |
| Drafts and calendar entries | User convenience | Current implementation stores these in browser local storage; user can delete them in the browser/app |
| Security/operational logs | Reliability and abuse investigation | Avoid secrets, bearer tokens, full prompts, and unnecessary personal data |

## 2. Recommended retention schedule

These are proposed operational defaults. The owner should confirm applicable legal, tax, consumer-protection, and privacy requirements before publishing them.

- **Unverified accounts:** delete after 30 days if the email remains unverified.
- **Verification tokens:** expire after 24 hours; purge expired/consumed rows within 7 days.
- **Password-reset tokens:** expire after 1 hour; purge expired/consumed rows within 7 days.
- **Sessions:** 30-day maximum lifetime; delete expired sessions at least daily and revoke all sessions after password reset.
- **Rate-limit counters:** delete after 48 hours.
- **Active account data:** retain while the account is active and needed to provide the service.
- **Deleted accounts:** remove profile, sessions, wallets, and user-linked generation records promptly after identity re-check, subject to a documented legal/accounting hold.
- **Financial records:** retain only the minimum required for statutory accounting, fraud prevention, and dispute handling; restrict access and do not treat account deletion as permission to erase records that must legally be kept.
- **Backups:** set a bounded rolling retention target (recommended 30 days); deleted data should age out of backups on that schedule.

## 3. Account deletion workflow

1. Require a recent authenticated session and a confirmation step.
2. Explain what will be deleted and what financial records may be retained.
3. Revoke sessions and outstanding email action tokens.
4. Delete or irreversibly de-identify user-linked content and profile data where no retention obligation applies.
5. Preserve only narrowly scoped records required by law or a documented dispute hold.
6. Record a minimal deletion audit event without copying the deleted personal data into the audit log.
7. Confirm completion to the user.

Account deletion is not implemented by this policy document.

## 4. Security and access controls

- Never log passwords, raw session tokens, email action tokens, API keys, or full authorization headers.
- Keep provider secrets in Cloudflare Worker secrets, never in source control or frontend JavaScript.
- Restrict access to D1, email-provider dashboards, and operational logs to authorized operators.
- Use TLS for all application and provider traffic.
- Review retention jobs and deletion behavior periodically; keep an auditable record of policy changes.
- Do not use prompts or generated content for unrelated profiling or advertising.

## 5. Current implementation notes and gaps

- Email verification and password-reset endpoints use single-use random tokens and store only token hashes.
- Verification links expire after 24 hours; password-reset links expire after 1 hour.
- Password reset revokes existing sessions.
- Transactional email delivery is intentionally inactive until the owner configures a verified sender and provider secret.
- This repository still needs a user-facing privacy notice, account deletion implementation, retention cleanup job, and owner-approved legal retention periods.
- The current frontend stores saved drafts and calendar entries in browser local storage; clearing browser storage removes those local copies.
- Payment features remain disabled.

## 6. Owner decisions required before public launch

- Confirm the legal entity/controller identity and contact address.
- Confirm the jurisdictions served and applicable privacy/cookie obligations.
- Approve retention periods after legal/accounting review.
- Decide whether account deletion is self-service or support-assisted.
- Select and configure the transactional email provider and verified sender.
- Publish a privacy notice that matches the actual deployed behavior.
