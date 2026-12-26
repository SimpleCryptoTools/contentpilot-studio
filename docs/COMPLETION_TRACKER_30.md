# ContentPilot 30-Point Completion Tracker

Updated: 2026-12-04

This tracker separates repository implementation, live environment evidence, and owner-controlled release decisions. A checked item is not a claim that production is ready.

## Completed in the repository / verified by automated checks

1. [x] Frontend and Worker static validation workflow.
2. [x] Worker HTTP smoke tests for request boundaries, auth, sessions, and error handling.
3. [x] D1 baseline and reservation/accounting migrations with local SQLite smoke coverage.
4. [x] Reservation idempotency, quota/credit accounting, guarded refunds, and rollback tests.
5. [x] Authentication rate-limit and malformed bearer-token tests.
6. [x] Existing-D1 read-only preflight SQL and schema integrity checks.
7. [x] D1 live verification runbook with backup/restore and non-production stop conditions.
8. [x] Email verification and password-reset Worker/frontend implementation in the PR branch.
9. [x] One-time email-auth migration 0003 and local schema tests.
10. [x] Email provider setup instructions; provider remains inactive until owner configures it securely.
11. [x] Privacy and data-retention proposal (periods remain subject to owner/legal approval).
12. [x] Payments remain disabled; no unverified credit fulfillment path is enabled.
13. [x] Live Cloudflare read-only account, D1, Worker, and zone inspection.
14. [x] Live audit documented in PR; confirmed production D1 lacks migration 0003 and deployed Worker lacks new email actions.
15. [x] Privacy-safe operations and incident response runbook drafted.
16. [x] Frontend CDN/edge security-header specification drafted.
17. [x] Desktop/mobile staging browser QA checklist drafted.

## Remaining work — 13 items

### Environment and technical verification (8)

18. [ ] Provision a dedicated non-production D1 database and staging Worker, isolated from production.
19. [ ] Verify backup and restore on a disposable D1 database.
20. [ ] Apply migrations 0001–0003 to the isolated database in the documented order and verify schema/integrity.
21. [ ] Configure staging-only AI binding and test model permissions, limits, and failure paths.
22. [ ] Configure a verified staging email sender and secret through Cloudflare's secure dashboard; test verification/reset delivery.
23. [ ] Run live D1 quota, credit, refund, rollback, concurrency, stale-reservation, and auth tests.
24. [ ] Run desktop/mobile browser QA and capture sanitized evidence.
25. [ ] Configure and verify staging frontend edge headers/CSP; resolve any violations.

### Domain and owner-controlled release decisions (5)

26. [ ] Resolve `contentpilot.ir` Cloudflare zone activation failure (`pending / unresolvable`) by checking registrar nameservers and DNS delegation.
27. [ ] Approve privacy notice, legal operator/contact details, and retention schedule after legal/accounting review.
28. [ ] Decide and implement account deletion plus retention cleanup automation, including lawful financial-record holds.
29. [ ] Complete production operational ownership: support/incident contact, monitoring, backup schedule, and restore evidence.
30. [ ] Owner reviews PR and explicitly approves merge/deployment after all applicable release gates pass.

## Current live Cloudflare findings

- Only one D1 database was returned: `contentpilot-db`, labelled production.
- Only one Worker script was returned: `contentpilot-ai`; it is bound to the production-labelled D1.
- Live `users` schema has no `email_verified_at`; `auth_action_tokens` is absent.
- Deployed Worker source does not contain the new email verification/password reset actions.
- `contentpilot.ir` zone is pending with `unresolvable` activation reason.
- No separately named staging D1 database or staging Worker was found in the account listing.

## Non-negotiable safety gates

- Do not apply migration 0003 to the discovered production D1.
- Do not deploy the PR branch to the discovered production Worker.
- Do not enable payments.
- Do not make DNS/nameserver changes without owner approval.
- Do not merge or deploy without explicit owner approval.
- Keep secrets out of chat, Git, screenshots, and logs.

## Current count

- Completed repository/verification items: 17
- Remaining items: 13
- Of the remaining 13, 8 require staging/environment work and 5 require domain, policy, operational-owner, or release decisions.

---

## Verification addendum — 2026-12-26

The sections above preserve the earlier 2026-12-04 snapshot and its Cloudflare findings. The following later repository/CI evidence supersedes only the statements it explicitly addresses; it does not establish that staging data migrations, AI generation, email delivery, or production release are complete.

- A staging Worker configuration now exists in `wrangler.staging.toml`, with a distinct D1 binding named `contentpilot-staging` and a staging email destination allowlist restricted to the owner's verified address.
- The staging Worker endpoint is exercised by the repository's read-only smoke workflow. This confirms the endpoint responds with the expected HTTP behavior; it does not prove that all bindings are operational or that the staging D1 schema is migrated.
- GitHub Actions run [Quality checks #188](https://github.com/SimpleCryptoTools/contentpilot-studio/actions/runs/52022318161) completed successfully. Static quality checks, Worker HTTP smoke tests, and local SQLite migration smoke tests passed.
- GitHub Actions run [Validate ContentPilot #314](https://github.com/SimpleCryptoTools/contentpilot-studio/actions/runs/52022318188) completed successfully. Frontend and Worker JavaScript validation passed.
- GitHub Actions run [Browser tests #10](https://github.com/SimpleCryptoTools/contentpilot-studio/actions/runs/52022318201) completed successfully. Chromium installation, five read-only staging Worker HTTP checks, and the current Playwright browser tests passed.
- Current Playwright tests are limited to checking language control visibility, account form visibility, and horizontal overflow in desktop Chromium and iPhone 13 emulation. They do not perform real registration, verification/reset email delivery, authenticated AI generation, or full end-to-end account workflows.
- The five staging HTTP checks cover GET rejection, OPTIONS preflight, malformed JSON, invalid JSON shape, and unauthenticated access to the `me` action. They do not mutate account data.
- The workflow runs were initiated from a separate quality branch. No production Worker deployment, production D1 migration, payment activation, DNS change, or merge to `main` was performed.

### Updated interpretation of remaining items

- Item 18 is **partially evidenced** by the staging Worker configuration and reachable endpoint, but isolation and actual staging D1 binding/schema operation still require direct non-production verification.
- Items 20–25 remain open: migrations 0001–0003 have not been proven applied to staging; backup/restore, AI model calls, real email delivery, live accounting/concurrency tests, broader mobile QA, and edge-header/CSP checks remain outstanding.
- The 2026-12-04 Cloudflare account-list findings are historical and should not be treated as a fresh account inventory. No new Cloudflare account inventory or configuration change was performed as part of this verification.
- The production release gates above remain unchanged.
