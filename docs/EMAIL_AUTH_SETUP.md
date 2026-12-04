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

The Worker uses the Resend HTTP API. Configure these Worker environment values in the Cloudflare dashboard:

- Secret: `RESEND_API_KEY`
- Variable: `EMAIL_FROM` (a sender address verified with Resend)
- Optional variable: `APP_URL` (must be the HTTPS GitHub Pages app URL)

Do not put the API key in Git, HTML, or browser code. Email sending stays inactive until the owner configures these values. No credentials are required in this PR or in chat.

## Release checks

1. Apply migration 0003 to an isolated non-production D1 database after backup.
2. Configure a staging Worker with a Resend test/verified sender.
3. Verify new registration does not issue a session before email verification.
4. Verify valid, expired, malformed, and replayed verification tokens.
5. Verify reset requests return the same public response for known and unknown addresses.
6. Verify reset tokens are single-use, expire after one hour, and revoke all sessions.
7. Verify provider errors do not leak tokens, addresses, or provider response bodies to logs.
8. Keep email delivery disabled on production until the owner approves sender/domain and privacy notice.
