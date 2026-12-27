# Phase 6A secure orders foundation

## Existing architecture findings

- Catalogue access is read-only through the Supabase publishable key and RLS.
  `getProductDetailByCode` supplies the authoritative product, option, add-on,
  price, availability and COD data to the pricing engine.
- Basket requests contain stable identifiers and quantities, never trusted
  prices. `validateBasketAgainstCatalogue` reloads the catalogue, rejects
  invalid configurations and unavailable products, and applies whole-basket
  COD eligibility. A child add-on is part of its parent quote and therefore
  inherits the parent's payment eligibility.
- `previewServerCheckout` is the existing authoritative checkout composition:
  it reuses basket repricing, the fresh `check_delivery_postcode` RPC, floor
  handling, assembly rules and guest validation. The order preparation layer
  calls this same function; no second pricing implementation was introduced.
- Delivery-zone administration authenticates with Supabase Auth and authorizes
  the user against `delivery_zone_admins` through the fixed-search-path
  `is_delivery_zone_owner()` database function. The order read policies reuse
  that exact verified allowlist. This gives the existing owner read access to
  the new tables but adds no owner identity and no write grant.
- Public preview endpoints use strict allowlisted parsers, request-size limits
  and a documented best-effort per-process throttle. That throttle is not a
  distributed production rate limiter and must not be treated as the Phase 6B
  replay control.

## Data model

Migration: `supabase/migrations/202610130003_orders_foundation.sql`

- `orders`: guest contact and validated delivery snapshot, lifecycle and
  payment state, idempotency hashes, merchandise/delivery/floor totals and the
  separate technician assembly total.
- `order_items`: immutable product ID/code/name, COD eligibility at purchase,
  quantity, base-price source and complete line arithmetic.
- `order_item_configurations`: stable option group/value IDs plus codes, keys
  and customer-readable labels at order time.
- `order_item_adjustments`: material, bed add-on and wardrobe add-on source IDs,
  labels, scope, unit amount, quantity and total.
- `order_item_assembly`: optional one-to-one selection for an order item, with
  its price and the fixed `pay_technician_after_completion` timing.
- `order_status_events`: append-only creation and status-change audit records.

Every money value is integer pence and every order is GBP. Row checks enforce
line arithmetic, free delivery, the once-per-order floor charge and exclusion
of assembly from `order_payment_total_pence`. Deferred constraint triggers
reconcile base and product-unit adjustments, independent add-ons, line totals,
header merchandise totals and assembly rows at transaction commit. Product-unit
adjustment quantities must equal the parent product quantity. Adjustment
identity uses `UNIQUE NULLS NOT DISTINCT`, so the same source cannot be stored
twice even when its option-value identifier is null. The order payment
requirement must equal the value derived from all item COD snapshots. These
checks permit header-first inserts but reject missing children and partial or
inconsistent snapshots.

After successful deferred validation, the database sets `snapshot_locked`.
Customer, address, product, configuration, adjustment, assembly and financial
snapshot data cannot then be changed, deleted or appended—even by a future
privileged persistence path. Status remains mutable only through the constrained
workflow; payment state remains an operational field for later collection or
gateway integration. Status history is append-only.

## Customer reference

The database default generates `BF-XXXX-XXXX-XXXX-XXXX`, where each `X` is an
uppercase hexadecimal digit from database-generated UUID randomness (64 random
bits in total). The format is readable over phone/email, searchable, and does
not reveal the internal UUID or a sequence. `orders_order_reference_key`
guarantees uniqueness. A future transaction adapter must retry the complete
transaction on the extremely unlikely order-reference unique violation; it
must not change or partially reuse an order.

## Security and authorization

All six tables have RLS enabled. `public`, `anon` and `authenticated` first
lose all table privileges. Only `SELECT` is returned to `authenticated`, and
each read policy requires `is_delivery_zone_owner()`. Consequently:

- anonymous callers have no direct read or write capability;
- signed-in non-owners receive no rows and have no writes;
- the allowlisted owner can read the order ledger for the future dashboard;
- no API role can insert, update or delete an order in Phase 6A.

Trigger-only `SECURITY DEFINER` functions use `search_path = ''`, schema-qualify
all sensitive objects and have execution revoked from public API roles. There
is no public order RPC, Route Handler, Server Action or service-role credential
in this phase. Customer data is absent from logs, idempotency metadata and the
minimal confirmation DTO. Card data has no column anywhere in the schema.

## Future Phase 6B transaction

`prepareServerOrderTransaction` is server-only and prepares rather than
persists. It reloads and validates the current catalogue, rechecks availability
and configurations, makes a fresh delivery decision, recalculates floor and
assembly charges, and builds snapshots only from the authoritative result.
Advance-payment baskets and an `online` method fail closed because no gateway
exists.

The future persistence adapter must implement the single
`AtomicOrderRepository.createAtomically` method and perform one database
transaction:

1. Parse the request and require a client-generated UUIDv4 idempotency key.
2. Apply a distributed/server-edge rate limit in addition to idempotency.
3. Run `prepareServerOrderTransaction` immediately before persistence.
4. Look up the SHA-256 idempotency-key hash. For the same salted request
   fingerprint, return the existing minimal confirmation; for a different
   fingerprint, return a conflict.
5. Insert the order, items, configurations, adjustments and assembly rows in
   one transaction. Let deferred snapshot constraints validate the aggregate.
6. On a concurrent idempotency unique violation, reread and apply the same
   fingerprint rule. On an order-reference collision, retry the entire
   transaction with a fresh database default.
7. Commit before returning only reference, status, website-payment total and
   separate assembly total.

The server-to-database transaction mechanism remains a Phase 6B decision. The
current publishable-key Supabase client cannot provide a trusted multi-table
guest transaction. Use either a server-only direct PostgreSQL transaction or a
carefully audited function executable only by a server-held privileged role.
Do not grant a creation RPC to `anon`, do not place a privileged key in any
`NEXT_PUBLIC_` variable, and do not copy the TypeScript pricing rules into SQL.

## Status model

Valid changes are:

- `new` to `confirmed` or `cancelled`;
- `confirmed` to `delivered` or `cancelled`;
- no transition out of `delivered` or `cancelled`.

The database trigger enforces this now. Phase 6C should add only a
column-limited status update path, reauthorize the owner at the mutation and
database layers, and rely on the audit trigger. It must not grant general order
updates or automatically mark delivery complete.

## Tests

`tests/orders-foundation.test.mjs` contains static SQL/security contract tests
and executable application unit tests. Existing basket, pricing, checkout and
delivery tests remain the regression coverage for the reused engines.

`supabase/tests/orders_phase6a_runtime.sql` is a separate PostgreSQL runtime
check for RLS flags/privileges, fixed-path trigger functions, nullable and
non-null adjustment deduplication, generated references, idempotency, financial
reconciliation, COD consistency, snapshot locking, immutability and status
transitions. It creates rollback-only rows and must run only in a disposable
local or staging database. It was not executed during Phase 6A because no local
Supabase CLI/configuration or disposable PostgreSQL instance is available in
this workspace; it must never be run against production.

## Manual migration steps for later

Do these only after review and approval, in a maintenance window:

1. Back up the Supabase project and confirm migrations through
   `202610130002_expand_uk_postcode_syntax.sql` are already recorded.
2. Apply `202610130003_orders_foundation.sql` to a disposable local or staging
   project first. Do not edit or re-run an older migration.
3. In that non-production database, run
   `supabase/tests/orders_phase6a_runtime.sql`; confirm it completes and rolls
   back. Run the application typecheck, lint, full test suite and production
   build against the reviewed source.
4. Inspect table privileges and RLS in Supabase Dashboard. Confirm `anon` has
   no privileges, `authenticated` has SELECT only, and a non-owner session sees
   zero order rows.
5. Apply exactly `202610130003_orders_foundation.sql` to production using the
   team's normal Supabase migration workflow (Dashboard SQL editor or the
   linked CLI after a reviewed dry run). Do not run the runtime fixture script
   in production.
6. Verify the migration is recorded, the six tables are empty, RLS is enabled,
   and the existing owner and delivery-zone pages still work. Do not insert a
   test order.
7. Regenerate Supabase database types and compare them with
   `src/types/database.ts` before any Phase 6B deployment.

## Readiness and unresolved decisions

The schema, immutable snapshot builder, minimal confirmation DTO, duplicate
request metadata and atomic repository boundary are ready for Phase 6B. The
following remain intentionally unresolved or disabled:

- choose and security-review the privileged server transaction mechanism;
- provision a distributed rate limiter for order submissions;
- integrate and verify an advance-payment gateway before permitting any
  advance-payment order;
- decide whether a later customer account portal is required (Phase 6A exposes
  orders only to the owner);
- email sending and the owner order dashboard are not implemented.
