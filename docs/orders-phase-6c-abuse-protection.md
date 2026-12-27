# Phase 6C guest-order abuse protection

Phase 6C keeps `ORDER_PLACEMENT_ENABLED=false` while adding an origin-
independent protection chain for the future guest COD endpoint.

## Request chain

1. The browser obtains a short-lived, random anonymous session from
   `POST /api/orders/session/`. The server signs it and stores it only in a
   `Secure`, `HttpOnly`, `SameSite=Strict`, `__Host-` cookie.
2. The checkout renders Cloudflare Turnstile with the configured public site
   key and `place_cod_order` action.
3. The order endpoint checks the exact HTTPS Origin, bounded JSON contract,
   signed session, global/session/idempotency distributed limits, and then
   sends the opaque token to Cloudflare Siteverify from the server.
4. Siteverify must return success with the exact configured hostname, action
   and a challenge timestamp no more than five minutes old. The request does
   not send `remoteip` because no trustworthy client-IP source exists.
5. A separate normalized-email HMAC limit runs only after successful
   Siteverify. Authoritative catalogue pricing, availability, delivery, COD
   eligibility and atomic order persistence then run unchanged.

Every order HTTP attempt requires a fresh Turnstile token. A failed or lost
response keeps the same idempotency key but resets the widget. The retry uses a
new token; if the first transaction committed, `create_cod_order` returns the
existing safe confirmation rather than inserting a duplicate.

## Environment separation

Create two real Turnstile widgets in Cloudflare:

- Staging widget: allow only the exact staging hostname.
- Production widget: allow only `baileysfurniture.co.uk` and any separately
  reviewed canonical production hostname.

Do not reuse site keys or secret keys between them. Do not use Cloudflare test
keys; the application rejects the documented test credentials.

Required for a future staging activation:

- `ORDER_PLACEMENT_ENABLED=false` until a separately approved activation step
- `NEXT_PUBLIC_TURNSTILE_SITE_KEY=<staging public site key>`
- `TURNSTILE_SECRET_KEY=<staging server-only secret key>`
- `TURNSTILE_EXPECTED_HOSTNAME=<exact staging hostname>`
- `TURNSTILE_EXPECTED_ACTION=place_cod_order`
- `ORDER_SESSION_SIGNING_SECRET=<independent random 32+ character secret>`
- `ORDER_SESSION_TTL_SECONDS=3600`
- `ORDER_RATE_LIMIT_SECRET=<independent random 32+ character secret>`
- `ORDER_GLOBAL_RATE_LIMIT_MAXIMUM=100`
- `ORDER_GLOBAL_RATE_LIMIT_WINDOW_SECONDS=300`
- `ORDER_SESSION_RATE_LIMIT_MAXIMUM=6`
- `ORDER_SESSION_RATE_LIMIT_WINDOW_SECONDS=900`
- `ORDER_EMAIL_RATE_LIMIT_MAXIMUM=4`
- `ORDER_EMAIL_RATE_LIMIT_WINDOW_SECONDS=3600`
- `ORDER_IDEMPOTENCY_RATE_LIMIT_MAXIMUM=8`
- `ORDER_IDEMPOTENCY_RATE_LIMIT_WINDOW_SECONDS=3600`
- Existing staging-only `NEXT_PUBLIC_SUPABASE_URL` and
  `SUPABASE_SERVICE_ROLE_KEY`

`STAGING_DEPLOYMENT=true`, Basic Authentication, HTTPS and noindex protections
remain mandatory. No client-IP header is configured or consumed.

## Remaining limitations

- A determined human or solver service can pass Turnstile. It is a risk signal,
  not proof of identity.
- Email and idempotency values originate at the client. HMAC storage prevents
  disclosure but does not make those values truthful; attackers can rotate
  them.
- Signed anonymous sessions prevent forgery but are bearer credentials. They
  can be copied until expiry and can be reacquired, so their limiter mainly
  contains ordinary retries and low-effort automation.
- The global limiter is an intentional circuit breaker. A distributed attacker
  could exhaust it and temporarily deny legitimate orders.
- Without an authenticated account, verified phone/email or trustworthy edge
  identity, no control can enforce a strong per-person or per-device quota.

These limitations are why the controls are layered and why manual operational
monitoring remains necessary for COD fulfilment.

## Staging verification plan

Keep order placement disabled while configuring and reviewing environment
values. In a separately approved maintenance window:

1. Confirm the Hostinger app is the Basic-Authenticated, noindex staging site
   and that all Supabase values reference only disposable staging.
2. Confirm the Cloudflare widget allowlist contains only the exact staging
   hostname and its secret differs from production.
3. Re-run TypeScript, ESLint, all automated tests and the Webpack/WASM build.
4. After explicit approval to activate staging only, exercise missing,
   expired/replayed, wrong-action and successful challenges; verify no invalid
   case reaches order preparation.
5. Submit concurrent requests with one business payload, one idempotency key
   and separate valid challenge tokens. Expect exactly one created order and
   safe replay confirmations.
6. Exercise each configured limiter and provider outage behavior, then inspect
   only aggregate outcomes—never raw tokens, secrets or customer PII in logs.
7. Return `ORDER_PLACEMENT_ENABLED=false` immediately after the exercise and
   perform the existing targeted synthetic-order cleanup.
