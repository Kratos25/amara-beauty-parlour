-- =====================================================================
-- Amara — Phase 1a: Owner / Staff roles
--
-- What it does:
--   1. Creates staff_profiles: one row per login, role 'owner' or 'staff'.
--   2. Registers the EXISTING admin login as the owner.
--   3. Adds is_owner() / is_staff_member() helper checks.
--   4. Changes the old "any logged-in user = full access" rules to
--      OWNER ONLY on bookings, customers, gallery, testimonials,
--      before_after and photo storage.
--   5. Adds audit_logs (append-only record of admin actions).
--
-- Safe while the current site is live: the public website, the booking
-- form (create_booking) and your owner login keep working unchanged.
--
-- Run in: Supabase -> SQL Editor. Run the whole file once.
-- Rollback: 20261202000100_roles_owner_staff_ROLLBACK.sql
-- =====================================================================

begin;

-- ---------------------------------------------------------------------
-- 1. staff_profiles
-- ---------------------------------------------------------------------
create table if not exists public.staff_profiles (
  user_id      uuid primary key references auth.users (id) on delete cascade,
  username     text not null unique
               check (username ~ '^[a-z0-9][a-z0-9._-]{1,29}$'),
  display_name text not null
               check (length(btrim(display_name)) between 1 and 60),
  role         text not null check (role in ('owner', 'staff')),
  active       boolean not null default true,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

alter table public.staff_profiles enable row level security;

-- Logins and profiles are created/changed only by the server
-- (service role), never directly from the browser.
revoke insert, update, delete, truncate on public.staff_profiles from anon, authenticated;

-- ---------------------------------------------------------------------
-- 2. Register the existing admin login as the owner.
--    Only runs when no owner exists yet, and only if there is exactly
--    one login, so it can never promote the wrong account.
-- ---------------------------------------------------------------------
do $$
declare
  v_users int;
begin
  if not exists (select 1 from public.staff_profiles where role = 'owner') then
    select count(*) into v_users from auth.users;
    if v_users <> 1 then
      raise exception
        'Expected exactly 1 login (the owner) in Authentication -> Users, found %. Nothing was changed.',
        v_users;
    end if;
    insert into public.staff_profiles (user_id, username, display_name, role)
    select id, 'owner', 'Owner', 'owner' from auth.users;
  end if;
end $$;

-- ---------------------------------------------------------------------
-- 3. Role checks (used by security rules and functions)
-- ---------------------------------------------------------------------
create or replace function public.is_owner()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.staff_profiles
    where user_id = auth.uid() and role = 'owner' and active
  );
$$;

create or replace function public.is_staff_member()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.staff_profiles
    where user_id = auth.uid() and active
  );
$$;

revoke all on function public.is_owner()        from public;
revoke all on function public.is_staff_member() from public;
grant execute on function public.is_owner()        to anon, authenticated;
grant execute on function public.is_staff_member() to anon, authenticated;

-- Each person can read their own profile; the owner can read all.
drop policy if exists "Read own or owner reads all" on public.staff_profiles;
create policy "Read own or owner reads all" on public.staff_profiles
  for select to authenticated
  using (user_id = auth.uid() or public.is_owner());

-- ---------------------------------------------------------------------
-- 4. Existing tables: "any logged-in user" -> "owner only".
--    Public read policies and create_booking() are unchanged.
-- ---------------------------------------------------------------------
drop policy if exists "Auth all bookings"     on public.bookings;
drop policy if exists "Auth all customers"    on public.customers;
drop policy if exists "Auth all gallery"      on public.gallery;
drop policy if exists "Auth all testimonials" on public.testimonials;
drop policy if exists "Auth all before_after" on public.before_after;

drop policy if exists "Owner all bookings"     on public.bookings;
drop policy if exists "Owner all customers"    on public.customers;
drop policy if exists "Owner all gallery"      on public.gallery;
drop policy if exists "Owner all testimonials" on public.testimonials;
drop policy if exists "Owner all before_after" on public.before_after;

create policy "Owner all bookings" on public.bookings
  for all to authenticated using (public.is_owner()) with check (public.is_owner());
create policy "Owner all customers" on public.customers
  for all to authenticated using (public.is_owner()) with check (public.is_owner());
create policy "Owner all gallery" on public.gallery
  for all to authenticated using (public.is_owner()) with check (public.is_owner());
create policy "Owner all testimonials" on public.testimonials
  for all to authenticated using (public.is_owner()) with check (public.is_owner());
create policy "Owner all before_after" on public.before_after
  for all to authenticated using (public.is_owner()) with check (public.is_owner());

-- Photo storage: upload / replace / delete = owner only. Public read unchanged.
drop policy if exists "Auth upload" on storage.objects;
drop policy if exists "Auth update" on storage.objects;
drop policy if exists "Auth delete" on storage.objects;

create policy "Auth upload" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'amara-beauty-parlour' and public.is_owner());

create policy "Auth update" on storage.objects
  for update to authenticated
  using (bucket_id = 'amara-beauty-parlour' and public.is_owner())
  with check (bucket_id = 'amara-beauty-parlour' and public.is_owner());

create policy "Auth delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'amara-beauty-parlour' and public.is_owner());

-- ---------------------------------------------------------------------
-- 5. audit_logs — append-only. Written by the server, read by owner.
-- ---------------------------------------------------------------------
create table if not exists public.audit_logs (
  id          bigint generated always as identity primary key,
  actor_id    uuid references auth.users (id) on delete set null,
  action      text not null,
  entity_type text not null,
  entity_id   text,
  details     jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now()
);

create index if not exists audit_logs_created_at_idx on public.audit_logs (created_at desc);

alter table public.audit_logs enable row level security;
revoke insert, update, delete, truncate on public.audit_logs from anon, authenticated;

drop policy if exists "Owner reads audit logs" on public.audit_logs;
create policy "Owner reads audit logs" on public.audit_logs
  for select to authenticated using (public.is_owner());

-- Final safety check: there must be an active owner, or nobody could
-- manage the site after this migration.
do $$
begin
  if not exists (select 1 from public.staff_profiles where role = 'owner' and active) then
    raise exception 'No active owner after migration. Rolled back.';
  end if;
end $$;

commit;

-- Check after running (should return 1 row: owner | owner | true):
-- select username, role, active from public.staff_profiles;
