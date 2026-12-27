# AdSense and public-launch readiness

Updated: 2026-12-27

This is an operational checklist, not legal, tax, or Google policy advice. It distinguishes repository work from owner-controlled account setup and production changes. An AdSense application or revenue outcome is never guaranteed.

## 1. Crypto Calculator

Public site: https://simplecryptotools.github.io/crypto-calculator/

### Repository status
- English-first homepage with Persian language support.
- Public About, Privacy, Terms, and Contact pages exist.
- Sitemap currently lists the homepage, two profit guides, About, Privacy, Terms, Contact, and the market-cap calculator. A bilingual trading-fees guide is prepared in a separate draft PR.
- No AdSense script, publisher ID, ads.txt, analytics tag, or affiliate code has been added.
- The privacy page currently states that the site does not operate its own advertising or analytics system. Revisit it before enabling any advertising or analytics.

### Owner-controlled next steps
1. Create or use the publisher's own Google account and apply to AdSense from that account.
2. Complete Google's identity, address, tax, and payment checks directly; do not share credentials or verification codes.
3. If approved, provide the real publisher ID (ca-pub-...) through a secure repository workflow or make the code change personally. Never use a placeholder ID.
4. Publish and verify the exact ads.txt record supplied by Google.
5. Add a Google-certified CMP integrated with IAB TCF where required for users in the EEA, UK, and Switzerland before serving personalized ads. Confirm the consent configuration for all regions served.
6. Update the privacy notice to describe the actual ad, consent, analytics, and data-processing behavior before enabling those services.

## 2. ContentPilot Studio

Public site: https://simplecryptotools.github.io/contentpilot-studio/

### Repository status
- Public homepage and sitemap exist; the homepage offers an AI content generator and browser-local draft/calendar features.
- Public Privacy Policy, Terms, and Contact pages are not currently linked or published. docs/PRIVACY_AND_DATA_RETENTION.md is a proposed internal policy, not a public notice.
- Email verification and password-reset code exists in the repository, but real provider delivery has not been verified end-to-end.
- Payments and automated credit top-ups remain disabled.
- Staging Worker HTTP smoke tests and the current browser tests pass, but the browser suite is not a full signup, email, AI-generation, D1, or mobile end-to-end test.
- Bilingual educational guides are prepared in a draft pull request; they are not live until merged and deployed through the normal site workflow.
- No AdSense script, publisher ID, ads.txt, analytics tag, or affiliate code has been added.

### Required before an AdSense application
1. Decide and document the legal operator/controller name and a reliable public contact route.
2. Review the actual production data flows (account email, authentication/session data, AI prompts and outputs, browser-local drafts/calendar, service providers, logs, and any analytics/cookies).
3. Have the owner/legal reviewer approve the privacy notice, terms, and retention schedule; do not publish placeholder legal identity or contact details.
4. Verify transactional email delivery, account verification, password reset, AI service behavior, and staging database migrations in an isolated environment.
5. Keep production D1 migrations, Worker deployment, DNS changes, and payments disabled until the owner approves the specific release plan and rollback evidence.
6. Only after the public site accurately describes its service and data practices, apply to AdSense and complete the same publisher-ID, ads.txt, and consent-management steps described above.

## 3. Consent, privacy, and measurement safeguards

- Do not add a guessed or placeholder AdSense publisher ID.
- Do not state that AdSense approval, traffic growth, or revenue is assured.
- Do not enable personalized advertising before the applicable consent mechanism is correctly configured.
- Do not claim analytics, ads, cookies, email delivery, account deletion, or data syncing work unless the deployed implementation has been verified.
- Update public privacy notices before changing the site's actual data collection or advertising behavior.

## 4. Explicit owner inputs still needed

- Legal operator/controller name and public contact details for ContentPilot Studio.
- Approval of the privacy and retention language after checking deployed behavior and applicable jurisdictions.
- The owner's own AdSense account, application, and publisher ID after Google issues it.
- Explicit approval before production deployment, D1 migration, DNS changes, payment activation, or any change that sends live advertising.
