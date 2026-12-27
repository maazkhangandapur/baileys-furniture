begin;

alter table public.delivery_zone_rules
  drop constraint delivery_zone_rules_match_type_check,
  add constraint delivery_zone_rules_match_type_check
    check (match_type in ('area', 'outward', 'sector', 'full_postcode'));

alter table public.delivery_zone_rules
  drop constraint delivery_zone_rules_normalized_pattern_check,
  add constraint delivery_zone_rules_normalized_pattern_check
    check (
      normalized_pattern = upper(normalized_pattern)
      and normalized_pattern !~ '[[:space:]]'
      and (
        (match_type = 'area' and normalized_pattern ~ '^(GIR|[A-PR-UWYZ][A-HK-Y]?)$')
        or (match_type = 'outward' and normalized_pattern ~ '^(GIR|[A-PR-UWYZ][A-HK-Y]?[0-9][0-9A-HJKSTUW]?)$')
        or (match_type = 'sector' and normalized_pattern ~ '^(GIR0|[A-PR-UWYZ][A-HK-Y]?[0-9][0-9A-HJKSTUW]?[0-9])$')
        or (match_type = 'full_postcode' and normalized_pattern ~ '^(GIR0AA|[A-PR-UWYZ][A-HK-Y]?[0-9][0-9A-HJKSTUW]?[0-9][ABD-HJLNP-UW-Z]{2})$')
      )
    );

create or replace function public.check_delivery_postcode(p_normalized_postcode text)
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
            (matching_rule.match_type = 'area'
              and matching_rule.normalized_pattern = substring(p_normalized_postcode from '^([A-Z]+)'))
            or (matching_rule.match_type = 'outward'
              and matching_rule.normalized_pattern = left(p_normalized_postcode, length(p_normalized_postcode) - 3))
            or (matching_rule.match_type = 'sector'
              and matching_rule.normalized_pattern = left(p_normalized_postcode, length(p_normalized_postcode) - 2))
            or (matching_rule.match_type = 'full_postcode'
              and matching_rule.normalized_pattern = p_normalized_postcode)
          )
        order by
          case matching_rule.match_type
            when 'full_postcode' then 4
            when 'sector' then 3
            when 'outward' then 2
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

commit;
