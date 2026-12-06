# Email Verification and Password Reset Setup

## Implemented API actions

All actions are POST requests to the existing Worker endpoint.

- Registration: `{ "action": "register", "email": "...", "password": "..." }`
- Verify: `{ "action": "verify_email", "token": "<64 hex chars>" }`
- Resend verification: `{ "action": "resend_verification", "email": "..." }`
- Request password reset: `{ "action": "request_password_reset", "email": "..." }`
- Complete password reset: `{ "action": "reset_password", "token": "<64 hex chars>", "password": "..." }`

Registration no longer creates an authenticated session. Login is rejected until the account's email has been verified. Successful verification creates a normal session. Password reset tokens are single-use and expire after one hour; resetting a password revokes all existing sessions.

## Database migration

Apply `migrations/0003_email_verification_and_password_reset.sql` after migrations 0001 and 0002. It is a one-time schema migration because SQLite does not support `ADD COLUMN IF NOT EXISTS`. Back up and inspect the target D1 database first; do not run it against production as part of this PR.

Existing users are marked verified during this migration so current accounts are not locked out. New registrations remain unverified until they redeem a link.

## Email provider

The Worker prefers the native Cloudflare Email Service binding `EMAIL`. The existing Resend integration remains as a backwards-compatible fallback.

The isolated staging configuration is `wrangler.staging.toml`:

- Worker: `contentpilot-staging`
- D1: `contentpilot-staging` (never the production database)
- Email binding: `EMAIL`
- Allowed staging recipient: the owner's verified `mohannahaddadi363@gmail.com`
- Default sender: `ContentPilot <hello@mail.contentpilot.ir>`

The sender subdomain `mail.contentpilot.ir` is onboarded separately for outbound sending. The inbound forwarding alias `hello@contentpilot.ir` is a separate Email Routing feature; it forwards incoming messages and is not itself a mailbox or the outbound sender identity.

To deploy the staging configuration after explicit approval, use:

```sh
npx wrangler deploy --config wrangler.staging.toml
```

The staging binding is intentionally restricted to the verified Gmail destination. Do not copy this restriction or staging database configuration into production without a separate production release review.

For Resend fallback only, configure the Worker secret `RESEND_API_KEY` and variable `EMAIL_FROM`. Never put API keys in Git, HTML, browser code, or chat. Optional `APP_URL` must be the HTTPS GitHub Pages app URL.

## Release checks

1. Apply migration 0003 only to an isolated non-production D1 database after backup.
2. Confirm the staging Worker has the staging D1, AI, and restricted `EMAIL` bindings.
3. Send a staging verification email to the verified Gmail destination and confirm it arrives.
4. Verify new registration does not issue a session before email verification.
5. Verify valid, expired, malformed, and replayed verification tokens.
6. Verify reset requests return the same public response for known and unknown addresses.
7. Verify reset tokens are single-use, expire after one hour, and revoke all sessions.
8. Verify provider errors do not leak tokens, addresses, or provider response bodies to logs.
9. Keep production Worker, D1, DNS, and email delivery unchanged until the owner separately approves a production release.
