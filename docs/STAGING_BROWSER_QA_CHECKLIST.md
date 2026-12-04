# Staging Browser QA Checklist

**Status:** Test plan only. No staging browser run is claimed until an isolated staging Worker and D1 database are provisioned.

## Preconditions

- [ ] Dedicated staging Worker and D1 database exist; neither can access production D1.
- [ ] Staging database identity and schema are verified.
- [ ] Backup/restore has been proven on a disposable database.
- [ ] Approved staging AI binding/model is available with spending limits.
- [ ] Email provider test sender is verified; production sender remains untouched.
- [ ] Payments remain disabled.
- [ ] Test accounts and content are synthetic.
- [ ] Frontend points to the staging API origin.
- [ ] CSP is initially report-only; required edge headers are captured.

## Browser matrix

Run the full critical path in current stable desktop Chrome, Firefox, and Safari where available, plus mobile Safari on iOS and Chrome on Android. Record exact browser/OS versions and viewport sizes.

## Desktop critical paths

### Public and account flows
- [ ] Homepage loads over HTTPS with no mixed content or unexpected console errors.
- [ ] Keyboard-only navigation, visible focus, skip link, labels, and validation messages work.
- [ ] Registration rejects malformed/oversized email and weak/invalid input as designed.
- [ ] New registration does not receive an authenticated session before email verification.
- [ ] Verification link succeeds once; expired, malformed, and replayed links fail safely.
- [ ] Resend verification is rate-limited and does not reveal account existence.
- [ ] Login works only after verification; invalid credentials and rate limits behave correctly.
- [ ] Logout invalidates the current session.
- [ ] Password-reset request gives the same public response for known and unknown addresses.
- [ ] Reset link is single-use, expires after one hour, and revokes existing sessions.

### Generation and accounting
- [ ] Text generation succeeds with expected output shape and size limits.
- [ ] Image generation succeeds with valid PNG/JPEG/WebP content and correct error handling.
- [ ] Missing/failed AI binding produces a safe, actionable error.
- [ ] Free quota cap is enforced at the boundary.
- [ ] Credit debit and ledger entry happen once for a successful paid-credit reservation.
- [ ] Failure/refund path restores quota/credit exactly once.
- [ ] Duplicate completion/refund attempts do not double-account.
- [ ] Concurrent requests do not overspend quota or credits.
- [ ] No secrets, tokens, full prompts, or personal data appear in console or operational logs.

### Privacy and browser-local data
- [ ] Drafts/calendar are clearly identified as browser-local.
- [ ] Reload and browser restart behavior matches the documented local-storage behavior.
- [ ] Clearing browser storage removes local drafts/calendar as disclosed.
- [ ] UI does not imply server-side sync, backup, or account-level recovery.

## Mobile critical paths

- [ ] Responsive layout works at narrow viewport widths without horizontal overflow.
- [ ] Forms, menus, modals, alerts, and validation messages are usable by touch.
- [ ] Keyboard does not obscure focused inputs or submit controls.
- [ ] Verification and reset deep links open the app correctly.
- [ ] Text/image generation controls remain usable and provide clear loading/error states.
- [ ] Browser back/forward navigation does not expose stale authenticated UI.
- [ ] Session expiry returns the user to a safe logged-out state.

## Network and security checks

- [ ] API requests use the intended staging origin and HTTPS.
- [ ] CORS permits only approved frontend origins.
- [ ] CSP report-only output has no unexplained violations; enforced staging CSP passes all flows.
- [ ] Referrer-Policy, X-Content-Type-Options, frame protection, and Permissions-Policy are present.
- [ ] HSTS is only tested where the host/subdomain HTTPS prerequisites are met.
- [ ] No production database, production email sender, or payment endpoint is contacted.

## Evidence template

For each test record:
- Date/time (UTC):
- Tester:
- Environment and staging Worker version:
- Browser/OS/viewport:
- Test case and result (pass/fail/blocked):
- Request/correlation ID (if applicable):
- Sanitized screenshot/log reference:
- Defect link:
- Notes:

Do not attach customer data, bearer tokens, email action links, passwords, or secret values.

## Exit criteria

All critical paths pass on at least one desktop and one mobile browser; remaining browser matrix gaps are documented; no critical security/privacy defect remains open; D1 integrity and accounting checks pass; production resources remain unchanged. Owner approval is still required for merge and deployment.
