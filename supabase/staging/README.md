# Phase 6A disposable staging bootstrap

This directory is only for the separate `baileys-orders-staging` Supabase
project. Nothing here should be run against production.

## Authoritative migration order

Run the existing migration sources without editing them:

1. `../migrations/202610110001_catalogue_foundation.sql`
2. `../migrations/202610110002_allow_none_option_display_order_zero.sql`
3. `../migrations/202610120001_delivery_zone_management.sql`
4. `../migrations/202610130001_full_approved_delivery_areas.sql`
5. `../migrations/202610130002_expand_uk_postcode_syntax.sql`
6. `../migrations/202610130003_orders_foundation.sql`

The first migration creates `public.products`; the third creates
`public.delivery_zone_admins` and `public.is_delivery_zone_owner()`. Those are
the direct Phase 6A dependencies. The second, fourth and fifth migrations are
still part of the canonical project history and must not be skipped in a fresh
project.

The files in `../imports/` are data imports, not schema migrations. Do not run
the 1.2 MB production catalogue import for this database test. The minimal
synthetic product in `phase6a_seed.sql` is sufficient. No delivery-zone rule is
required.

## Staging-only sequence

1. Confirm the Dashboard header says `baileys-orders-staging` and region
   `eu-west-2` before opening the SQL editor.
2. Run migrations 1 through 5 above, one complete file at a time and in order.
3. In Authentication > Users, create a dedicated staging-only email/password
   user. Use a non-person shared test mailbox where possible, generate a unique
   password, keep it in the team's password manager, and never reuse a
   production account or password. Do not insert directly into `auth.users`.
4. Copy `phase6a_seed.sql` into the staging SQL editor, replace the all-zero
   UUID in the editor copy only with that staging user's UUID (not its password
   or token), and run the complete seed file. Leave the repository placeholder
   unchanged. The transaction fails closed unless the prerequisite tables are
   empty and the UUID belongs to this project.
5. Run migration 6, `202610130003_orders_foundation.sql`, as one complete file.
6. Run `phase6a_preflight.sql`. It performs no persistent writes and always
   rolls back.
7. Run `../tests/orders_phase6a_runtime.sql` as one complete batch. Do not run a
   selected fragment. A successful run reaches its final `ROLLBACK`. Test rows,
   temporary functions and transaction-local settings do not persist, although
   PostgreSQL's non-transactional identity sequence can retain harmless gaps.
8. If any script reports an error, run `ROLLBACK;` before reusing the same SQL
   editor connection, preserve the first error, and do not continue to the next
   step until it is understood.

For a command-line run, use a client configured to stop on the first error,
such as `psql --set=ON_ERROR_STOP=1 --file=<file>`, and let it prompt for the
staging database password. Do not put a database URL or password in this
repository, command history, screenshots, or output logs.

Dashboard SQL execution does not create Supabase CLI migration-history entries.
This is acceptable for a disposable validation project, but do not later run
`supabase db push` against it without first reconciling migration history. The
safest lifecycle after validation is to delete the disposable project.

## Phase 6B continuation for the existing disposable project

The current `baileys-orders-staging` project is expected to contain the six
Phase 6A migrations, the persistent `phase6a_seed.sql` rows, no delivery rule,
no product price, and no order. Do not rerun the Phase 6A seed.

Use this exact order:

1. Keep `ORDER_PLACEMENT_ENABLED=false` in every local/deployed environment.
2. Visually confirm the Dashboard project header and region. This manual check
   is operational evidence only; an SQL string cannot cryptographically prove
   which Supabase project the editor is connected to.
3. Run `../migrations/202610140001_cod_order_submission.sql` as one complete
   transaction. Stop on the first error.
4. Copy `phase6b_fixture.sql` into the staging SQL editor. In the editor copy
   only, replace `REPLACE_WITH_BAILEYS_ORDERS_STAGING` with
   `baileys-orders-staging`, then run the complete file. Keep the repository
   placeholder unchanged.
5. Run `../tests/orders_phase6b_runtime.sql` as one complete batch with
   stop-on-error behavior. Its final `ROLLBACK` removes all runtime order,
   limiter, and temporary deny-rule writes. Sequence gaps can remain.
6. Review `phase6b_concurrent_idempotency.md`. Run that manual two-session test
   only after the rollback suite passes. It commits one synthetic staging order;
   use its exact targeted cleanup before considering staging complete.
7. If any step fails, preserve the first error, issue `ROLLBACK;` if the
   session is still in a failed transaction, and do not continue.

`phase6b_fixture.sql` commits exactly four durable changes: it updates the
synthetic BF-C999 product count from one to two, inserts available COD product
BF-P998, inserts its GBP price BF-PR9998, and inserts one enabled full-postcode
ALLOW rule for SW1A1AA. Its temporary confirmation row, prerequisite queries,
postcondition queries, and transaction-local Auth claim do not persist. The
fixture creates no order and explicitly verifies that BF-P999 remains the
out-of-stock Phase 6A synthetic product.
