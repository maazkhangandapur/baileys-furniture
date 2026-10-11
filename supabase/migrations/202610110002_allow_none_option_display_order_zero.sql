begin;

alter table public.product_options
  drop constraint product_options_display_order_check;

alter table public.product_options
  add constraint product_options_display_order_check check (
    (option_kind = 'NONE' and display_order = 0)
    or (option_kind <> 'NONE' and display_order > 0)
  );

commit;
