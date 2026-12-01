-- =====================================================================
-- Amara — Phase 0.5 Hardening, PART A
-- Safe to run while the CURRENT website is live: nothing here breaks
-- the existing booking form or admin panel.
--
-- What it does:
--   1. Locks photo storage writes (upload/replace/delete) to logged-in admin.
--   2. Adds a 5 MB / images-only limit on the bucket (server-enforced).
--   3. Adds an index for looking up bookings by phone.
--   4. Adds create_booking(): one safe, atomic server-side function that
--      validates + normalises the phone, saves the booking, updates the
--      customer and increments total_bookings.
--
-- Run in: Supabase -> SQL Editor. Run the whole file once.
-- Rollback: 20261111000100_hardening_part_a_ROLLBACK.sql
-- =====================================================================

begin;

-- ---------------------------------------------------------------------
-- 1. Storage: only authenticated users may upload / replace / delete.
--    Public read stays exactly as it is (website images keep working).
-- ---------------------------------------------------------------------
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

-- ---------------------------------------------------------------------
-- 2. Bucket limits: same 5 MB / image-only rule the admin UI already
--    applies, now enforced by Supabase too.
-- ---------------------------------------------------------------------
update storage.buckets
set file_size_limit   = 5242880,
    allowed_mime_types = array['image/*']
where id = 'amara-beauty-parlour';

-- ---------------------------------------------------------------------
-- 3. Index for phone lookups and the per-phone spam limit below.
-- ---------------------------------------------------------------------
create index if not exists bookings_phone_created_at_idx
  on public.bookings (phone, created_at desc);

-- ---------------------------------------------------------------------
-- 4. create_booking(): replaces the browser's direct insert + upsert.
--    Runs with the function owner's rights (SECURITY DEFINER) so the
--    public no longer needs INSERT/UPDATE access to the tables
--    (that access is removed in PART B, after the new code is live).
-- ---------------------------------------------------------------------
create or replace function public.create_booking(
  p_name    text,
  p_phone   text,
  p_service text,
  p_date    text,
  p_email   text default null,
  p_time    text default null,
  p_message text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name    text := nullif(btrim(p_name), '');
  v_service text := nullif(btrim(p_service), '');
  v_email   text := nullif(lower(btrim(p_email)), '');
  v_time    text := nullif(btrim(p_time), '');
  v_message text := nullif(btrim(p_message), '');
  v_digits  text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
  v_phone   text;
  v_date    date;
  v_today   date := (now() at time zone 'Asia/Kolkata')::date;
  v_recent  int;
  v_id      uuid;
begin
  -- Name
  if v_name is null or length(v_name) > 100 then
    raise exception 'invalid_name';
  end if;

  -- Phone -> always stored as +91XXXXXXXXXX
  if length(v_digits) = 12 and left(v_digits, 2) = '91' then
    v_digits := right(v_digits, 10);
  elsif length(v_digits) = 11 and left(v_digits, 1) = '0' then
    v_digits := right(v_digits, 10);
  end if;
  if v_digits !~ '^[6-9][0-9]{9}$' then
    raise exception 'invalid_phone';
  end if;
  v_phone := '+91' || v_digits;

  -- Service
  if v_service is null or length(v_service) > 150 then
    raise exception 'invalid_service';
  end if;

  -- Date: YYYY-MM-DD, today (IST) up to one year ahead
  if p_date is null or p_date !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then
    raise exception 'invalid_date';
  end if;
  begin
    v_date := p_date::date;
  exception when others then
    raise exception 'invalid_date';
  end;
  if v_date < v_today or v_date > v_today + 365 then
    raise exception 'invalid_date';
  end if;

  -- Optional fields
  if v_email is not null
     and (length(v_email) > 254 or v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$') then
    raise exception 'invalid_email';
  end if;
  if v_time is not null and length(v_time) > 20 then
    raise exception 'invalid_time';
  end if;
  if v_message is not null and length(v_message) > 1000 then
    raise exception 'invalid_message';
  end if;

  -- Simple spam guard: max 5 bookings per phone per 24 hours
  select count(*) into v_recent
  from public.bookings
  where phone = v_phone and created_at > now() - interval '24 hours';
  if v_recent >= 5 then
    raise exception 'too_many_bookings';
  end if;

  -- Save booking
  insert into public.bookings (name, phone, email, service, date, time, message, status)
  values (v_name, v_phone, v_email, v_service, p_date, v_time, v_message, 'pending')
  returning id into v_id;

  -- Create or update the customer, and count the booking (atomic).
  -- An existing customer's name is NOT overwritten from the public form,
  -- so nobody can rename another person's record by typing their number.
  -- The owner can still edit names in /admin.
  insert into public.customers
    (id, name, phone, email, total_bookings, first_booking, last_booking, last_service)
  values
    (v_phone, v_name, v_phone, v_email, 1, now(), now(), v_service)
  on conflict (id) do update
    set total_bookings = coalesce(public.customers.total_bookings, 0) + 1,
        last_booking   = now(),
        last_service   = excluded.last_service,
        email          = coalesce(public.customers.email, excluded.email);

  return v_id;
end;
$$;

revoke all on function public.create_booking(text, text, text, text, text, text, text) from public;
grant execute on function public.create_booking(text, text, text, text, text, text, text) to anon, authenticated;

commit;
