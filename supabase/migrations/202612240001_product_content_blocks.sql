-- Additive migration adding reusable JSONB product content sections (`content_blocks`)
-- to `public.products` while leaving legacy `key_features`, `confirmed_specs`,
-- and `dimensions` untouched for full backward compatibility.

begin;

alter table public.products
  add column if not exists content_blocks jsonb null;

alter table public.products
  drop constraint if exists products_content_blocks_array_check;

alter table public.products
  add constraint products_content_blocks_array_check
    check (content_blocks is null or jsonb_typeof(content_blocks) = 'array');

commit;
