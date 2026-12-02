-- Rollback for Phase 3 (feedback + scratch & win).
--
-- ⚠ PERMANENTLY DELETES all feedback, rewards, reward offers and settings.
--   Bills, customers and the catalogue are kept. Discounts already given
--   stay on their bills.
--   Export first: Table Editor -> feedback_submissions, reward_issuances,
--   reward_offers -> Export to CSV.
--
-- If feedback or rewards exist, this stops. To confirm, remove the two
-- dashes at the start of the next line, then run.
-- select set_config('amara.confirm_delete_rewards', 'yes', false);

begin;

do $$
begin
  if (to_regclass('public.feedback_submissions') is not null and exists (select 1 from public.feedback_submissions))
     and coalesce(current_setting('amara.confirm_delete_rewards', true), '') <> 'yes' then
    raise exception
      'Feedback/rewards exist. Export them, then uncomment the confirm line at the top of this file.';
  end if;
end $$;

drop function if exists public.rewards_overview(int);
drop function if exists public.cancel_reward(text, text);
drop function if exists public.counter_check_reward(text);
drop function if exists public.counter_customer_rewards(uuid);
drop function if exists public._reward_counter_json(public.reward_issuances);
drop function if exists public.create_feedback_invite(uuid);
drop function if exists public.reward_google_clicked(text);
drop function if exists public.reward_mark_scratched(text);
drop function if exists public.submit_feedback(text, int, text[], text, text, boolean);
drop function if exists public.reward_page(text);

drop table if exists public.reward_issuances;
drop table if exists public.feedback_submissions;
drop table if exists public.feedback_invites;
drop table if exists public.reward_slots;
drop table if exists public.reward_offers;
drop table if exists public.reward_settings;
drop sequence if exists public.reward_batch_seq;

drop function if exists public._fill_reward_slots(boolean);
drop function if exists public._reward_offers_changed();
drop function if exists public._new_reward_code();
drop function if exists public._token_hash(text);
drop function if exists public._new_token();
drop function if exists public._rand_below(int);
drop function if exists public._touch_updated_at();
drop function if exists public._audit_row();

-- Testimonials: restore the previous public read rule.
drop policy if exists "Public read testimonials" on public.testimonials;
create policy "Public read testimonials" on public.testimonials for select using (true);

-- Restore the Phase 1c create_bill and void_bill exactly.
drop function if exists public.create_bill(uuid, uuid, jsonb, jsonb, text, text);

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


revoke all on function public.create_bill(uuid, uuid, jsonb, jsonb, text) from public, anon;
grant execute on function public.create_bill(uuid, uuid, jsonb, jsonb, text) to authenticated;

commit;
