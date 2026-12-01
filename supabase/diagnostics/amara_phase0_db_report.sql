-- Amara — Phase 0 database report (READ-ONLY)
-- Paste into Supabase → SQL Editor → Run.
-- It only reads data. It returns ONE cell called "report" (JSON).
-- Copy that cell and paste it into the chat.
-- No names, phone numbers or emails are included, only counts and formats.

select json_build_object(

  'postgres_version', version(),

  'columns', (
    select json_agg(json_build_object(
      't', table_name, 'c', column_name, 'type', data_type,
      'nullable', is_nullable, 'default', column_default)
      order by table_name, ordinal_position)
    from information_schema.columns
    where table_schema = 'public'),

  'constraints', (
    select json_agg(json_build_object(
      't', conrelid::regclass::text, 'name', conname, 'def', pg_get_constraintdef(oid)))
    from pg_constraint
    where connamespace = 'public'::regnamespace),

  'indexes', (
    select json_agg(json_build_object('t', tablename, 'def', indexdef))
    from pg_indexes
    where schemaname = 'public'),

  'functions', (
    select json_agg(json_build_object(
      'name', p.proname,
      'args', pg_get_function_identity_arguments(p.oid),
      'security_definer', p.prosecdef,
      'def', pg_get_functiondef(p.oid)))
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prokind = 'f'),

  'triggers', (
    select json_agg(json_build_object(
      't', event_object_table, 'name', trigger_name,
      'timing', action_timing, 'event', event_manipulation, 'action', action_statement))
    from information_schema.triggers
    where trigger_schema = 'public'),

  'extensions', (
    select json_agg(json_build_object('name', extname, 'version', extversion))
    from pg_extension),

  'rls', (
    select json_agg(json_build_object(
      't', relname, 'enabled', relrowsecurity, 'forced', relforcerowsecurity))
    from pg_class
    where relnamespace = 'public'::regnamespace and relkind = 'r'),

  'policies', (
    select json_agg(json_build_object(
      'schema', schemaname, 't', tablename, 'name', policyname,
      'cmd', cmd, 'roles', roles, 'using', qual, 'check', with_check)
      order by schemaname, tablename, policyname)
    from pg_policies
    where schemaname in ('public', 'storage')),

  'grants', (
    select json_agg(g order by g->>'t', g->>'role')
    from (
      select json_build_object(
        't', table_name, 'role', grantee,
        'privileges', string_agg(privilege_type, ',' order by privilege_type)) as g
      from information_schema.role_table_grants
      where table_schema = 'public' and grantee in ('anon', 'authenticated')
      group by table_name, grantee
    ) x),

  'buckets', (
    select json_agg(json_build_object(
      'id', id, 'public', public,
      'size_limit', file_size_limit, 'mime', allowed_mime_types))
    from storage.buckets),

  'auth_users', (
    select json_build_object(
      'total', count(*),
      'email_confirmed', count(*) filter (where email_confirmed_at is not null),
      'first_created', min(created_at),
      'last_created', max(created_at))
    from auth.users),

  'row_counts', json_build_object(
    'bookings',     (select count(*) from public.bookings),
    'customers',    (select count(*) from public.customers),
    'gallery',      (select count(*) from public.gallery),
    'testimonials', (select count(*) from public.testimonials),
    'before_after', (select count(*) from public.before_after)),

  'phone_formats', (
    select json_agg(json_build_object('format', fmt, 'count', n) order by n desc)
    from (
      select case
               when id ~ '^\+91\d{10}$'         then '+91XXXXXXXXXX'
               when id ~ '^91\d{10}$'           then '91XXXXXXXXXX'
               when id ~ '^\d{10}$'             then '10 digits'
               when id ~ '^\+91 ?\d{5} ?\d{5}$' then '+91 with spaces'
               else 'other'
             end as fmt,
             count(*) as n
      from public.customers
      group by 1
    ) f),

  'duplicate_customer_groups', (
    select count(*)
    from (
      select right(regexp_replace(id, '\D', '', 'g'), 10)
      from public.customers
      group by 1
      having count(*) > 1
    ) d),

  'booking_status', (
    select json_agg(json_build_object('status', status, 'count', n) order by n desc)
    from (select status, count(*) as n from public.bookings group by 1) s),

  'booking_services_top40', (
    select json_agg(json_build_object('service', service, 'count', n) order by n desc)
    from (
      select service, count(*) as n
      from public.bookings
      group by 1
      order by 2 desc
      limit 40
    ) s),

  'booking_date_time_samples', (
    select json_agg(json_build_object('date', date, 'time', time))
    from (
      select date, time
      from public.bookings
      order by created_at desc
      limit 5
    ) s),

  'customers_with_wrong_total', (
    select count(*)
    from public.customers c
    where c.total_bookings <> (
      select count(*) from public.bookings b where b.phone = c.phone)),

  'orphan_bookings', (
    select count(*)
    from public.bookings b
    where not exists (select 1 from public.customers c where c.id = b.phone))

) as report;
