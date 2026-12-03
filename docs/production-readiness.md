# Production readiness and release checklist

This document separates checks that can be performed in GitHub Actions from checks that require access to the actual Cloudflare account or business-owner decisions.

## Verified in CI

- Frontend and Worker JavaScript syntax.
- Static checks for the frontend, Worker routes, bindings, and payment-disabled safeguard.
- HTTP smoke tests for CORS preflight, POST-only behavior, malformed JSON, missing bindings, unauthenticated account/generation routes, logout token hashing, malformed bearer tokens, expired-session SQL guard, disabled accounts, unknown actions, and unsupported content formats.
- Baseline D1 schema presence and key quota constraints.
- SQLite migration smoke tests for the incremental reservation schema: free-quota cap, one-time refund, committed-state guard, credit debit, one-time credit restoration, rollback on ledger failure, cascade deletion, repeatable migration application, and read-only preflight verification. Additional schema checks cover foreign-key integrity, case-insensitive email uniqueness, non-negative wallets, session expiry predicates, and unique provider transaction references. These exercise SQLite locally in CI, not a live Cloudflare D1 binding.

## Must be tested against a non-production Cloudflare environment

- First run the read-only metadata inspection in `scripts/preflight-existing-d1.sql` against the intended D1 database. It lists tables, columns, indexes, triggers, foreign keys, and foreign-key violations without changing rows or schema.
- Compare the result with `migrations/0001_initial_schema.sql`; do not run the baseline migration against a populated database without a backup and explicit review.
- Treat the inspection output as operational metadata; do not post user records, tokens, or secrets in issues or chat.
- Review and apply `migrations/0002_idempotent_generation_reservations.sql` to the non-production D1 database before deploying this Worker revision.
- Register two accounts with different emails; verify duplicate registration handling.
- Verify password mismatch, disabled-account behavior, rate-limit windows, and session expiry.
- Verify logout invalidates only the submitted session.
- Make concurrent generation requests at the free-quota boundary and confirm there is no overspend.
- Force Workers AI failures after reservation and verify the quota/credit refund and ledger entries exactly once, including duplicate refund attempts.
- Verify text and image model output shapes, size limits, timeout behavior, and error messages.
- Confirm D1 indexes and foreign-key behavior with real queries.

## Stale reservation recovery

If a Worker stops after reserving quota/credit but before committing or refunding, a reservation can remain in `reserved` state. The repository includes `scripts/inspect-stale-reservations.sql`, a read-only query that lists reservations older than 15 minutes. This is a review threshold only, not proof that the generation has stopped.

Do not run an automatic age-based refund. A request may still be running, and an unconditional refund can allow quota/credit reuse while generation continues. Check Worker logs and confirm the request is no longer active before designing a manual repair. Any recovery operation must reconcile the reservation status and its associated usage/wallet/ledger effects atomically and be tested under concurrent requests. Until that is implemented and tested, handle anomalies manually with a reviewed runbook; never edit accounting rows ad hoc.

## Must be decided by the site owner before public launch

- Publish a privacy notice with the legal operator name and contact details, exact data retention periods, user-rights/contact process, and the relevant service providers and processing locations. The UI currently explains that prompts are sent to the AI service and that drafts/calendar entries are browser-local, but this is not a complete legal policy.
- Publish terms of use, acceptable-use rules, liability/disclaimer wording, and a support contact.
- Confirm jurisdiction, business identity, and any tax/consumer-law requirements with an appropriate adviser.
- Decide support and incident-response ownership.

## Payments

Payments stay disabled. Before enabling them, implement and test:
- A verified provider webhook/signature check (never trust a browser success redirect).
- Idempotent event/order processing and unique provider transaction references.
- Atomic order status and credit-ledger updates.
- Duplicate, delayed, reversed, refunded, and disputed payment handling.
- Sandbox end-to-end purchase tests, followed by a separately approved live test.

## Final release gate

The PRs remain unmerged. Merge and deployment require explicit owner approval after the environment checks and business/legal items above are complete.
