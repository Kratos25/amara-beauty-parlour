-- Rollback for Phase 1c (counter billing).
--
-- ⚠ This PERMANENTLY DELETES ALL BILLS (visits, items, payments).
--   Export them first: Supabase -> Table Editor -> visits / visit_items /
--   visit_payments -> Export to CSV.
--
-- If bills exist, this script stops. To confirm you really want to delete
-- them, remove the two dashes at the start of the next line, then run.
-- select set_config('amara.confirm_delete_bills', 'yes', false);

begin;

do $$
begin
  if to_regclass('public.visits') is not null
     and exists (select 1 from public.visits)
     and coalesce(current_setting('amara.confirm_delete_bills', true), '') <> 'yes' then
    raise exception
      'Bills exist. Export them, then uncomment the confirm line at the top of this file to delete them.';
  end if;
end $$;

drop view if exists public.customer_overview;

drop function if exists public.void_bill(uuid, text);
drop function if exists public.counter_recent_bills();
drop function if exists public.create_bill(uuid, uuid, jsonb, jsonb, text);
drop function if exists public.counter_add_customer(text, text);
drop function if exists public.counter_search_customers(text);
drop function if exists public.counter_staff_list();

drop table if exists public.visit_payments;
drop table if exists public.visit_items;
drop table if exists public.visits;

drop function if exists public.mask_phone(text);
drop function if exists public.normalize_in_phone(text);

drop index if exists public.customers_ref_key;
alter table public.customers drop column if exists ref;

-- Walk-in customers created at the counter are kept.
commit;
