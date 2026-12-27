begin;

create table public.delivery_zone_admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

comment on table public.delivery_zone_admins is
  'Explicit owner allowlist for delivery-zone administration. Populate manually only after verifying the Supabase Auth user.';

create table public.delivery_zone_rules (
  id uuid primary key default gen_random_uuid(),
  match_type text not null,
  normalized_pattern text not null,
  decision text not null,
  enabled boolean not null default true,
  description text not null,
  notes text,
  created_by uuid not null references auth.users (id) on delete restrict,
  updated_by uuid not null references auth.users (id) on delete restrict,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  constraint delivery_zone_rules_match_type_check
    check (match_type in ('outward', 'sector', 'full_postcode')),
  constraint delivery_zone_rules_decision_check
    check (decision in ('allow', 'deny')),
  constraint delivery_zone_rules_description_check
    check (length(btrim(description)) between 1 and 200),
  constraint delivery_zone_rules_notes_check
    check (notes is null or length(notes) <= 2000),
  constraint delivery_zone_rules_normalized_pattern_check
    check (
      normalized_pattern = upper(normalized_pattern)
      and normalized_pattern !~ '[[:space:]]'
      and (
        (match_type = 'outward' and normalized_pattern ~ '^(GIR|[A-PR-UWYZ][A-HK-Y]?[0-9][0-9A-HJKSTUW]?)$')
        or (match_type = 'sector' and normalized_pattern ~ '^(GIR0|[A-PR-UWYZ][A-HK-Y]?[0-9][0-9A-HJKSTUW]?[0-9])$')
        or (match_type = 'full_postcode' and normalized_pattern ~ '^(GIR0AA|[A-PR-UWYZ][A-HK-Y]?[0-9][0-9A-HJKSTUW]?[0-9][ABD-HJLNP-UW-Z]{2})$')
      )
    )
);

create unique index delivery_zone_rules_unique_decision_pattern
on public.delivery_zone_rules (match_type, normalized_pattern, decision);

create index delivery_zone_rules_active_lookup
on public.delivery_zone_rules (enabled, match_type, normalized_pattern, decision);

comment on table public.delivery_zone_rules is
  'Owner-managed UK postcode delivery rules. No row is seeded by this migration.';
comment on column public.delivery_zone_rules.normalized_pattern is
  'Uppercase compact outward district, sector, or full postcode without whitespace.';

create function public.set_delivery_zone_rule_audit_fields()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.created_by := auth.uid();
    new.created_at := now();
  else
    new.id := old.id;
    new.created_by := old.created_by;
    new.created_at := old.created_at;
  end if;
  new.updated_by := auth.uid();
  new.updated_at := now();
  return new;
end;
$$;

create trigger delivery_zone_rules_set_audit_fields
before insert or update on public.delivery_zone_rules
for each row execute function public.set_delivery_zone_rule_audit_fields();

create function public.is_delivery_zone_owner()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select auth.uid() is not null
    and exists (
      select 1
      from public.delivery_zone_admins as owner
      where owner.user_id = auth.uid()
    );
$$;

create function public.check_delivery_postcode(p_normalized_postcode text)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when p_normalized_postcode is null
      or p_normalized_postcode <> upper(p_normalized_postcode)
      or p_normalized_postcode ~ '[[:space:]]'
      or p_normalized_postcode !~ '^(GIR0AA|[A-PR-UWYZ][A-HK-Y]?[0-9][0-9A-HJKSTUW]?[0-9][ABD-HJLNP-UW-Z]{2})$'
      then 'invalid'
    when not exists (
      select 1
      from public.delivery_zone_rules as configured_rule
      where configured_rule.enabled
    ) then 'unconfigured'
    when coalesce(
      (
        select matching_rule.decision
        from public.delivery_zone_rules as matching_rule
        where matching_rule.enabled
          and (
            (matching_rule.match_type = 'outward'
              and matching_rule.normalized_pattern = left(p_normalized_postcode, length(p_normalized_postcode) - 3))
            or (matching_rule.match_type = 'sector'
              and matching_rule.normalized_pattern = left(p_normalized_postcode, length(p_normalized_postcode) - 2))
            or (matching_rule.match_type = 'full_postcode'
              and matching_rule.normalized_pattern = p_normalized_postcode)
          )
        order by
          case matching_rule.match_type
            when 'full_postcode' then 3
            when 'sector' then 2
            else 1
          end desc,
          case matching_rule.decision when 'deny' then 1 else 0 end desc
        limit 1
      ),
      'deny'
    ) = 'allow' then 'eligible'
    else 'ineligible'
  end;
$$;

alter table public.delivery_zone_admins enable row level security;
alter table public.delivery_zone_rules enable row level security;

revoke all on table public.delivery_zone_admins from public, anon, authenticated;
revoke all on table public.delivery_zone_rules from public, anon, authenticated;
revoke execute on function public.set_delivery_zone_rule_audit_fields() from public, anon, authenticated;
revoke execute on function public.is_delivery_zone_owner() from public, anon;
revoke execute on function public.check_delivery_postcode(text) from public;

grant select on table public.delivery_zone_admins to authenticated;
grant select, delete on table public.delivery_zone_rules to authenticated;
grant insert (
  match_type,
  normalized_pattern,
  decision,
  enabled,
  description,
  notes
) on public.delivery_zone_rules to authenticated;
grant update (
  match_type,
  normalized_pattern,
  decision,
  enabled,
  description,
  notes
) on public.delivery_zone_rules to authenticated;
grant execute on function public.is_delivery_zone_owner() to authenticated;
grant execute on function public.check_delivery_postcode(text) to anon, authenticated;

create policy delivery_zone_admins_self_read
on public.delivery_zone_admins for select
to authenticated
using (user_id = auth.uid());

create policy delivery_zone_rules_owner_read
on public.delivery_zone_rules for select
to authenticated
using (public.is_delivery_zone_owner());

create policy delivery_zone_rules_owner_insert
on public.delivery_zone_rules for insert
to authenticated
with check (public.is_delivery_zone_owner());

create policy delivery_zone_rules_owner_update
on public.delivery_zone_rules for update
to authenticated
using (public.is_delivery_zone_owner())
with check (public.is_delivery_zone_owner());

create policy delivery_zone_rules_owner_delete
on public.delivery_zone_rules for delete
to authenticated
using (public.is_delivery_zone_owner());

commit;
