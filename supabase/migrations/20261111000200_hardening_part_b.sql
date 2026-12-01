-- =====================================================================
-- Amara — Phase 0.5 Hardening, PART B
-- Run ONLY AFTER the updated Booking.tsx (which calls create_booking)
-- is live on Vercel and a test booking has succeeded.
-- Running this before the new code is deployed will break the old form.
--
-- What it does:
--   1. Removes the public's direct INSERT on bookings and
--      INSERT/UPDATE on customers (the website now goes through
--      create_booking() instead).
--   2. Repairs existing data: normalises old phone numbers to
--      +91XXXXXXXXXX, creates any missing customer rows, and
--      recalculates total_bookings / first & last booking dates.
--
-- Rollback: 20261111000200_hardening_part_b_ROLLBACK.sql
-- =====================================================================

begin;

-- 1. Close direct public writes
drop policy if exists "Public insert bookings"  on public.bookings;
drop policy if exists "Public upsert customers" on public.customers;
drop policy if exists "Public update customers" on public.customers;

-- 2a. Normalise phone numbers on existing bookings
update public.bookings
set phone = '+91' || right(regexp_replace(phone, '\D', '', 'g'), 10)
where phone !~ '^\+91[6-9][0-9]{9}$'
  and right(regexp_replace(phone, '\D', '', 'g'), 10) ~ '^[6-9][0-9]{9}$';

-- 2b. Create customer rows for bookings that have none (newest name wins)
insert into public.customers
  (id, name, phone, email, total_bookings, first_booking, last_booking, last_service)
select distinct on (b.phone)
  b.phone, b.name, b.phone, nullif(b.email, ''), 0, b.created_at, b.created_at, b.service
from public.bookings b
where b.phone ~ '^\+91[6-9][0-9]{9}$'
  and not exists (select 1 from public.customers c where c.id = b.phone)
order by b.phone, b.created_at desc;

-- 2c. Recalculate counts and dates from the real bookings
update public.customers c
set total_bookings = s.n,
    first_booking  = s.first_at,
    last_booking   = s.last_at
from (
  select phone, count(*) as n, min(created_at) as first_at, max(created_at) as last_at
  from public.bookings
  group by phone
) s
where s.phone = c.id;

commit;

-- After running, re-check (should both return 0):
-- select count(*) from public.bookings b where not exists (select 1 from public.customers c where c.id = b.phone);
-- select count(*) from public.customers c where c.total_bookings <> (select count(*) from public.bookings b where b.phone = c.id);
