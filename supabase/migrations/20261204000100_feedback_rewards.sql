-- =====================================================================
-- Amara — Phase 3: Feedback + Scratch & Win
--
-- How it works
--   1. A bill is saved at the Counter. Staff show a one-time feedback QR
--      (create_feedback_invite). The QR holds a random link; only its
--      SHA-256 hash is stored.
--   2. The customer opens the link on her phone (no login), gives
--      feedback (submit_feedback). In the same transaction the server
--      draws ONE prize from a pre-shuffled batch of 100 (so the odds the
--      owner sets are exact per 100 rewards) and issues a reward code.
--   3. The same link later shows her reward (reward_page).
--   4. At a later bill, staff apply the code; create_bill checks it and
--      calculates the discount itself. One reward per bill.
--   5. Voiding a bill cancels the reward it earned, and gives back a
--      reward it used.
--
-- The reward never depends on a Google review. The Google link is only
-- shown after the reward, to everyone, and clicks are only counted.
--
-- Requires Phase 1c. Rollback: 20261204000100_feedback_rewards_ROLLBACK.sql
-- =====================================================================

begin;

do $$
begin
  if to_regclass('public.visits') is null then
    raise exception 'Run the Phase 1c (counter billing) migration first.';
  end if;
end $$;

-- ---------------------------------------------------------------------
-- Generic audit trigger (entity type passed as argument)
-- ---------------------------------------------------------------------
create or replace function public._audit_row()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.audit_logs (actor_id, action, entity_type, entity_id, details)
  values (
    auth.uid(),
    tg_argv[0] || '.' || lower(tg_op),
    tg_argv[0],
    coalesce(to_jsonb(new) ->> 'id', to_jsonb(old) ->> 'id'),
    case tg_op
      when 'INSERT' then jsonb_build_object('new', to_jsonb(new))
      when 'DELETE' then jsonb_build_object('old', to_jsonb(old))
      else jsonb_build_object('old', to_jsonb(old), 'new', to_jsonb(new))
    end);
  return coalesce(new, old);
end;
$$;

create or replace function public._touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------
-- Random helpers (core PostgreSQL only; gen_random_uuid is crypto-random)
-- ---------------------------------------------------------------------
-- Uniform integer in [0, n)
create or replace function public._rand_below(n int)
returns int
language sql
volatile
set search_path = ''
as $$
  select (('x' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 8))::bit(32)::bigint % n)::int;
$$;

-- 32 hex characters, 122 random bits
create or replace function public._new_token()
returns text
language sql
volatile
set search_path = ''
as $$
  select replace(gen_random_uuid()::text, '-', '');
$$;

create or replace function public._token_hash(p_token text)
returns text
language sql
immutable
set search_path = ''
as $$
  select encode(sha256(convert_to(coalesce(p_token, ''), 'UTF8')), 'hex');
$$;

-- e.g. 'AM-7KQ3XP' (no 0/O, 1/I/L)
create or replace function public._new_reward_code()
returns text
language plpgsql
volatile
set search_path = ''
as $$
declare
  chars constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  v text := 'AM-';
begin
  for i in 1..6 loop
    v := v || substr(chars, public._rand_below(length(chars)) + 1, 1);
  end loop;
  return v;
end;
$$;

revoke all on function public._audit_row()            from public, anon, authenticated;
revoke all on function public._touch_updated_at()     from public, anon, authenticated;
revoke all on function public._rand_below(int)        from public, anon, authenticated;
revoke all on function public._new_token()            from public, anon, authenticated;
revoke all on function public._token_hash(text)       from public, anon, authenticated;
revoke all on function public._new_reward_code()      from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 1. Settings (one row)
-- ---------------------------------------------------------------------
create table if not exists public.reward_settings (
  id                    smallint primary key default 1 check (id = 1),
  programme_active      boolean not null default true,
  google_review_url     text check (google_review_url is null or google_review_url ~ '^https://[^\s]+$'),
  reward_validity_days  int not null default 30 check (reward_validity_days between 1 and 365),
  feedback_window_hours int not null default 48 check (feedback_window_hours between 1 and 720),
  min_bill_for_reward   numeric(10, 2) not null default 100 check (min_bill_for_reward >= 0),
  updated_at            timestamptz not null default now()
);

insert into public.reward_settings (id) values (1) on conflict do nothing;

drop trigger if exists reward_settings_touch on public.reward_settings;
create trigger reward_settings_touch before update on public.reward_settings
  for each row execute function public._touch_updated_at();
drop trigger if exists reward_settings_audit on public.reward_settings;
create trigger reward_settings_audit after update on public.reward_settings
  for each row execute function public._audit_row('reward_settings');

-- ---------------------------------------------------------------------
-- 2. Offers (prizes) and their odds
-- ---------------------------------------------------------------------
create table if not exists public.reward_offers (
  id                uuid primary key default gen_random_uuid(),
  name              text not null check (length(btrim(name)) between 1 and 60),
  note              text check (note is null or length(note) <= 200),
  kind              text not null check (kind in ('free_item', 'flat_off', 'percent_off')),
  catalog_item_id   uuid references public.catalog_items (id) on delete restrict,
  requires_category text check (requires_category is null or length(btrim(requires_category)) between 1 and 40),
  value             numeric(10, 2),
  min_bill          numeric(10, 2) not null default 0 check (min_bill >= 0),
  max_discount      numeric(10, 2) check (max_discount is null or max_discount > 0),
  weight            int not null default 0 check (weight between 0 and 1000),
  active            boolean not null default true,
  sort_order        int not null default 0,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  constraint reward_offers_kind_fields check (
    case kind
      when 'free_item'   then catalog_item_id is not null and value is null
      when 'flat_off'    then catalog_item_id is null and requires_category is null and value > 0
      when 'percent_off' then catalog_item_id is null and requires_category is null and value between 1 and 100
    end)
);

drop trigger if exists reward_offers_touch on public.reward_offers;
create trigger reward_offers_touch before update on public.reward_offers
  for each row execute function public._touch_updated_at();
drop trigger if exists reward_offers_audit on public.reward_offers;
create trigger reward_offers_audit after insert or update or delete on public.reward_offers
  for each row execute function public._audit_row('reward_offer');

-- Pre-shuffled prize slots, 100 per batch.
create table if not exists public.reward_slots (
  id         bigint generated always as identity primary key,
  batch_no   bigint not null,
  offer_id   uuid not null references public.reward_offers (id) on delete cascade,
  claimed_at timestamptz
);
create index if not exists reward_slots_unclaimed_idx on public.reward_slots (id) where claimed_at is null;
create sequence if not exists public.reward_batch_seq;

-- When offers or odds change, throw away unclaimed slots; the next
-- reward builds a fresh batch with the new odds.
create or replace function public._reward_offers_changed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.reward_slots where claimed_at is null;
  return null;
end;
$$;
revoke all on function public._reward_offers_changed() from public, anon, authenticated;

drop trigger if exists reward_offers_reset_slots on public.reward_offers;
create trigger reward_offers_reset_slots after insert or update or delete on public.reward_offers
  for each statement execute function public._reward_offers_changed();

-- Build a batch of 100 slots in exact proportion to the weights
-- (largest-remainder rounding), in crypto-random order.
create or replace function public._fill_reward_slots(p_force boolean default false)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_batch bigint;
begin
  perform pg_advisory_xact_lock(hashtext('amara_reward_slots'));
  if not p_force and exists (select 1 from public.reward_slots where claimed_at is null) then
    return;
  end if;
  if not exists (select 1 from public.reward_offers where active and weight > 0) then
    return;
  end if;
  v_batch := nextval('public.reward_batch_seq');

  insert into public.reward_slots (batch_no, offer_id)
  select v_batch, r.id
  from (
    with o as (
      select id, weight from public.reward_offers where active and weight > 0
    ), t as (
      select sum(weight)::int as w from o
    ), q as (
      select o.id, (o.weight * 100) / t.w as base, (o.weight * 100) % t.w as rem from o, t
    )
    select q.id,
           q.base + case when row_number() over (order by q.rem desc, q.id)
                              <= 100 - (select sum(base) from q) then 1 else 0 end as cnt
    from q
  ) r
  cross join lateral generate_series(1, r.cnt)
  order by gen_random_uuid();
end;
$$;
revoke all on function public._fill_reward_slots(boolean) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 3. Feedback invites, feedback, rewards
-- ---------------------------------------------------------------------
create table if not exists public.feedback_invites (
  id         uuid primary key default gen_random_uuid(),
  token_hash text not null unique,
  visit_id   uuid not null unique references public.visits (id) on delete cascade,
  created_by uuid references public.staff_profiles (user_id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  used_at    timestamptz
);

create table if not exists public.feedback_submissions (
  id                uuid primary key default gen_random_uuid(),
  invite_id         uuid not null unique references public.feedback_invites (id) on delete cascade,
  visit_id          uuid not null unique references public.visits (id) on delete cascade,
  customer_id       text references public.customers (id) on update cascade on delete set null,
  rating            smallint not null check (rating between 1 and 5),
  liked             text[] not null default '{}'
                      check (liked <@ array['service', 'staff', 'clean', 'value', 'ambience', 'on_time', 'result']::text[]),
  comment           text check (comment is null or length(comment) <= 1000),
  language          text not null default 'en' check (language in ('en', 'hi', 'mr')),
  allow_testimonial boolean not null default false,
  google_clicked_at timestamptz,
  created_at        timestamptz not null default now()
);
create index if not exists feedback_submissions_created_idx on public.feedback_submissions (created_at desc);

create table if not exists public.reward_issuances (
  id                uuid primary key default gen_random_uuid(),
  code              text not null unique,
  feedback_id       uuid not null unique references public.feedback_submissions (id) on delete restrict,
  visit_id          uuid not null unique references public.visits (id) on delete restrict,
  customer_id       text references public.customers (id) on update cascade on delete set null,
  customer_name     text,
  offer_id          uuid not null references public.reward_offers (id) on delete restrict,
  offer             jsonb not null,               -- frozen copy of the offer's terms
  status            text not null default 'issued' check (status in ('issued', 'redeemed', 'cancelled')),
  issued_at         timestamptz not null default now(),
  expires_at        timestamptz not null,
  scratched_at      timestamptz,
  redeemed_at       timestamptz,
  redeemed_visit_id uuid unique references public.visits (id) on delete restrict,
  redeemed_by       uuid references public.staff_profiles (user_id) on delete set null,
  discount_amount   numeric(10, 2),
  cancelled_at      timestamptz,
  cancel_reason     text,
  constraint reward_issuances_redeemed check (
    (status = 'redeemed') = (redeemed_visit_id is not null and redeemed_at is not null)),
  constraint reward_issuances_cancelled check (
    (status = 'cancelled') = (cancelled_at is not null))
);
create index if not exists reward_issuances_customer_idx on public.reward_issuances (customer_id, status, expires_at);
create index if not exists reward_issuances_issued_at_idx on public.reward_issuances (issued_at desc);

-- Security: owner reads; nobody writes directly (functions only),
-- except the owner editing offers and settings.
alter table public.reward_settings      enable row level security;
alter table public.reward_offers        enable row level security;
alter table public.reward_slots         enable row level security;
alter table public.feedback_invites     enable row level security;
alter table public.feedback_submissions enable row level security;
alter table public.reward_issuances     enable row level security;

revoke all on public.reward_slots, public.feedback_invites,
              public.feedback_submissions, public.reward_issuances from anon;
revoke insert, update, delete, truncate on public.reward_slots, public.feedback_invites,
              public.feedback_submissions, public.reward_issuances from authenticated;
revoke all on public.reward_settings, public.reward_offers from anon;
revoke insert, delete, truncate on public.reward_settings from authenticated;
revoke truncate on public.reward_offers from authenticated;

drop policy if exists "Owner reads settings"   on public.reward_settings;
drop policy if exists "Owner updates settings" on public.reward_settings;
drop policy if exists "Owner manages offers"   on public.reward_offers;
drop policy if exists "Owner reads invites"    on public.feedback_invites;
drop policy if exists "Owner reads feedback"   on public.feedback_submissions;
drop policy if exists "Owner reads rewards"    on public.reward_issuances;

create policy "Owner reads settings" on public.reward_settings
  for select to authenticated using (public.is_owner());
create policy "Owner updates settings" on public.reward_settings
  for update to authenticated using (public.is_owner()) with check (public.is_owner());
create policy "Owner manages offers" on public.reward_offers
  for all to authenticated using (public.is_owner()) with check (public.is_owner());
create policy "Owner reads invites" on public.feedback_invites
  for select to authenticated using (public.is_owner());
create policy "Owner reads feedback" on public.feedback_submissions
  for select to authenticated using (public.is_owner());
create policy "Owner reads rewards" on public.reward_issuances
  for select to authenticated using (public.is_owner());

-- Website shows only approved testimonials; now the database enforces it
-- too (customer comments arrive hidden until the owner approves them).
drop policy if exists "Public read testimonials" on public.testimonials;
create policy "Public read testimonials" on public.testimonials
  for select using (active = true);

-- ---------------------------------------------------------------------
-- 4. Customer-facing functions (no login; the link token is the key)
-- ---------------------------------------------------------------------

-- Everything the customer's page needs for a given link.
create or replace function public.reward_page(p_token text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_inv      public.feedback_invites;
  v_visit    public.visits;
  v_fb       public.feedback_submissions;
  v_rw       public.reward_issuances;
  v_set      public.reward_settings;
  v_services jsonb;
  v_staff    jsonb;
  v_first    text;
  v_status   text;
begin
  if coalesce(p_token, '') !~ '^[0-9a-f]{32}$' then
    return jsonb_build_object('state', 'invalid');
  end if;

  select * into v_inv from public.feedback_invites where token_hash = public._token_hash(p_token);
  if not found then
    return jsonb_build_object('state', 'invalid');
  end if;

  select * into v_visit from public.visits where id = v_inv.visit_id;
  select * into v_set from public.reward_settings where id = 1;
  v_first := nullif(split_part(coalesce(v_visit.customer_name, ''), ' ', 1), '');

  select coalesce(jsonb_agg(distinct i.name), '[]'::jsonb) into v_services
  from public.visit_items i where i.visit_id = v_visit.id and i.kind = 'service';
  select coalesce(jsonb_agg(distinct i.served_by_name), '[]'::jsonb) into v_staff
  from public.visit_items i where i.visit_id = v_visit.id and i.served_by_name is not null;

  if v_inv.used_at is null then
    if v_visit.status <> 'completed' then
      return jsonb_build_object('state', 'cancelled');
    end if;
    if now() > v_inv.expires_at then
      return jsonb_build_object('state', 'expired');
    end if;
    return jsonb_build_object(
      'state', 'feedback', 'first_name', v_first, 'services', v_services,
      'staff', v_staff, 'expires_at', v_inv.expires_at,
      'reward_waiting', v_set.programme_active and v_visit.total >= v_set.min_bill_for_reward);
  end if;

  select * into v_fb from public.feedback_submissions where invite_id = v_inv.id;
  select * into v_rw from public.reward_issuances where feedback_id = v_fb.id;

  if v_rw.id is not null then
    v_status := case
      when v_rw.status = 'redeemed'  then 'redeemed'
      when v_rw.status = 'cancelled' then 'cancelled'
      when v_rw.expires_at <= now()  then 'expired'
      else 'active' end;
  end if;

  return jsonb_build_object(
    'state', 'done',
    'first_name', v_first,
    'services', v_services,
    'feedback', jsonb_build_object(
      'rating', v_fb.rating, 'liked', to_jsonb(v_fb.liked),
      'comment', v_fb.comment, 'language', v_fb.language),
    'reward', case when v_rw.id is null then null else jsonb_build_object(
      'code', v_rw.code,
      'kind', v_rw.offer ->> 'kind',
      'item_name', v_rw.offer ->> 'item_name',
      'value', (v_rw.offer ->> 'value')::numeric,
      'min_bill', (v_rw.offer ->> 'min_bill')::numeric,
      'max_discount', (v_rw.offer ->> 'max_discount')::numeric,
      'requires_category', v_rw.offer ->> 'requires_category',
      'note', v_rw.offer ->> 'note',
      'expires_at', v_rw.expires_at,
      'status', v_status,
      'scratched', v_rw.scratched_at is not null,
      'redeemed_at', v_rw.redeemed_at) end,
    'google_review_url', v_set.google_review_url,
    'google_clicked', v_fb.google_clicked_at is not null);
end;
$$;

-- Save feedback and issue the reward. Safe to call twice (returns the
-- same result the second time).
create or replace function public.submit_feedback(
  p_token             text,
  p_rating            int,
  p_liked             text[],
  p_comment           text,
  p_language          text,
  p_allow_testimonial boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_inv     public.feedback_invites;
  v_visit   public.visits;
  v_set     public.reward_settings;
  v_fb_id   uuid;
  v_comment text := nullif(btrim(coalesce(p_comment, '')), '');
  v_lang    text := coalesce(nullif(p_language, ''), 'en');
  v_liked   text[];
  v_slot    record;
  v_offer   public.reward_offers;
  v_item    text;
  v_code    text;
  v_service text;
begin
  if coalesce(p_token, '') !~ '^[0-9a-f]{32}$' then
    raise exception 'invalid_link';
  end if;

  select * into v_inv from public.feedback_invites
  where token_hash = public._token_hash(p_token)
  for update;
  if not found then
    raise exception 'invalid_link';
  end if;

  -- Already submitted (double tap / retry): just return the result.
  if v_inv.used_at is not null then
    return public.reward_page(p_token);
  end if;

  select * into v_visit from public.visits where id = v_inv.visit_id;
  if v_visit.status <> 'completed' then
    raise exception 'bill_cancelled';
  end if;
  if now() > v_inv.expires_at then
    raise exception 'link_expired';
  end if;

  if p_rating is null or p_rating not between 1 and 5 then
    raise exception 'invalid_rating';
  end if;
  select coalesce(array_agg(distinct x order by x), '{}') into v_liked
  from unnest(coalesce(p_liked, '{}'::text[])) x;
  if not v_liked <@ array['service', 'staff', 'clean', 'value', 'ambience', 'on_time', 'result']::text[] then
    raise exception 'invalid_feedback';
  end if;
  if v_comment is not null and length(v_comment) > 1000 then
    raise exception 'comment_too_long';
  end if;
  if v_lang not in ('en', 'hi', 'mr') then
    v_lang := 'en';
  end if;

  insert into public.feedback_submissions
    (invite_id, visit_id, customer_id, rating, liked, comment, language, allow_testimonial)
  values
    (v_inv.id, v_visit.id, v_visit.customer_id, p_rating, v_liked, v_comment, v_lang,
     coalesce(p_allow_testimonial, false) and v_comment is not null)
  returning id into v_fb_id;

  update public.feedback_invites set used_at = now() where id = v_inv.id;

  -- Optional: comment for the website, hidden until the owner approves it.
  if coalesce(p_allow_testimonial, false) and v_comment is not null and length(v_comment) >= 10 then
    select i.name into v_service from public.visit_items i
    where i.visit_id = v_visit.id and i.kind = 'service' order by i.line_no limit 1;
    insert into public.testimonials (name, service, review, rating, initial, active)
    values (
      coalesce(nullif(split_part(coalesce(v_visit.customer_name, ''), ' ', 1), ''), 'Guest'),
      coalesce(v_service, 'Salon visit'),
      v_comment, p_rating,
      upper(left(coalesce(nullif(v_visit.customer_name, ''), 'G'), 1)),
      false);
  end if;

  -- The reward (same for every rating; never linked to a Google review)
  select * into v_set from public.reward_settings where id = 1;
  if v_set.programme_active and v_visit.total >= v_set.min_bill_for_reward then
    perform public._fill_reward_slots(false);
    select s.id, s.offer_id into v_slot from public.reward_slots s
    where s.claimed_at is null order by s.id for update skip locked limit 1;
    if v_slot.id is null then
      -- All free slots are being claimed right now by others: new batch.
      perform public._fill_reward_slots(true);
      select s.id, s.offer_id into v_slot from public.reward_slots s
      where s.claimed_at is null order by s.id for update skip locked limit 1;
    end if;

    if v_slot.id is not null then
      update public.reward_slots set claimed_at = now() where id = v_slot.id;
      select * into v_offer from public.reward_offers where id = v_slot.offer_id;
      select c.name into v_item from public.catalog_items c where c.id = v_offer.catalog_item_id;

      for attempt in 1..5 loop
        v_code := public._new_reward_code();
        begin
          insert into public.reward_issuances
            (code, feedback_id, visit_id, customer_id, customer_name, offer_id, offer, expires_at)
          values (
            v_code, v_fb_id, v_visit.id, v_visit.customer_id, v_visit.customer_name, v_offer.id,
            jsonb_build_object(
              'name', v_offer.name, 'note', v_offer.note, 'kind', v_offer.kind,
              'catalog_item_id', v_offer.catalog_item_id, 'item_name', v_item,
              'requires_category', v_offer.requires_category, 'value', v_offer.value,
              'min_bill', v_offer.min_bill, 'max_discount', v_offer.max_discount),
            -- valid until the end of the last day (India time)
            ((date_trunc('day', now() at time zone 'Asia/Kolkata')
              + make_interval(days => v_set.reward_validity_days + 1)) at time zone 'Asia/Kolkata'));
          exit;
        exception when unique_violation then
          if attempt = 5 then raise; end if;
        end;
      end loop;
    end if;
  end if;

  return public.reward_page(p_token);
end;
$$;

create or replace function public.reward_mark_scratched(p_token text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if coalesce(p_token, '') !~ '^[0-9a-f]{32}$' then return; end if;
  update public.reward_issuances r set scratched_at = now()
  from public.feedback_submissions f, public.feedback_invites i
  where r.feedback_id = f.id and f.invite_id = i.id
    and i.token_hash = public._token_hash(p_token) and r.scratched_at is null;
end;
$$;

-- Counts "Google link opened" (we can't know whether a review was posted).
create or replace function public.reward_google_clicked(p_token text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if coalesce(p_token, '') !~ '^[0-9a-f]{32}$' then return; end if;
  update public.feedback_submissions f set google_clicked_at = now()
  from public.feedback_invites i
  where f.invite_id = i.id and i.token_hash = public._token_hash(p_token)
    and f.google_clicked_at is null;
end;
$$;

-- ---------------------------------------------------------------------
-- 5. Counter functions
-- ---------------------------------------------------------------------

-- One-time feedback link for a bill. Calling again replaces the old QR.
create or replace function public.create_feedback_invite(p_visit_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid   uuid := auth.uid();
  v_owner boolean := public.is_owner();
  v_visit public.visits;
  v_set   public.reward_settings;
  v_inv   public.feedback_invites;
  v_token text := public._new_token();
  v_exp   timestamptz;
  v_max_age interval;
begin
  if not public.is_staff_member() then
    raise exception 'not_allowed';
  end if;

  select * into v_visit from public.visits where id = p_visit_id;
  if not found then
    raise exception 'not_found';
  end if;
  if not v_owner and v_visit.created_by is distinct from v_uid then
    raise exception 'not_allowed';
  end if;
  if v_visit.status <> 'completed' then
    raise exception 'bill_cancelled';
  end if;
  v_max_age := case when v_owner then interval '7 days' else interval '24 hours' end;
  if v_visit.created_at < now() - v_max_age then
    raise exception 'bill_too_old';
  end if;

  select * into v_set from public.reward_settings where id = 1;
  if v_visit.total < v_set.min_bill_for_reward then
    raise exception 'below_minimum';
  end if;

  v_exp := now() + make_interval(hours => v_set.feedback_window_hours);

  select * into v_inv from public.feedback_invites where visit_id = p_visit_id for update;
  if found then
    if v_inv.used_at is not null then
      raise exception 'feedback_done';
    end if;
    update public.feedback_invites
    set token_hash = public._token_hash(v_token), expires_at = v_exp, created_by = v_uid, created_at = now()
    where id = v_inv.id;
  else
    insert into public.feedback_invites (token_hash, visit_id, created_by, expires_at)
    values (public._token_hash(v_token), p_visit_id, v_uid, v_exp);
  end if;

  return jsonb_build_object('token', v_token, 'expires_at', v_exp);
end;
$$;

-- Reward details for the Counter (shared shape).
create or replace function public._reward_counter_json(r public.reward_issuances)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'code', r.code,
    'kind', r.offer ->> 'kind',
    'name', r.offer ->> 'name',
    'note', r.offer ->> 'note',
    'catalog_item_id', r.offer ->> 'catalog_item_id',
    'item_name', r.offer ->> 'item_name',
    'requires_category', r.offer ->> 'requires_category',
    'value', (r.offer ->> 'value')::numeric,
    'min_bill', (r.offer ->> 'min_bill')::numeric,
    'max_discount', (r.offer ->> 'max_discount')::numeric,
    'expires_at', r.expires_at,
    'customer_name', r.customer_name,
    'status', case
      when r.status = 'redeemed'  then 'redeemed'
      when r.status = 'cancelled' then 'cancelled'
      when r.expires_at <= now()  then 'expired'
      else 'active' end);
$$;
revoke all on function public._reward_counter_json(public.reward_issuances) from public, anon, authenticated;

-- A customer's rewards that can be used now.
create or replace function public.counter_customer_rewards(p_customer_ref uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_id text;
begin
  if not public.is_staff_member() then
    raise exception 'not_allowed';
  end if;
  select id into v_id from public.customers where ref = p_customer_ref;
  if v_id is null then
    return '[]'::jsonb;
  end if;
  return coalesce((
    select jsonb_agg(public._reward_counter_json(r) order by r.expires_at)
    from public.reward_issuances r
    where r.customer_id = v_id and r.status = 'issued' and r.expires_at > now()
  ), '[]'::jsonb);
end;
$$;

-- Look up a code typed at the counter ('AM-7KQ3XP' or '7kq3xp').
create or replace function public.counter_check_reward(p_code text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_code text := upper(regexp_replace(coalesce(p_code, ''), '\s', '', 'g'));
  v_rw   public.reward_issuances;
begin
  if not public.is_staff_member() then
    raise exception 'not_allowed';
  end if;
  if v_code !~ '^AM-' then
    v_code := 'AM-' || v_code;
  end if;
  select * into v_rw from public.reward_issuances where code = v_code;
  if not found then
    raise exception 'reward_not_found';
  end if;
  return public._reward_counter_json(v_rw);
end;
$$;

-- ---------------------------------------------------------------------
-- 6. create_bill with an optional reward code (replaces Phase 1c version)
-- ---------------------------------------------------------------------
drop function if exists public.create_bill(uuid, uuid, jsonb, jsonb, text);

create or replace function public.create_bill(
  p_client_ref   uuid,
  p_customer_ref uuid,
  p_items        jsonb,
  p_payments     jsonb,
  p_notes        text default null,
  p_reward_code  text default null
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
  v_discount   numeric := 0;
  v_total      numeric;
  v_pay        jsonb;
  v_pay_lines  jsonb := '[]'::jsonb;
  v_methods    text[] := '{}';
  v_method     text;
  v_amount     numeric;
  v_paid       numeric := 0;
  v_notes      text := nullif(btrim(coalesce(p_notes, '')), '');
  v_first_svc  text;
  v_visit      public.visits;
  v_code       text;
  v_rw         public.reward_issuances;
  v_offer      jsonb;
begin
  select p.display_name into v_me_name
  from public.staff_profiles p
  where p.user_id = v_uid and p.active;
  if v_me_name is null then
    raise exception 'not_allowed';
  end if;

  if p_client_ref is null then
    raise exception 'invalid_request';
  end if;

  select * into v_existing from public.visits where client_ref = p_client_ref;
  if found then
    if v_existing.created_by is distinct from v_uid then
      raise exception 'invalid_request';
    end if;
    return jsonb_build_object(
      'visit_id', v_existing.id, 'bill_no', v_existing.bill_no, 'subtotal', v_existing.subtotal,
      'discount', v_existing.discount_total, 'total', v_existing.total,
      'created_at', v_existing.created_at, 'duplicate', true);
  end if;

  if p_customer_ref is not null then
    select c.id, c.name into v_cust_id, v_cust_name
    from public.customers c where c.ref = p_customer_ref;
    if v_cust_id is null then
      raise exception 'customer_not_found';
    end if;
  end if;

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

    if coalesce(jsonb_typeof(v_item -> 'unit_price'), 'null') <> 'number' then
      raise exception 'invalid_price';
    end if;
    v_price := (v_item ->> 'unit_price')::numeric;
    if v_price < 0 or v_price > 1000000 or v_price <> round(v_price, 2) then
      raise exception 'invalid_price';
    end if;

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

  -- Reward (optional): the server decides the discount.
  if nullif(btrim(coalesce(p_reward_code, '')), '') is not null then
    v_code := upper(regexp_replace(p_reward_code, '\s', '', 'g'));
    if v_code !~ '^AM-' then
      v_code := 'AM-' || v_code;
    end if;
    select * into v_rw from public.reward_issuances where code = v_code for update;
    if not found then
      raise exception 'reward_not_found';
    end if;
    if v_rw.status = 'redeemed' then
      raise exception 'reward_used';
    elsif v_rw.status = 'cancelled' then
      raise exception 'reward_cancelled';
    elsif v_rw.expires_at <= now() then
      raise exception 'reward_expired';
    end if;

    v_offer := v_rw.offer;
    if v_subtotal < coalesce((v_offer ->> 'min_bill')::numeric, 0) then
      raise exception 'reward_min_bill';
    end if;

    if v_offer ->> 'kind' = 'flat_off' then
      v_discount := (v_offer ->> 'value')::numeric;
    elsif v_offer ->> 'kind' = 'percent_off' then
      v_discount := round(v_subtotal * (v_offer ->> 'value')::numeric / 100, 2);
    else -- free_item: one unit of the item, which must be on the bill
      select (l ->> 'unit_price')::numeric into v_discount
      from jsonb_array_elements(v_lines) l
      where l ->> 'catalog_item_id' = v_offer ->> 'catalog_item_id'
      order by (l ->> 'line_no')::int
      limit 1;
      if v_discount is null then
        raise exception 'reward_item_missing';
      end if;
      if v_offer ->> 'requires_category' is not null and not exists (
        select 1 from jsonb_array_elements(v_lines) l
        where l ->> 'kind' = 'service'
          and l ->> 'category' = v_offer ->> 'requires_category'
          and l ->> 'catalog_item_id' is distinct from v_offer ->> 'catalog_item_id'
      ) then
        raise exception 'reward_needs_service';
      end if;
    end if;

    if (v_offer ->> 'max_discount') is not null then
      v_discount := least(v_discount, (v_offer ->> 'max_discount')::numeric);
    end if;
    v_discount := least(v_discount, v_subtotal);
  end if;

  v_total := v_subtotal - v_discount;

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

  if v_paid <> v_total then
    raise exception 'payment_mismatch';
  end if;

  if v_notes is not null and length(v_notes) > 300 then
    raise exception 'invalid_notes';
  end if;

  begin
    insert into public.visits
      (client_ref, customer_id, customer_name, subtotal, discount_total, total,
       notes, created_by, created_by_name)
    values
      (p_client_ref, v_cust_id, v_cust_name, v_subtotal, v_discount, v_total,
       v_notes, v_uid, v_me_name)
    returning * into v_visit;
  exception when unique_violation then
    select * into v_existing from public.visits where client_ref = p_client_ref;
    if v_existing.created_by is distinct from v_uid then
      raise exception 'invalid_request';
    end if;
    return jsonb_build_object(
      'visit_id', v_existing.id, 'bill_no', v_existing.bill_no, 'subtotal', v_existing.subtotal,
      'discount', v_existing.discount_total, 'total', v_existing.total,
      'created_at', v_existing.created_at, 'duplicate', true);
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

  if v_rw.id is not null then
    update public.reward_issuances
    set status = 'redeemed', redeemed_at = now(), redeemed_visit_id = v_visit.id,
        redeemed_by = v_uid, discount_amount = v_discount
    where id = v_rw.id;
  end if;

  if v_cust_id is not null and v_first_svc is not null then
    update public.customers set last_service = v_first_svc where id = v_cust_id;
  end if;

  return jsonb_build_object(
    'visit_id', v_visit.id, 'bill_no', v_visit.bill_no, 'subtotal', v_visit.subtotal,
    'discount', v_visit.discount_total, 'total', v_visit.total,
    'created_at', v_visit.created_at, 'duplicate', false);
end;
$$;

-- ---------------------------------------------------------------------
-- 7. Voiding a bill now also handles rewards (same signature as 1c)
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

  -- A reward EARNED by this bill is cancelled (if not used yet).
  update public.reward_issuances
  set status = 'cancelled', cancelled_at = now(), cancel_reason = 'Bill #' || v_visit.bill_no || ' voided'
  where visit_id = p_visit_id and status = 'issued';

  -- A reward USED on this bill is given back to the customer.
  update public.reward_issuances
  set status = 'issued', redeemed_at = null, redeemed_visit_id = null,
      redeemed_by = null, discount_amount = null
  where redeemed_visit_id = p_visit_id;

  insert into public.audit_logs (actor_id, action, entity_type, entity_id, details)
  values (auth.uid(), 'bill.void', 'visit', p_visit_id::text,
          jsonb_build_object('bill_no', v_visit.bill_no, 'total', v_visit.total, 'reason', v_reason));
end;
$$;

-- ---------------------------------------------------------------------
-- 8. Owner tools
-- ---------------------------------------------------------------------
create or replace function public.cancel_reward(p_code text, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_rw     public.reward_issuances;
begin
  if not public.is_owner() then
    raise exception 'owner_only';
  end if;
  if v_reason is null or length(v_reason) < 3 or length(v_reason) > 200 then
    raise exception 'invalid_reason';
  end if;
  select * into v_rw from public.reward_issuances where code = upper(btrim(p_code)) for update;
  if not found then
    raise exception 'reward_not_found';
  end if;
  if v_rw.status <> 'issued' then
    raise exception 'reward_not_active';
  end if;
  update public.reward_issuances
  set status = 'cancelled', cancelled_at = now(), cancel_reason = v_reason
  where id = v_rw.id;
  insert into public.audit_logs (actor_id, action, entity_type, entity_id, details)
  values (auth.uid(), 'reward.cancel', 'reward', v_rw.id::text,
          jsonb_build_object('code', v_rw.code, 'reason', v_reason));
end;
$$;

-- Headline numbers for the last p_days days.
create or replace function public.rewards_overview(p_days int default 30)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_since timestamptz := now() - make_interval(days => greatest(1, least(coalesce(p_days, 30), 3650)));
begin
  if not public.is_owner() then
    raise exception 'owner_only';
  end if;
  return jsonb_build_object(
    'feedback_count', (select count(*) from public.feedback_submissions where created_at >= v_since),
    'avg_rating', (select round(avg(rating), 2) from public.feedback_submissions where created_at >= v_since),
    'ratings', (select coalesce(jsonb_object_agg(rating, n), '{}'::jsonb) from (
        select rating, count(*) n from public.feedback_submissions where created_at >= v_since group by rating) x),
    'liked', (select coalesce(jsonb_object_agg(k, n), '{}'::jsonb) from (
        select unnest(liked) k, count(*) n from public.feedback_submissions where created_at >= v_since group by 1) x),
    'invites', (select count(*) from public.feedback_invites where created_at >= v_since),
    'issued', (select count(*) from public.reward_issuances where issued_at >= v_since),
    'redeemed', (select count(*) from public.reward_issuances where redeemed_at >= v_since),
    'discount_given', (select coalesce(sum(discount_amount), 0) from public.reward_issuances
                       where status = 'redeemed' and redeemed_at >= v_since),
    'active_now', (select count(*) from public.reward_issuances where status = 'issued' and expires_at > now()),
    'google_clicks', (select count(*) from public.feedback_submissions
                      where google_clicked_at is not null and created_at >= v_since),
    'by_staff', (select coalesce(jsonb_agg(x order by x.feedback desc), '[]'::jsonb) from (
        select i.served_by_name as name, count(distinct f.id) as feedback, round(avg(f.rating), 2) as avg_rating
        from public.feedback_submissions f
        join public.visit_items i on i.visit_id = f.visit_id and i.served_by_name is not null
        where f.created_at >= v_since
        group by i.served_by_name) x));
end;
$$;

-- Permissions
revoke all on function public.reward_page(text)                                          from public;
revoke all on function public.submit_feedback(text, int, text[], text, text, boolean)    from public;
revoke all on function public.reward_mark_scratched(text)                                from public;
revoke all on function public.reward_google_clicked(text)                                from public;
grant execute on function public.reward_page(text)                                       to anon, authenticated;
grant execute on function public.submit_feedback(text, int, text[], text, text, boolean) to anon, authenticated;
grant execute on function public.reward_mark_scratched(text)                             to anon, authenticated;
grant execute on function public.reward_google_clicked(text)                             to anon, authenticated;

revoke all on function public.create_feedback_invite(uuid)                                    from public, anon;
revoke all on function public.counter_customer_rewards(uuid)                                  from public, anon;
revoke all on function public.counter_check_reward(text)                                      from public, anon;
revoke all on function public.create_bill(uuid, uuid, jsonb, jsonb, text, text)               from public, anon;
revoke all on function public.cancel_reward(text, text)                                       from public, anon;
revoke all on function public.rewards_overview(int)                                           from public, anon;
grant execute on function public.create_feedback_invite(uuid)                                 to authenticated;
grant execute on function public.counter_customer_rewards(uuid)                               to authenticated;
grant execute on function public.counter_check_reward(text)                                   to authenticated;
grant execute on function public.create_bill(uuid, uuid, jsonb, jsonb, text, text)            to authenticated;
grant execute on function public.cancel_reward(text, text)                                    to authenticated;
grant execute on function public.rewards_overview(int)                                        to authenticated;

-- ---------------------------------------------------------------------
-- 9. Default prizes (only if none exist yet). Odds 40 / 30 / 20 / 10.
-- ---------------------------------------------------------------------
do $$
declare
  v_brow uuid;
  v_wash uuid;
begin
  if exists (select 1 from public.reward_offers) then
    return;
  end if;
  select id into v_brow from public.catalog_items where kind = 'service' and lower(name) = 'eyebrow threading';
  select id into v_wash from public.catalog_items where kind = 'service' and lower(name) = 'hair wash';

  if v_brow is not null then
    insert into public.reward_offers (name, kind, catalog_item_id, weight, sort_order)
    values ('Free Eyebrow Threading', 'free_item', v_brow, 40, 10);
  else
    raise notice 'Catalogue item "Eyebrow Threading" not found; that prize was skipped.';
  end if;

  insert into public.reward_offers (name, kind, value, min_bill, weight, sort_order)
  values ('₹50 off on ₹500+', 'flat_off', 50, 500, 30, 20);

  if v_wash is not null then
    insert into public.reward_offers (name, kind, catalog_item_id, requires_category, weight, sort_order)
    values ('Free Hair Wash with a hair service', 'free_item', v_wash, 'Hair Care', 20, 30);
  else
    raise notice 'Catalogue item "Hair Wash" not found; that prize was skipped.';
  end if;

  insert into public.reward_offers (name, kind, value, min_bill, max_discount, weight, sort_order)
  values ('20% off on ₹1,000+ (max ₹300)', 'percent_off', 20, 1000, 300, 10, 40);
end $$;

commit;

-- Checks after running:
--   select name, kind, weight, active from public.reward_offers order by sort_order;  -- 4 prizes
--   select * from public.reward_settings;                                              -- 1 row
