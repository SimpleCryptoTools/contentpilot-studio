# ContentPilot Studio — public privacy notice draft

**Status: INTERNAL DRAFT. Do not publish until every bracketed field is completed and each statement is checked against the deployed production system.** This is a drafting aid, not legal advice.

- Legal operator / data controller: [FULL LEGAL NAME]
- Public contact email: [PRIVACY CONTACT EMAIL]
- Applicable location / jurisdiction: [JURISDICTION]
- Effective date: [DATE]

## 1. What the service does

ContentPilot Studio provides browser-based tools for drafting text and images with AI. The site also provides account-related features. Saved drafts and the content calendar are currently stored in the user's browser and are not synced between devices.

## 2. Information that may be processed

Confirm each item against the deployed version before publication:

- **Account information:** email address and authentication records needed to create and secure an account. Passwords must never be stored in plaintext.
- **Session and security data:** session identifiers or their hashes, login and rate-limit records, and technical request information needed to protect the service.
- **Email actions:** email address and one-time verification or password-reset tokens (stored as hashes in the database) when the email service is configured and enabled.
- **AI requests:** prompts and inputs sent to the configured AI service to produce the requested text or image. Confirm provider retention, model, region, and whether prompts or outputs are logged before describing retention.
- **Usage and credit records:** daily usage, wallet balances, and generation reservations used to enforce service limits. Automated payments and credit top-ups are not currently enabled.
- **Browser-local data:** drafts, calendar entries, and language preference stored in browser storage. Clearing browser site data may permanently remove them.
- **Operational logs:** confirm which hosting, database, email, and AI providers retain request metadata and for how long.

## 3. Why information is used

Describe only purposes that are active in production, such as providing requested generation, account authentication, email verification or password reset, usage limits, abuse prevention, troubleshooting, and responding to support requests.

## 4. Service providers and transfers

List the actual providers used in production, their roles, processing locations, and links to their privacy information: [HOSTING PROVIDER], [DATABASE PROVIDER], [AI PROVIDER], [EMAIL PROVIDER], [ANALYTICS / ADVERTISING PROVIDERS IF ENABLED]. Do not publish a provider list until the production configuration has been verified.

## 5. Storage and retention

Publish the owner-approved retention periods for account records, sessions, email-action tokens, security logs, usage/credit records, backups, and deleted-account data. The internal proposal in docs/PRIVACY_AND_DATA_RETENTION.md is not a final legal retention schedule. Account deletion and automated retention cleanup must not be described as available until implemented and tested.

## 6. Cookies, browser storage, analytics, and advertising

State exactly which cookies and browser storage items are used, whether analytics or advertising is enabled, and how visitors can manage consent. Do not claim that the site uses no cookies or trackers without checking the deployed code and hosting behavior. If advertising or analytics is introduced, update this notice and implement the applicable consent mechanism before activation.

## 7. User choices and requests

Explain how users can access, correct, or request deletion of account information, and what data may be retained for security, accounting, or legal reasons. Provide the verified contact route: [PRIVACY REQUEST URL OR EMAIL]. Do not promise self-service account deletion unless it is live.

## 8. Children

[OWNER / LEGAL REVIEW: state the service's age policy and applicable rules. Do not invent an age threshold.]

## 9. Changes and contact

Explain how material changes will be communicated and provide the verified privacy contact details above.

## Publication checklist

- [ ] Replace every bracketed field with verified owner information.
- [ ] Compare each statement with the production Worker, D1 schema, frontend storage, and provider configuration.
- [ ] Confirm AI and email provider processing, regions, and retention.
- [ ] Confirm cookies, analytics, ads, and consent behavior.
- [ ] Approve retention periods and account-deletion language.
- [ ] Obtain owner/legal review for the jurisdictions served.
- [ ] Publish only after approval and update the sitemap and footer links.
