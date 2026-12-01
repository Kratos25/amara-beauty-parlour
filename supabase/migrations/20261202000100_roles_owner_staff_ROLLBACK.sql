-- Rollback for Phase 1a (roles).
-- Restores "any logged-in user = full admin access" (the Phase 0.5 state).
--
-- IMPORTANT: because the old rules give EVERY login full access, this
-- rollback refuses to run while staff logins exist. Delete the staff
-- users first in Supabase -> Authentication -> Users, then run this.
-- The audit log is removed by this rollback.
begin;

do $$
begin
  if exists (
    select 1 from auth.users u
    where not exists (
      select 1 from public.staff_profiles p
      where p.user_id = u.id and p.role = 'owner'
    )
  ) then
    raise exception
      'Staff logins still exist. Delete them in Authentication -> Users first; otherwise they would get full admin access.';
  end if;
end $$;

drop policy if exists "Owner all bookings"     on public.bookings;
drop policy if exists "Owner all customers"    on public.customers;
drop policy if exists "Owner all gallery"      on public.gallery;
drop policy if exists "Owner all testimonials" on public.testimonials;
drop policy if exists "Owner all before_after" on public.before_after;

create policy "Auth all bookings"     on public.bookings     for all using (auth.role() = 'authenticated');
create policy "Auth all customers"    on public.customers    for all using (auth.role() = 'authenticated');
create policy "Auth all gallery"      on public.gallery      for all using (auth.role() = 'authenticated');
create policy "Auth all testimonials" on public.testimonials for all using (auth.role() = 'authenticated');
create policy "Auth all before_after" on public.before_after for all using (auth.role() = 'authenticated');

drop policy if exists "Auth upload" on storage.objects;
drop policy if exists "Auth update" on storage.objects;
drop policy if exists "Auth delete" on storage.objects;

create policy "Auth upload" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'amara-beauty-parlour');
create policy "Auth update" on storage.objects
  for update to authenticated
  using (bucket_id = 'amara-beauty-parlour')
  with check (bucket_id = 'amara-beauty-parlour');
create policy "Auth delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'amara-beauty-parlour');

drop table if exists public.audit_logs;
drop policy if exists "Read own or owner reads all" on public.staff_profiles;
drop function if exists public.is_staff_member();
drop function if exists public.is_owner();
drop table if exists public.staff_profiles;

commit;
