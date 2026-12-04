# Frontend Edge Security Header Specification

**Status:** Deployment specification; not evidence that the headers are currently configured at the CDN/edge.

## Scope

Apply these headers to the static frontend origin and custom frontend domains. The Cloudflare Worker API has its own response-header implementation and must be validated separately. Do not apply a frontend Content Security Policy blindly to the API.

## Recommended response headers

| Header | Recommended value | Purpose |
|---|---|---|
| Content-Security-Policy | See policy below; deploy in report-only first if compatibility is uncertain | Restrict script, style, image, connection, frame, and object sources |
| Referrer-Policy | `strict-origin-when-cross-origin` | Limit referrer leakage |
| X-Content-Type-Options | `nosniff` | Prevent MIME sniffing |
| X-Frame-Options | `DENY` | Legacy clickjacking protection |
| Permissions-Policy | `camera=(), microphone=(), geolocation=()` | Disable unused device capabilities |
| Strict-Transport-Security | `max-age=31536000; includeSubDomains` only after all covered hosts are HTTPS-ready | Enforce HTTPS; do not enable preload without a separate domain-wide review |

## CSP starting point

The following is a conservative starting point, not a verified drop-in policy. Confirm all actual script/style/image/API origins and inline-script requirements in staging before enforcement.

```
default-src 'self';
base-uri 'self';
object-src 'none';
frame-ancestors 'none';
form-action 'self';
script-src 'self';
style-src 'self' 'unsafe-inline';
img-src 'self' data: blob: https:;
font-src 'self' data: https:;
connect-src 'self' https://contentpilot-ai.<account-worker-host>;
upgrade-insecure-requests
```

Replace the Worker host placeholder with the exact staging API origin. Do not add broad wildcards. If third-party AI/image/email endpoints are accessed only server-side, they do not belong in browser `connect-src`. If scripts require inline execution, prefer nonces/hashes rather than adding `unsafe-inline` to `script-src`.

## Rollout procedure

1. Inventory actual frontend origins, API origin, static assets, fonts, and any third-party browser requests.
2. Add the policy in report-only mode on staging.
3. Exercise login, registration, email verification, password reset, text/image generation, and error states on desktop and mobile.
4. Review CSP violation reports and browser console/network output; remove unused sources.
5. Enforce the narrowed policy in staging and rerun browser QA.
6. Apply to production only under an approved release change, with a rollback path.
7. Verify headers on apex, www, and any redirect/error responses using an external header inspection and browser devtools.

## Acceptance checks

- No unexpected third-party script or connection origins.
- No mixed-content requests.
- Framing is denied.
- MIME sniffing is disabled.
- Referrer and permissions policies are present.
- HSTS is enabled only after all included subdomains are HTTPS-ready.
- CSP does not block required app flows and has no broad wildcard sources.

## Important boundaries

This file does not configure Cloudflare, GitHub Pages, DNS, or response headers. A repository document or Worker API header test does not prove that frontend CDN/edge headers are active. Capture sanitized staging and production response-header evidence separately.
