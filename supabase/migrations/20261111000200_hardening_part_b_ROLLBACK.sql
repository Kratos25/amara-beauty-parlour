-- Rollback for PART B: restores the public write policies so the OLD
-- Booking.tsx works again (e.g. if you revert the website deploy).
-- The data repair (normalised phones, recalculated counts) is a
-- correction and is intentionally not reversed.
begin;

create policy "Public insert bookings" on public.bookings
  for insert with check (true);
create policy "Public upsert customers" on public.customers
  for insert with check (true);
create policy "Public update customers" on public.customers
  for update using (true);

commit;
