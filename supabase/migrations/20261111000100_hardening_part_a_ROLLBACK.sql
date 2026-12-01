-- Rollback for PART A. Restores the previous (open) state exactly.
-- Only use this if PART A caused a problem. If PART B was also run,
-- roll back PART B first.
begin;

drop function if exists public.create_booking(text, text, text, text, text, text, text);
drop index if exists public.bookings_phone_created_at_idx;

update storage.buckets
set file_size_limit = null, allowed_mime_types = null
where id = 'amara-beauty-parlour';

drop policy if exists "Auth upload" on storage.objects;
drop policy if exists "Auth update" on storage.objects;
drop policy if exists "Auth delete" on storage.objects;

create policy "Auth upload" on storage.objects
  for insert with check (bucket_id = 'amara-beauty-parlour');
create policy "Auth update" on storage.objects
  for update using (bucket_id = 'amara-beauty-parlour');
create policy "Auth delete" on storage.objects
  for delete using (bucket_id = 'amara-beauty-parlour');

commit;
