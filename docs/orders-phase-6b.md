# Phase 6B COD order placement

Phase 6B is implemented but disabled by default. Do not set
`ORDER_PLACEMENT_ENABLED=true` until the additive migration and runtime checks
have passed in disposable staging and the deployment configuration has been
reviewed.

## Architecture

`POST /api/orders/` accepts only the bounded checkout identifiers, guest and
delivery fields, assembly line indexes, a UUID v4 idempotency key, and the
literal `cash_on_delivery` payment method. It checks the same-site Origin,
uses database-backed network and normalized-email rate limits, reloads current
uncached catalogue data and delivery rules, and reruns the existing checkout
pricing engine. No browser-submitted amount, eligibility result, payment state,
or status is accepted.

The server-only data layer HMAC-hashes rate-limit dimensions and the order
idempotency metadata. It calls `public.create_cod_order` once with the
authoritative snapshot. The SECURITY DEFINER function is executable only by
`service_role`; direct access to all six ledger tables and their identity
sequence is revoked from that role. `anon` and `authenticated` retain no order
write or RPC access. The service-role credential is confined to server-only
modules and is never a `NEXT_PUBLIC_` value.

The RPC hard-codes New / Cash on Delivery / pending collection / GBP / free
delivery. Inside the write transaction it rechecks the current delivery
decision while holding a `SHARE` lock on the delivery-rule table. That lock
serializes the decision against rule inserts, updates, activations, and deletes,
including deny-rule phantoms. It then verifies and share-locks each current
product, base price, selected option/value, and adjustment source used by the
snapshot. It inserts the header and every child row and forces all Phase 6A
deferred financial and COD constraints to run before returning. Its response
contains only the BF reference, status, COD total, and separate technician
assembly total.

The Phase 6A idempotency unique constraint serializes concurrent attempts. A
same-key/same-fingerprint retry returns the original minimal confirmation; a
different fingerprint is a conflict. BF reference collisions are retried up to
five times independently.

## Required server configuration

- `ORDER_PLACEMENT_ENABLED=false` until final activation review.
- `NEXT_PUBLIC_SUPABASE_URL`: the intended project URL.
- `SUPABASE_SERVICE_ROLE_KEY`: server secret; never expose it to the browser.
- `ORDER_RATE_LIMIT_SECRET`: an independent random secret of at least 32
  characters used only for keyed abuse-control hashes.
- `ORDER_SESSION_SIGNING_SECRET`: a separate independent random secret used to
  sign the anonymous HttpOnly order-session cookie.
- Environment-specific Cloudflare Turnstile site/secret keys, exact hostname
  and action. See `orders-phase-6c-abuse-protection.md`.
- Optional per-dimension global, session, email and idempotency-key limits.

Client-IP forwarding headers are deliberately not used. Hostinger confirmed
that forwarded identity is not independently authenticated and direct-origin
access cannot be excluded.

The limiter stores only HMAC-SHA-256 hashes and shared counters in PostgreSQL.
It locks supplied keys in sorted order, samples the persistent counter time
after all requested locks are held, preserves monotonic timestamps, and uses a
bounded `SKIP LOCKED` stale-row cleanup so unrelated cleanup cannot form a lock
cycle. If its RPC or configuration is unavailable, placement returns 503
before pricing or persistence.

## Disposable staging verification

1. Confirm staging contains all six already-tested Phase 6A migrations plus the
   Phase 6A synthetic seed, with no order, product price, or delivery rule.
   Keep the public feature flag false.
2. Apply only
   `supabase/migrations/202610140001_cod_order_submission.sql` to disposable
   staging. Do not edit or replay the applied Phase 6A migration.
3. Run `supabase/staging/phase6b_fixture.sql` using the deliberate editor-only
   confirmation described in `supabase/staging/README.md`. The project-name
   literal is a human acknowledgement, not cryptographic project verification.
4. In one database session with stop-on-error enabled, run the complete
   `supabase/tests/orders_phase6b_runtime.sql` file. With `psql`, use
   `psql -v ON_ERROR_STOP=1 ... -f supabase/tests/orders_phase6b_runtime.sql`.
   Do not put the password or connection string in shell history, source files,
   or test output.
5. Verify the final command is `ROLLBACK`. A successful run leaves no order or
   limiter rows, although PostgreSQL sequences may retain harmless gaps. If an
   assertion aborts, issue `ROLLBACK` before reusing that session.
6. Test the application against staging with a non-production server secret,
   a trusted test proxy header, and the feature flag still false first. Confirm
   the route returns 404 and the disabled checkout remains preview-only.
7. In a controlled staging-only review window, enable the flag for the test
   deployment, place synthetic COD orders, exercise network failures/retries,
   and verify the BF confirmation and basket-clearing behavior. Reset the
   disposable project afterward.
8. Follow `supabase/staging/phase6b_concurrent_idempotency.md` for the separate
   two-session exercise and targeted cleanup. The exercise necessarily commits
   one synthetic staging order. Never run it against production.

The rollback script verifies serial idempotent replay and atomic failure. It
does not by itself prove cross-session waiting, proxy header correctness, or
the deployed platform's secret isolation; those remain explicit staging gates.
