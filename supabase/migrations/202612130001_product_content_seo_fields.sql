-- Additive migration adding dedicated dimensions, social OG overrides,
-- and per-product robots directive control to public.products.

begin;

alter table public.products
  add column if not exists dimensions text null,
  add column if not exists og_title text null,
  add column if not exists og_description text null,
  add column if not exists robots_directive text not null default 'index,follow';

alter table public.products
  drop constraint if exists products_robots_directive_check;

alter table public.products
  add constraint products_robots_directive_check
    check (robots_directive in ('index,follow', 'noindex,follow'));

commit;
