-- Product images storage bucket and relational gallery metadata.
-- Additive migration: safe to run against existing catalogue databases.

begin;

insert into storage.buckets (
  id,
  name,
  public,
  file_size_limit,
  allowed_mime_types
)
values (
  'product-images',
  'product-images',
  true,
  10485760,
  array['image/jpeg', 'image/png', 'image/webp', 'image/avif']
)
on conflict (id) do nothing;

drop policy if exists product_images_bucket_public_read on storage.objects;
create policy product_images_bucket_public_read
on storage.objects for select
to anon, authenticated
using (bucket_id = 'product-images');

create table if not exists public.product_images (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  storage_path text not null unique,
  public_url text not null,
  alt_text text not null default '',
  sort_order integer not null default 0,
  is_primary boolean not null default false,
  option_value_id uuid null references public.product_option_values(id) on delete set null,
  created_at timestamptz not null default now()
);

create unique index if not exists product_images_one_primary_idx
  on public.product_images (product_id)
  where is_primary = true;

create index if not exists product_images_product_sort_idx
  on public.product_images (product_id, is_primary desc, sort_order asc, created_at asc);

alter table public.product_images enable row level security;

revoke all on table public.product_images from anon, authenticated;
grant select on table public.product_images to anon, authenticated;
grant all on table public.product_images to service_role;

drop policy if exists product_images_public_read on public.product_images;
create policy product_images_public_read
on public.product_images for select
to anon, authenticated
using (true);

commit;
