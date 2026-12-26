# Staging verification trigger

This file exists only to create a push on the `quality/staging-verification-2026-12-26` branch and run the repository's existing read-only staging Worker smoke tests and Playwright browser checks.

No production Worker, production D1 database, Cloudflare configuration, payment flow, or live user account is changed by this marker.
