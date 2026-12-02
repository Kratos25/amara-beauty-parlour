-- =====================================================================
-- Amara — Phase 1c: Counter billing
--
-- What it does:
--   1. customers.ref  — a random ID so staff can pick a customer without
--      ever seeing the phone number (customers.id IS the phone number).
--   2. visits (bills), visit_items (bill lines), visit_payments (cash/UPI).
--      Nobody can edit or delete these directly. Bills are created only
--      through create_bill(); the owner can only void them with a reason.
--   3. Counter functions for staff (and owner):
--        counter_staff_list, counter_search_customers,
--        counter_add_customer, create_bill, counter_recent_bills
--   4. void_bill() — owner only, reason required, audit-logged.
--   5. customer_overview view — customers + paid visits + total spend
--      (owner only, via the existing security rules).
--
-- Requires Phase 1a (roles) and 1b (catalogue).
-- The website and booking form are unchanged.
-- Rollback: 20261203000100_counter_billing_ROLLBACK.sql
-- =====================================================================

begin;

do $$
begin
  if to_regprocedure('public.is_staff_member()') is null
     or to_regclass('public.catalog_items') is null then
    raise exception 'Run the Phase 1a (roles) and 1b (catalogue) migrations first.';
  end if;
end $$;

-- ---------------------------------------------------------------------
-- 1. Customer reference (opaque ID for the counter)
-- ---------------------------------------------------------------------
alter table public.customers
  add column if not exists ref uuid not null default gen_random_uuid();
create unique index if not exists customers_ref_key on public.customers (ref);

-- ---------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------
-- Any Indian mobile format -> '+91XXXXXXXXXX', or NULL if invalid.
create or replace function public.normalize_in_phone(p_phone text)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  d text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
begin
  if length(d) = 12 and left(d, 2) = '91' then
    d := right(d, 10);
  elsif length(d) = 11 and left(d, 1) = '0' then
    d := right(d, 10);
  end if;
  if d !~ '^[6-9][0-9]{9}$' then
    return null;
  end if;
  return '+91' || d;
end;
$$;

-- '+919876543210' -> '98xxxxx210'
create or replace function public.mask_phone(p_phone text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when length(right(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g'), 10)) = 10
      then left(right(regexp_replace(p_phone, '\D', '', 'g'), 10), 2) || 'xxxxx'
        || right(regexp_replace(p_phone, '\D', '', 'g'), 3)
    else 'xxxxxxxxxx'
  end;
$$;

revoke all on function public.normalize_in_phone(text) from public, anon, authenticated;
revoke all on function public.mask_phone(text)         from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 2. Bills
-- ---------------------------------------------------------------------
create table if not exists public.visits (
  id              uuid primary key default gen_random_uuid(),
  bill_no         bigint generated always as identity (start with 1001) unique,
  client_ref      uuid not null unique,          -- stops double-tap duplicates
  customer_id     text references public.customers (id)
                    on update cascade on delete set null,
  customer_name   text,                          -- snapshot; null = walk-in without number
  subtotal        numeric(12, 2) not null check (subtotal >= 0),
  discount_total  numeric(12, 2) not null default 0 check (discount_total >= 0),
  total           numeric(12, 2) not null check (total >= 0),
  status          text not null default 'completed' check (status in ('completed', 'voided')),
  notes           text check (notes is null or length(notes) <= 300),
  created_by      uuid references public.staff_profiles (user_id) on delete set null,
  created_by_name text not null,
  created_at      timestamptz not null default now(),
  voided_at       timestamptz,
  voided_by       uuid references public.staff_profiles (user_id) on delete set null,
  void_reason     text,
  constraint visits_total_matches check (total = subtotal - discount_total),
  constraint visits_void_consistent check (
    (status = 'voided') = (voided_at is not null and void_reason is not null)
  )
);

create index if not exists visits_created_at_idx          on public.visits (created_at desc);
create index if not exists visits_customer_created_at_idx on public.visits (customer_id, created_at desc);
create index if not exists visits_created_by_created_idx  on public.visits (created_by, created_at desc);

create table if not exists public.visit_items (
  id              uuid primary key default gen_random_uuid(),
  visit_id        uuid not null references public.visits (id) on delete cascade,
  line_no         int not null check (line_no between 1 and 50),
  catalog_item_id uuid references public.catalog_items (id) on delete restrict,
  kind            text not null check (kind in ('service', 'product')),
  name            text not null check (length(btrim(name)) between 1 and 80),
  category        text not null,
  is_custom       boolean not null default false,
  unit_price      numeric(10, 2) not null check (unit_price >= 0 and unit_price <= 1000000),
  quantity        int not null check (quantity between 1 and 99),
  line_total      numeric(12, 2) not null,
  served_by       uuid references public.staff_profiles (user_id) on delete set null,
  served_by_name  text,
  unique (visit_id, line_no),
  constraint visit_items_line_total check (line_total = unit_price * quantity),
  constraint visit_items_custom_consistent check (is_custom = (catalog_item_id is null))
);

create index if not exists visit_items_visit_idx     on public.visit_items (visit_id);
create index if not exists visit_items_catalog_idx   on public.visit_items (catalog_item_id);
create index if not exists visit_items_served_by_idx on public.visit_items (served_by);

create table if not exists public.visit_payments (
  id       uuid primary key default gen_random_uuid(),
  visit_id uuid not null references public.visits (id) on delete cascade,
  method   text not null check (method in ('cash', 'upi')),
  amount   numeric(12, 2) not null check (amount > 0),
  unique (visit_id, method)
);

create index if not exists visit_payments_visit_idx on public.visit_payments (visit_id);

-- Security: read = owner only. Writes = nobody directly (functions only).
alter table public.visits         enable row level security;
alter table public.visit_items    enable row level security;
alter table public.visit_payments enable row level security;

revoke insert, update, delete, truncate on public.visits         from anon, authenticated;
revoke insert, update, delete, truncate on public.visit_items    from anon, authenticated;
revoke insert, update, delete, truncate on public.visit_payments from anon, authenticated;

drop policy if exists "Owner reads visits"         on public.visits;
drop policy if exists "Owner reads visit items"    on public.visit_items;
drop policy if exists "Owner reads visit payments" on public.visit_payments;

create policy "Owner reads visits" on public.visits
  for select to authenticated using (public.is_owner());
create policy "Owner reads visit items" on public.visit_items
  for select to authenticated using (public.is_owner());
create policy "Owner reads visit payments" on public.visit_payments
  for select to authenticated using (public.is_owner());

-- ---------------------------------------------------------------------
-- 3. Counter functions
-- ---------------------------------------------------------------------

-- Active team members, for the "served by" picker.
create or replace function public.counter_staff_list()
returns table (user_id uuid, display_name text, role text)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_staff_member() then
    raise exception 'not_allowed';
  end if;
  return query
    select p.user_id, p.display_name, p.role
    from public.staff_profiles p
    where p.active
    order by p.role, p.display_name;
end;
$$;

-- Find customers by name, or by 4+ digits of their phone number.
-- Returns a masked phone only.
create or replace function public.counter_search_customers(p_query text)
returns table (ref uuid, name text, phone_masked text, visit_count int, last_visit timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  q        text := btrim(coalesce(p_query, ''));
  v_digits text := regexp_replace(q, '\D', '', 'g');
  v_phone  boolean := q ~ '^[0-9+()\s-]+$' and length(regexp_replace(q, '\D', '', 'g')) >= 4;
  v_like   text;
begin
  if not public.is_staff_member() then
    raise exception 'not_allowed';
  end if;
  if length(q) < 2 or length(q) > 60 then
    return;
  end if;

  -- Searching "+91 98765..." should match the 10-digit number.
  if v_phone and length(v_digits) > 10 then
    v_digits := right(v_digits, 10);
  end if;

  v_like := '%' || replace(replace(replace(q, '\', '\\'), '%', '\%'), '_', '\_') || '%';

  return query
    select c.ref, c.name, public.mask_phone(c.id), coalesce(v.n, 0)::int, v.last_at
    from public.customers c
    left join lateral (
      select count(*) as n, max(x.created_at) as last_at
      from public.visits x
      where x.customer_id = c.id and x.status = 'completed'
    ) v on true
    where case
            when v_phone then regexp_replace(c.id, '\D', '', 'g') like '%' || v_digits || '%'
            else c.name ilike v_like
          end
    order by v.last_at desc nulls last, c.name
    limit 10;
end;
$$;

-- Add a walk-in customer. If the number already exists, returns that
-- customer instead (the existing name is never overwritten).
create or replace function public.counter_add_customer(p_name text, p_phone text)
returns table (ref uuid, name text, phone_masked text, visit_count int, last_visit timestamptz, existed boolean)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name  text := nullif(btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g')), '');
  v_phone text := public.normalize_in_phone(p_phone);
  v_rows  int;
begin
  if not public.is_staff_member() then
    raise exception 'not_allowed';
  end if;
  if v_name is null or length(v_name) > 100 then
    raise exception 'invalid_name';
  end if;
  if v_phone is null then
    raise exception 'invalid_phone';
  end if;

  insert into public.customers (id, name, phone, total_bookings, first_booking, last_booking)
  values (v_phone, v_name, v_phone, 0, null, null)
  on conflict (id) do nothing;
  get diagnostics v_rows = row_count;

  if v_rows = 1 then
    insert into public.audit_logs (actor_id, action, entity_type, entity_id, details)
    values (auth.uid(), 'customer.create', 'customer', v_phone,
            jsonb_build_object('name', v_name, 'source', 'counter'));
  end if;

  return query
    select c.ref, c.name, public.mask_phone(c.id), coalesce(v.n, 0)::int, v.last_at, v_rows = 0
    from public.customers c
    left join lateral (
      select count(*) as n, max(x.created_at) as last_at
      from public.visits x
      where x.customer_id = c.id and x.status = 'completed'
    ) v on true
    where c.id = v_phone;
end;
$$;

-- Save a bill. All-or-nothing; safe to retry with the same p_client_ref.
--
-- p_items:    [{ "catalog_item_id": uuid | null,
--                "name": text, "kind": "service"|"product",   -- only for one-off items
--                "unit_price": number, "quantity": int, "served_by": uuid | null }, ...]
-- p_payments: [{ "method": "cash"|"upi", "amount": number }, ...]
create or replace function public.create_bill(
  p_client_ref   uuid,
  p_customer_ref uuid,
  p_items        jsonb,
  p_payments     jsonb,
  p_notes        text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid        uuid := auth.uid();
  v_me_name    text;
  v_existing   public.visits;
  v_cust_id    text;
  v_cust_name  text;
  v_item       jsonb;
  v_index      int := 0;
  v_lines      jsonb := '[]'::jsonb;
  v_cat        record;
  v_cat_id     uuid;
  v_name       text;
  v_kind       text;
  v_category   text;
  v_custom     boolean;
  v_price      numeric;
  v_qty        numeric;
  v_served     uuid;
  v_served_nm  text;
  v_subtotal   numeric := 0;
  v_pay        jsonb;
  v_pay_lines  jsonb := '[]'::jsonb;
  v_methods    text[] := '{}';
  v_method     text;
  v_amount     numeric;
  v_paid       numeric := 0;
  v_notes      text := nullif(btrim(coalesce(p_notes, '')), '');
  v_first_svc  text;
  v_visit      public.visits;
begin
  -- Who is billing?
  select p.display_name into v_me_name
  from public.staff_profiles p
  where p.user_id = v_uid and p.active;
  if v_me_name is null then
    raise exception 'not_allowed';
  end if;

  if p_client_ref is null then
    raise exception 'invalid_request';
  end if;

  -- Retry of a bill that was already saved -> return it, don't save twice.
  select * into v_existing from public.visits where client_ref = p_client_ref;
  if found then
    if v_existing.created_by is distinct from v_uid then
      raise exception 'invalid_request';
    end if;
    return jsonb_build_object(
      'visit_id', v_existing.id, 'bill_no', v_existing.bill_no,
      'total', v_existing.total, 'created_at', v_existing.created_at, 'duplicate', true);
  end if;

  -- Customer (optional: null = walk-in without number)
  if p_customer_ref is not null then
    select c.id, c.name into v_cust_id, v_cust_name
    from public.customers c where c.ref = p_customer_ref;
    if v_cust_id is null then
      raise exception 'customer_not_found';
    end if;
  end if;

  -- Items
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'no_items';
  end if;
  if jsonb_array_length(p_items) > 50 then
    raise exception 'too_many_items';
  end if;

  for v_item in select value from jsonb_array_elements(p_items)
  loop
    v_index := v_index + 1;
    if jsonb_typeof(v_item) <> 'object' then
      raise exception 'invalid_item';
    end if;

    -- Catalogue item, or one-off item?
    if coalesce(jsonb_typeof(v_item -> 'catalog_item_id'), 'null') <> 'null' then
      begin
        v_cat_id := (v_item ->> 'catalog_item_id')::uuid;
      exception when others then
        raise exception 'invalid_item';
      end;
      select ci.name, ci.kind, ci.category into v_cat
      from public.catalog_items ci
      where ci.id = v_cat_id and ci.active;
      if not found then
        raise exception 'item_unavailable';
      end if;
      v_name := v_cat.name; v_kind := v_cat.kind; v_category := v_cat.category; v_custom := false;
    else
      v_cat_id   := null;
      v_name     := nullif(btrim(regexp_replace(coalesce(v_item ->> 'name', ''), '\s+', ' ', 'g')), '');
      v_kind     := coalesce(v_item ->> 'kind', 'service');
      v_category := 'Other';
      v_custom   := true;
      if v_name is null or length(v_name) > 80 then
        raise exception 'invalid_item_name';
      end if;
      if v_kind not in ('service', 'product') then
        raise exception 'invalid_item';
      end if;
    end if;

    -- Price: number, 0 .. 10,00,000, max 2 decimals
    if coalesce(jsonb_typeof(v_item -> 'unit_price'), 'null') <> 'number' then
      raise exception 'invalid_price';
    end if;
    v_price := (v_item ->> 'unit_price')::numeric;
    if v_price < 0 or v_price > 1000000 or v_price <> round(v_price, 2) then
      raise exception 'invalid_price';
    end if;

    -- Quantity: whole number 1..99 (default 1)
    if coalesce(jsonb_typeof(v_item -> 'quantity'), 'null') = 'null' then
      v_qty := 1;
    elsif jsonb_typeof(v_item -> 'quantity') <> 'number' then
      raise exception 'invalid_quantity';
    else
      v_qty := (v_item ->> 'quantity')::numeric;
    end if;
    if v_qty < 1 or v_qty > 99 or v_qty <> trunc(v_qty) then
      raise exception 'invalid_quantity';
    end if;

    -- Served by: an active team member, or nobody
    v_served := null; v_served_nm := null;
    if coalesce(jsonb_typeof(v_item -> 'served_by'), 'null') <> 'null' then
      begin
        v_served := (v_item ->> 'served_by')::uuid;
      exception when others then
        raise exception 'invalid_staff';
      end;
      select p.display_name into v_served_nm
      from public.staff_profiles p where p.user_id = v_served and p.active;
      if v_served_nm is null then
        raise exception 'invalid_staff';
      end if;
    end if;

    if v_kind = 'service' and v_first_svc is null then
      v_first_svc := v_name;
    end if;

    v_subtotal := v_subtotal + v_price * v_qty;
    v_lines := v_lines || jsonb_build_array(jsonb_build_object(
      'line_no', v_index, 'catalog_item_id', v_cat_id, 'kind', v_kind, 'name', v_name,
      'category', v_category, 'is_custom', v_custom, 'unit_price', v_price,
      'quantity', v_qty::int, 'line_total', v_price * v_qty,
      'served_by', v_served, 'served_by_name', v_served_nm));
  end loop;

  if v_subtotal > 10000000 then
    raise exception 'total_too_large';
  end if;

  -- Payments must add up exactly to the total
  if p_payments is null or jsonb_typeof(p_payments) <> 'array' then
    raise exception 'invalid_payment';
  end if;
  if jsonb_array_length(p_payments) > 2 then
    raise exception 'invalid_payment';
  end if;

  for v_pay in select value from jsonb_array_elements(p_payments)
  loop
    if jsonb_typeof(v_pay) <> 'object'
       or coalesce(jsonb_typeof(v_pay -> 'amount'), 'null') <> 'number' then
      raise exception 'invalid_payment';
    end if;
    v_method := v_pay ->> 'method';
    v_amount := (v_pay ->> 'amount')::numeric;
    if v_method not in ('cash', 'upi') or v_method = any (v_methods)
       or v_amount <= 0 or v_amount <> round(v_amount, 2) then
      raise exception 'invalid_payment';
    end if;
    v_methods := v_methods || v_method;
    v_paid := v_paid + v_amount;
    v_pay_lines := v_pay_lines || jsonb_build_array(
      jsonb_build_object('method', v_method, 'amount', v_amount));
  end loop;

  if v_paid <> v_subtotal then
    raise exception 'payment_mismatch';
  end if;

  if v_notes is not null and length(v_notes) > 300 then
    raise exception 'invalid_notes';
  end if;

  -- Save (two people retrying the same bill at once -> second gets the first)
  begin
    insert into public.visits
      (client_ref, customer_id, customer_name, subtotal, discount_total, total,
       notes, created_by, created_by_name)
    values
      (p_client_ref, v_cust_id, v_cust_name, v_subtotal, 0, v_subtotal,
       v_notes, v_uid, v_me_name)
    returning * into v_visit;
  exception when unique_violation then
    select * into v_existing from public.visits where client_ref = p_client_ref;
    if v_existing.created_by is distinct from v_uid then
      raise exception 'invalid_request';
    end if;
    return jsonb_build_object(
      'visit_id', v_existing.id, 'bill_no', v_existing.bill_no,
      'total', v_existing.total, 'created_at', v_existing.created_at, 'duplicate', true);
  end;

  insert into public.visit_items
    (visit_id, line_no, catalog_item_id, kind, name, category, is_custom,
     unit_price, quantity, line_total, served_by, served_by_name)
  select v_visit.id, l.line_no, l.catalog_item_id, l.kind, l.name, l.category, l.is_custom,
         l.unit_price, l.quantity, l.line_total, l.served_by, l.served_by_name
  from jsonb_to_recordset(v_lines) as l (
    line_no int, catalog_item_id uuid, kind text, name text, category text, is_custom boolean,
    unit_price numeric, quantity int, line_total numeric, served_by uuid, served_by_name text);

  insert into public.visit_payments (visit_id, method, amount)
  select v_visit.id, p.method, p.amount
  from jsonb_to_recordset(v_pay_lines) as p (method text, amount numeric);

  if v_cust_id is not null and v_first_svc is not null then
    update public.customers set last_service = v_first_svc where id = v_cust_id;
  end if;

  return jsonb_build_object(
    'visit_id', v_visit.id, 'bill_no', v_visit.bill_no,
    'total', v_visit.total, 'created_at', v_visit.created_at, 'duplicate', false);
end;
$$;

-- The signed-in person's own bills from today (IST).
create or replace function public.counter_recent_bills()
returns table (
  visit_id uuid, bill_no bigint, created_at timestamptz, customer_name text,
  total numeric, payment_summary text, item_count int, status text)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_day_start timestamptz := date_trunc('day', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata';
begin
  if not public.is_staff_member() then
    raise exception 'not_allowed';
  end if;
  return query
    select v.id, v.bill_no, v.created_at, v.customer_name, v.total,
           coalesce((select string_agg(upper(p.method), ' + ' order by p.method)
                     from public.visit_payments p where p.visit_id = v.id), 'No payment'),
           (select count(*)::int from public.visit_items i where i.visit_id = v.id),
           v.status
    from public.visits v
    where v.created_by = auth.uid() and v.created_at >= v_day_start
    order by v.created_at desc
    limit 30;
end;
$$;

-- ---------------------------------------------------------------------
-- 4. Void a bill (owner only)
-- ---------------------------------------------------------------------
create or replace function public.void_bill(p_visit_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_visit  public.visits;
begin
  if not public.is_owner() then
    raise exception 'owner_only';
  end if;
  if v_reason is null or length(v_reason) < 3 or length(v_reason) > 200 then
    raise exception 'invalid_reason';
  end if;

  select * into v_visit from public.visits where id = p_visit_id for update;
  if not found then
    raise exception 'not_found';
  end if;
  if v_visit.status <> 'completed' then
    raise exception 'already_voided';
  end if;

  update public.visits
  set status = 'voided', voided_at = now(), voided_by = auth.uid(), void_reason = v_reason
  where id = p_visit_id;

  insert into public.audit_logs (actor_id, action, entity_type, entity_id, details)
  values (auth.uid(), 'bill.void', 'visit', p_visit_id::text,
          jsonb_build_object('bill_no', v_visit.bill_no, 'total', v_visit.total, 'reason', v_reason));
end;
$$;

-- Function permissions: signed-in users only (each function checks the role).
revoke all on function public.counter_staff_list()                          from public, anon;
revoke all on function public.counter_search_customers(text)                from public, anon;
revoke all on function public.counter_add_customer(text, text)              from public, anon;
revoke all on function public.create_bill(uuid, uuid, jsonb, jsonb, text)   from public, anon;
revoke all on function public.counter_recent_bills()                        from public, anon;
revoke all on function public.void_bill(uuid, text)                         from public, anon;

grant execute on function public.counter_staff_list()                        to authenticated;
grant execute on function public.counter_search_customers(text)              to authenticated;
grant execute on function public.counter_add_customer(text, text)            to authenticated;
grant execute on function public.create_bill(uuid, uuid, jsonb, jsonb, text) to authenticated;
grant execute on function public.counter_recent_bills()                      to authenticated;
grant execute on function public.void_bill(uuid, text)                       to authenticated;

-- ---------------------------------------------------------------------
-- 5. Customer overview (owner only — uses the caller's security rules)
-- ---------------------------------------------------------------------
create or replace view public.customer_overview
with (security_invoker = on) as
select
  c.id, c.ref, c.name, c.phone, c.email,
  c.total_bookings, c.first_booking, c.last_booking, c.last_service,
  coalesce(v.visit_count, 0)::int               as visit_count,
  coalesce(v.total_spent, 0)::numeric(12, 2)    as total_spent,
  v.first_visit,
  v.last_visit,
  greatest(v.last_visit, c.last_booking)        as last_seen
from public.customers c
left join lateral (
  select count(*) as visit_count, sum(x.total) as total_spent,
         min(x.created_at) as first_visit, max(x.created_at) as last_visit
  from public.visits x
  where x.customer_id = c.id and x.status = 'completed'
) v on true;

revoke all on public.customer_overview from anon;
grant select on public.customer_overview to authenticated;

commit;

-- Checks after running:
--   select count(*) from public.customers where ref is null;   -- 0
--   select * from public.customer_overview limit 5;             -- your customers, visit_count 0
