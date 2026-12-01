-- =====================================================================
-- Amara — Phase 1b: Services & Products catalogue
--
-- What it does:
--   1. Creates catalog_items: every service and beauty product the salon
--      sells, with a category and an OPTIONAL usual price.
--   2. Staff (and owner) can read active items, for the Counter.
--      Only the owner can add, edit, hide or delete items.
--   3. Every change is written to audit_logs automatically
--      (including old and new price).
--   4. Seeds the 12 services from the website booking form, plus
--      Eyebrow Threading and Hair Wash (used by Scratch & Win later).
--
-- Nothing existing is changed. The website booking form is unchanged.
-- Requires Phase 1a (staff_profiles, is_owner, audit_logs).
-- Rollback: 20261202000200_catalog_ROLLBACK.sql
-- =====================================================================

begin;

do $$
begin
  if to_regprocedure('public.is_owner()') is null then
    raise exception 'Run the Phase 1a roles migration first.';
  end if;
end $$;

create table if not exists public.catalog_items (
  id          uuid primary key default gen_random_uuid(),
  kind        text not null check (kind in ('service', 'product')),
  name        text not null check (length(btrim(name)) between 1 and 80),
  category    text not null check (length(btrim(category)) between 1 and 40),
  usual_price numeric(10, 2) check (usual_price is null or (usual_price >= 0 and usual_price <= 1000000)),
  active      boolean not null default true,
  sort_order  int not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- No two services (or two products) with the same name, ignoring case/spaces.
create unique index if not exists catalog_items_kind_name_key
  on public.catalog_items (kind, lower(btrim(name)));
create index if not exists catalog_items_kind_active_idx
  on public.catalog_items (kind, active, category, sort_order);

-- Keep updated_at current and tidy names.
create or replace function public.catalog_items_before_write()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.name     := btrim(regexp_replace(new.name, '\s+', ' ', 'g'));
  new.category := btrim(regexp_replace(new.category, '\s+', ' ', 'g'));
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists catalog_items_before_write on public.catalog_items;
create trigger catalog_items_before_write
  before insert or update on public.catalog_items
  for each row execute function public.catalog_items_before_write();

-- Audit every change (who, what, old/new values).
create or replace function public.catalog_items_audit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.audit_logs (actor_id, action, entity_type, entity_id, details)
  values (
    auth.uid(),
    'catalog.' || lower(tg_op),
    'catalog_item',
    coalesce(new.id, old.id)::text,
    case tg_op
      when 'INSERT' then jsonb_build_object('new', to_jsonb(new))
      when 'DELETE' then jsonb_build_object('old', to_jsonb(old))
      else jsonb_build_object('old', to_jsonb(old), 'new', to_jsonb(new))
    end
  );
  return coalesce(new, old);
end;
$$;

drop trigger if exists catalog_items_audit on public.catalog_items;
create trigger catalog_items_audit
  after insert or update or delete on public.catalog_items
  for each row execute function public.catalog_items_audit();

-- Security rules
alter table public.catalog_items enable row level security;
revoke truncate on public.catalog_items from anon, authenticated;

drop policy if exists "Staff read catalogue"   on public.catalog_items;
drop policy if exists "Owner insert catalogue" on public.catalog_items;
drop policy if exists "Owner update catalogue" on public.catalog_items;
drop policy if exists "Owner delete catalogue" on public.catalog_items;

-- Owner sees everything; staff see only active items.
create policy "Staff read catalogue" on public.catalog_items
  for select to authenticated
  using (public.is_owner() or (active and public.is_staff_member()));

create policy "Owner insert catalogue" on public.catalog_items
  for insert to authenticated with check (public.is_owner());
create policy "Owner update catalogue" on public.catalog_items
  for update to authenticated using (public.is_owner()) with check (public.is_owner());
create policy "Owner delete catalogue" on public.catalog_items
  for delete to authenticated using (public.is_owner());

-- Seed (skips any that already exist, so safe to re-run)
insert into public.catalog_items (kind, name, category, sort_order)
values
  ('service', 'Hair Cut & Styling',     'Hair Care',          10),
  ('service', 'Keratin Treatment',      'Hair Care',          20),
  ('service', 'Hair Colouring',         'Hair Care',          30),
  ('service', 'Hair Wash',              'Hair Care',          40),
  ('service', 'Hydra Facial',           'Skin & Facials',     10),
  ('service', 'Cleanup & Bleach',       'Skin & Facials',     20),
  ('service', 'Gel Manicure',           'Nail Studio',        10),
  ('service', 'Nail Art & Extensions',  'Nail Studio',        20),
  ('service', 'Bridal Makeup',          'Bridal & Makeup',    10),
  ('service', 'Party Makeup',           'Bridal & Makeup',    20),
  ('service', 'Waxing & Threading',     'Waxing & Threading', 10),
  ('service', 'Eyebrow Threading',      'Waxing & Threading', 20),
  ('service', 'Body Polishing',         'Wellness & Spa',     10),
  ('service', 'Head Massage',           'Wellness & Spa',     20)
on conflict do nothing;

commit;

-- Check after running (expect 14):
-- select count(*) from public.catalog_items;
