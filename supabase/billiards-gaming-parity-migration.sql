-- ============================================================================
-- billiards-gaming-parity-migration.sql
--
-- Makes the billiards session model work the way the ACJ game shop's does, so
-- staff who already run the game floor can run the billiards floor without
-- learning a second set of rules. Ported from (MyaThida_Game/supabase/):
--   game-pricing-tiers-migration.sql           rate card + frozen prices
--   game-pricing-tiers-overflow-migration.sql  pricing past the top duration
--   game-live-sessions-migration.sql           open / cancel a running session
--   game-station-state-migration.sql           free / reserved / occupied chip
--   game-edit-session-snacks-migration.sql     fix food on a closed session
--
-- WHAT CHANGES FOR STAFF
--   * Prices are a rate card: a price per duration (30 min, 60 min, add more),
--     instead of one hourly rate. Between two set durations the price is a
--     straight line; past the longest set duration it is whole blocks of that
--     duration's price plus the rest (client's rule, same as the game shop).
--   * The price list is frozen onto a session when it STARTS. Changing prices
--     never changes a session that is already running or already paid.
--   * Start goes through open_session (row lock, plain-language errors, an
--     optional customer name/note).
--   * A session nobody started can be typed in afterwards (record_session).
--   * A running session can be cancelled with a reason: food goes back on the
--     shelf, the row is deleted, an audit row is kept (cancel_active_session).
--   * Food on a closed session can be fixed with a reason (edit_session_food).
--   * Each table has a manual chip: free / reserved / occupied
--     (set_table_state), refused while a timer runs.
--
-- PRICES DO NOT CHANGE ON DAY ONE. The rate card is seeded from today's
-- app_settings.hourly_rate as 30 min = half, 60 min = full. Inside 60 minutes
-- that is the same straight line as `rate * minutes / 60`; past 60 it is
-- whole hours plus the rest at the same line, which is again the same number.
-- (Checked minute by minute in PointSystem_AkoATP/db-tests/102-billiards-parity.sql.)
--
-- REQUIRES (run these first if not yet applied):
--   billiards-correct-session-migration.sql   (bill_minutes, correction columns)
--   billiards-stock-alignment-migration.sql   (stock_movements.note, void_return)
-- The precondition block below refuses to run without them.
--
-- IDEMPOTENT. Safe to re-run. Run by hand in the SQL Editor of the futsal
-- project (mmyjtvlnuizpwktpkuij). Then run the VERIFY block at the bottom.
-- ============================================================================

begin;

set local search_path to 'billiards', 'public';

-- ── 0. Preconditions ─────────────────────────────────────────────────────
do $$
begin
  if to_regclass('billiards.sessions') is null then
    raise exception 'billiards.sessions does not exist. Wrong project? Nothing was changed.';
  end if;
  if to_regprocedure('public.audit(text,text,text,text,text,text,jsonb,uuid)') is null then
    raise exception 'public.audit(...) has not been applied. Nothing was changed.';
  end if;
  if to_regprocedure('billiards.bill_minutes(numeric,int,int,int,int)') is null
     or to_regprocedure('billiards.correct_session(uuid,int,text)') is null then
    raise exception 'Run billiards-correct-session-migration.sql first. Nothing was changed.';
  end if;
  if not exists (select 1 from information_schema.columns
                  where table_schema = 'billiards' and table_name = 'stock_movements'
                    and column_name = 'note') then
    raise exception 'Run billiards-stock-alignment-migration.sql first. Nothing was changed.';
  end if;
end $$;

-- ── 1. The rate card ─────────────────────────────────────────────────────
-- One card for every table (client decision 2026-11-04). The game shop keys
-- its card by tier; billiards has a single card, so the duration alone is the
-- key. rate is the TOTAL price for exactly that many minutes, not an hourly
-- rate.
create table if not exists billiards.pricing_tiers (
  duration_minutes int primary key check (duration_minutes > 0),
  rate             numeric not null check (rate >= 0),
  created_at       timestamptz not null default now()
);

comment on table billiards.pricing_tiers is
  'Admin-set (duration, price) points for every billiards table. tier_rate()
   draws a straight line between them (plus an implicit 0,0 origin) and past
   the longest one charges whole blocks of it plus the rest. The 60-minute
   point is mandatory: app_settings.hourly_rate mirrors it for display.';

alter table billiards.pricing_tiers enable row level security;

drop policy if exists pricing_tiers_select on billiards.pricing_tiers;
create policy pricing_tiers_select on billiards.pricing_tiers for select
  using ((select billiards.is_active_admin()));

drop policy if exists pricing_tiers_write_superadmin on billiards.pricing_tiers;
create policy pricing_tiers_write_superadmin on billiards.pricing_tiers for all
  using ((select billiards.is_superadmin())) with check ((select billiards.is_superadmin()));

grant select, insert, update, delete on billiards.pricing_tiers to authenticated, service_role;

-- Seed from today's hourly rate so nothing a customer pays changes.
insert into billiards.pricing_tiers (duration_minutes, rate)
select 60, hourly_rate from billiards.app_settings where id = true
on conflict (duration_minutes) do nothing;

insert into billiards.pricing_tiers (duration_minutes, rate)
select 30, round(hourly_rate / 2.0) from billiards.app_settings where id = true
on conflict (duration_minutes) do nothing;

-- app_settings.hourly_rate becomes a mirror of the 60-minute price. Display
-- code keeps reading it; nothing bills with it any more.
comment on column billiards.app_settings.hourly_rate is
  'Mirror of pricing_tiers'' 60-minute price, kept by the
   sync_settings_hourly_rate trigger. Write pricing_tiers (via
   replace_pricing_tiers), not this column.';

create or replace function billiards.sync_settings_hourly_rate()
returns trigger language plpgsql security definer
set search_path = billiards, public as $$
begin
  update billiards.app_settings
     set hourly_rate = coalesce(
       (select round(rate)::int from billiards.pricing_tiers where duration_minutes = 60),
       hourly_rate)
   where id = true;
  return null;
end $$;

drop trigger if exists sync_settings_hourly_rate on billiards.pricing_tiers;
create trigger sync_settings_hourly_rate
  after insert or update or delete on billiards.pricing_tiers
  for each statement execute function billiards.sync_settings_hourly_rate();

-- ── 2. The curve and the lookup over it ──────────────────────────────────
-- Same shape as game.pricing_curve(): sorted ascending, origin first. This is
-- also exactly what is frozen onto sessions.sold_pricing.points.
create or replace function billiards.pricing_curve()
returns jsonb language sql stable
set search_path = billiards, public as $$
  select jsonb_agg(jsonb_build_object('duration_minutes', d, 'rate', r) order by d)
  from (
    select 0::int as d, 0::numeric as r
    union all
    select duration_minutes, rate from billiards.pricing_tiers
  ) pts;
$$;

-- Byte-for-byte game.tier_rate after game-pricing-tiers-overflow-migration.sql,
-- schema renamed. Mirrored in src/lib/billing/pricing.ts (tierRate).
create or replace function billiards.tier_rate(p_minutes numeric, p_points jsonb)
returns numeric language plpgsql immutable as $$
declare
  v_count     int;
  v_top_d     numeric;
  v_top_r     numeric;
  v_k         numeric;
  v_remainder numeric;
begin
  select count(*) into v_count from jsonb_array_elements(p_points);

  if v_count = 0 then
    return 0;
  end if;
  if v_count = 1 then
    return (p_points->0->>'rate')::numeric;
  end if;

  select (e->>'duration_minutes')::numeric, (e->>'rate')::numeric
    into v_top_d, v_top_r
    from jsonb_array_elements(p_points) e
   order by (e->>'duration_minutes')::numeric desc
   limit 1;

  -- Past the longest set duration: whole blocks of its price, plus the
  -- leftover minutes priced the ordinary way.
  if p_minutes > v_top_d then
    v_k := floor(p_minutes / v_top_d);
    v_remainder := p_minutes - v_k * v_top_d;
    return v_k * v_top_r + billiards.tier_rate(v_remainder, p_points);
  end if;

  return (
    with pts as (
      select (e->>'duration_minutes')::numeric as d, (e->>'rate')::numeric as r
      from jsonb_array_elements(p_points) as e
    ),
    ranked as (
      select d, r, row_number() over (order by d) as rn from pts
    ),
    segs as (
      select a.d as lo_d, a.r as lo_r, b.d as hi_d, b.r as hi_r, a.rn as seg_no
      from ranked a join ranked b on b.rn = a.rn + 1
    ),
    chosen as (
      select *,
        case
          when p_minutes between lo_d and hi_d then 0
          when p_minutes < lo_d and seg_no = 1 then 1
          else null
        end as priority
      from segs
    )
    select lo_r + (hi_r - lo_r) / (hi_d - lo_d) * (p_minutes - lo_d)
      from chosen where priority is not null order by priority limit 1
  );
end $$;

-- The full price snapshot written onto a session when its price is decided.
create or replace function billiards.current_sold_pricing()
returns jsonb language sql stable
set search_path = billiards, public as $$
  select jsonb_build_object(
    'points',            billiards.pricing_curve(),
    'min_minutes',       st.min_minutes,
    'increment_minutes', st.increment_minutes,
    'grace_minutes',     st.grace_minutes
  )
  from billiards.app_settings st where st.id = true;
$$;

-- ── 3. New columns ───────────────────────────────────────────────────────
alter table billiards.sessions
  add column if not exists label               text,
  add column if not exists sold_pricing        jsonb,
  add column if not exists is_recorded         boolean not null default false,
  add column if not exists original_food_total int,
  add column if not exists food_edit_reason    text,
  add column if not exists food_edited_by      uuid references billiards.admins(id),
  add column if not exists food_edited_at      timestamptz;

comment on column billiards.sessions.sold_pricing is
  'Prices frozen when this session started (or was typed in):
   {"points":[{"duration_minutes":0,"rate":0},...], "min_minutes":30,
    "increment_minutes":10, "grace_minutes":5}. checkout_session prices off
   these points and writes back the block rule it actually used;
   correct_session replays this alone and never reads live prices.';
comment on column billiards.sessions.is_recorded is
  'True for a session typed in afterwards with record_session (no timer ran).';

alter table billiards.pool_tables
  add column if not exists state text not null default 'free';
alter table billiards.pool_tables drop constraint if exists pool_tables_state_check;
alter table billiards.pool_tables add constraint pool_tables_state_check
  check (state in ('free', 'reserved', 'occupied'));

comment on column billiards.pool_tables.state is
  'free / reserved / occupied. open/checkout/cancel/record only ever set free
   or occupied; reserved is staff-only, via set_table_state.';

-- A table with a running timer is occupied; everything else starts free.
update billiards.pool_tables t
   set state = case when exists (select 1 from billiards.sessions s
                                  where s.table_id = t.id and s.status = 'active')
                    then 'occupied' else 'free' end;

-- ── 4. Backfill the price snapshot on every existing session ─────────────
-- Closed sessions: the rate they were actually charged (rate_per_hour, or
-- the hall rate if that predates the snapshot) as a 2-point line, plus
-- today's block rule — exactly what a correction computes right now.
-- Running sessions: today's rate card, which is what they would be charged.
update billiards.sessions s
   set sold_pricing = jsonb_build_object(
     'points', jsonb_build_array(
       jsonb_build_object('duration_minutes', 0,  'rate', 0),
       jsonb_build_object('duration_minutes', 60, 'rate', coalesce(s.rate_per_hour, st.hourly_rate))
     ),
     'min_minutes',       st.min_minutes,
     'increment_minutes', st.increment_minutes,
     'grace_minutes',     st.grace_minutes
   )
  from billiards.app_settings st
 where st.id = true
   and s.status = 'closed'
   and s.sold_pricing is null;

update billiards.sessions
   set sold_pricing = billiards.current_sold_pricing()
 where status = 'active' and sold_pricing is null;

-- ── 5. Replace the whole price list in one call ──────────────────────────
create or replace function billiards.replace_pricing_tiers(
  p_points            jsonb,  -- [{"duration_minutes": int, "rate": numeric}, ...]
  p_min_minutes       int,
  p_increment_minutes int,
  p_grace_minutes     int
)
returns void language plpgsql security definer
set search_path = billiards, public as $$
begin
  if not coalesce(billiards.is_superadmin(), false) then
    raise exception 'Only a superadmin can change prices.' using errcode = '42501';
  end if;
  if p_points is null or jsonb_typeof(p_points) <> 'array' or jsonb_array_length(p_points) = 0 then
    raise exception 'Pricing needs at least one duration.' using errcode = '23514';
  end if;
  if exists (select 1 from jsonb_array_elements(p_points) e
              where (e->>'duration_minutes')::int is null or (e->>'duration_minutes')::int <= 0
                 or (e->>'rate')::numeric is null or (e->>'rate')::numeric < 0) then
    raise exception 'Every duration must be above 0 minutes and every price 0 or more.'
      using errcode = '23514';
  end if;
  if (select count(*) from jsonb_array_elements(p_points))
     <> (select count(distinct (e->>'duration_minutes')::int) from jsonb_array_elements(p_points) e) then
    raise exception 'Each duration can only appear once.' using errcode = '23514';
  end if;
  if not exists (select 1 from jsonb_array_elements(p_points) e
                  where (e->>'duration_minutes')::int = 60) then
    raise exception 'Pricing needs a 60-minute price — everything else is based on it.'
      using errcode = '23514';
  end if;
  if p_min_minutes is null or p_min_minutes < 1
     or p_increment_minutes is null or p_increment_minutes < 1
     or p_grace_minutes is null or p_grace_minutes < 0 then
    raise exception 'Minimum and block must be at least 1 minute; grace 0 or more.'
      using errcode = '23514';
  end if;

  delete from billiards.pricing_tiers where true;

  insert into billiards.pricing_tiers (duration_minutes, rate)
  select (e->>'duration_minutes')::int, (e->>'rate')::numeric
  from jsonb_array_elements(p_points) e;

  update billiards.app_settings set
    min_minutes       = p_min_minutes,
    increment_minutes = p_increment_minutes,
    grace_minutes     = p_grace_minutes
  where id = true;
end $$;

-- ── 6. Start a session ───────────────────────────────────────────────────
create or replace function billiards.open_session(
  p_table_id uuid,
  p_label    text default null
)
returns uuid language plpgsql security definer
set search_path = billiards, public as $$
declare
  v_table pool_tables%rowtype;
  v_id    uuid;
begin
  if not coalesce(billiards.is_active_admin(), false) then
    raise exception 'Not authorised to run billiards sessions.' using errcode = '42501';
  end if;
  if not exists (select 1 from admins where id = auth.uid()) then
    raise exception 'Your account has no billiards staff profile yet. Ask the owner to add you.'
      using errcode = '42501';
  end if;

  -- for update serialises two staff racing on the same table; the unique
  -- index sessions_one_active_per_table is the backstop.
  select * into v_table from pool_tables where id = p_table_id for update;
  if not found then
    raise exception 'Unknown table.' using errcode = '23503';
  end if;
  if not v_table.is_active then
    raise exception '% is switched off in Settings.', v_table.name using errcode = '23514';
  end if;
  if exists (select 1 from sessions where table_id = v_table.id and status = 'active') then
    raise exception '% already has a session running.', v_table.name using errcode = '23505';
  end if;

  insert into sessions (table_id, opened_by, started_at, status, label, sold_pricing, rate_per_hour)
  values (v_table.id, auth.uid(), now(), 'active',
          nullif(btrim(coalesce(p_label, '')), ''),
          billiards.current_sold_pricing(),
          (select hourly_rate from app_settings where id = true))
  returning id into v_id;

  update pool_tables set state = 'occupied' where id = v_table.id;
  return v_id;

exception when unique_violation then
  raise exception '% already has a session running.', v_table.name using errcode = '23505';
end $$;

-- ── 7. Close and take payment ────────────────────────────────────────────
-- Same signature as before. Prices off the curve frozen at start; the block
-- rule (min / block / grace) is the live one, written back into the snapshot
-- so the row always says exactly what produced its charge — the game shop's
-- close_session behaviour.
create or replace function billiards.checkout_session(
  p_session_id uuid,
  p_payment_method text,
  p_waive_blocks integer default 0
)
returns billiards.sessions language plpgsql security definer
set search_path to 'billiards', 'public' as $$
declare
  s sessions;
  st app_settings;
  v_points jsonb;
  elapsed_minutes numeric;
  v_billed_minutes integer;
  v_billed_after integer;
  v_time_charge integer;
  v_food_total integer;
  v_now timestamptz := now();
begin
  -- Messages unchanged from the previous version: db-tests pin them.
  if not is_active_admin() then
    raise exception 'not authorized';
  end if;
  if p_payment_method not in ('cash','kbzpay','wave','other') then
    raise exception 'invalid payment method %', p_payment_method;
  end if;

  select * into s from sessions where id = p_session_id and status = 'active' for update;
  if not found then
    raise exception 'session not found or already closed';
  end if;

  select * into st from app_settings where id = true;
  v_points := coalesce(s.sold_pricing->'points', billiards.pricing_curve());

  elapsed_minutes := greatest(0, extract(epoch from (v_now - s.started_at)) / 60);

  v_billed_minutes := bill_minutes(elapsed_minutes, st.min_minutes, st.increment_minutes, st.grace_minutes, 0);
  v_billed_after   := bill_minutes(elapsed_minutes, st.min_minutes, st.increment_minutes, st.grace_minutes, p_waive_blocks);

  v_time_charge := round(billiards.tier_rate(v_billed_after, v_points));

  select coalesce(sum(line_total), 0) into v_food_total from order_items where session_id = s.id;

  update sessions set
    status = 'closed',
    ended_at = v_now,
    actual_minutes = round(elapsed_minutes),
    rate_per_hour = round(billiards.tier_rate(60, v_points)),
    billed_minutes = v_billed_after,
    waived_minutes = v_billed_minutes - v_billed_after,
    time_charge = v_time_charge,
    food_total = v_food_total,
    total = v_time_charge + v_food_total,
    payment_method = p_payment_method,
    paid_at = v_now,
    closed_by = auth.uid(),
    sold_pricing = jsonb_build_object('points', v_points) || jsonb_build_object(
                     'min_minutes', st.min_minutes,
                     'increment_minutes', st.increment_minutes,
                     'grace_minutes', st.grace_minutes)
  where id = s.id
  returning * into s;

  update pool_tables set state = 'free' where id = s.table_id;
  return s;
end;
$$;

-- ── 8. Fix the time: replay the session's own snapshot, never live ───────
create or replace function billiards.correct_session(
  p_session_id uuid,
  p_minutes    int,
  p_reason     text
)
returns billiards.sessions
language plpgsql security definer
set search_path to 'billiards', 'public' as $$
declare
  s             sessions%rowtype;
  st            app_settings%rowtype;
  v_sp          jsonb;
  v_billed      int;
  v_time_charge int;
  v_now         timestamptz := now();
begin
  if not coalesce(is_active_admin(), false) then
    raise exception 'Only active staff can correct sessions.' using errcode = '42501';
  end if;
  if p_reason is null or btrim(p_reason) = '' then
    raise exception 'A reason is required.' using errcode = '22023';
  end if;
  if p_minutes is null or p_minutes <= 0 then
    raise exception 'Corrected length must be a positive number of minutes.'
      using errcode = '22023';
  end if;

  select * into s from sessions where id = p_session_id for update;
  if not found then
    raise exception 'Unknown session.' using errcode = '23503';
  end if;
  if s.status <> 'closed' then
    raise exception 'That session is still active. Check it out before correcting it.'
      using errcode = '23514';
  end if;
  if s.void_reason is not null then
    raise exception 'That session was voided. A voided session cannot be corrected.'
      using errcode = '23514';
  end if;

  -- Every row was backfilled in step 4; the fallback only protects a row
  -- written by an old app version between the backfill and the deploy.
  select * into st from app_settings where id = true;
  v_sp := coalesce(s.sold_pricing, jsonb_build_object(
    'points', jsonb_build_array(
      jsonb_build_object('duration_minutes', 0, 'rate', 0),
      jsonb_build_object('duration_minutes', 60, 'rate', coalesce(s.rate_per_hour, st.hourly_rate))),
    'min_minutes', st.min_minutes,
    'increment_minutes', st.increment_minutes,
    'grace_minutes', st.grace_minutes));

  v_billed      := bill_minutes(p_minutes,
                     (v_sp->>'min_minutes')::int,
                     (v_sp->>'increment_minutes')::int,
                     (v_sp->>'grace_minutes')::int, 0);
  v_time_charge := round(billiards.tier_rate(v_billed, v_sp->'points'));

  update sessions set
    original_minutes        = coalesce(s.original_minutes,        s.actual_minutes),
    original_billed_minutes = coalesce(s.original_billed_minutes, s.billed_minutes),
    original_total          = coalesce(s.original_total,          s.total),
    actual_minutes    = p_minutes,
    billed_minutes    = v_billed,
    time_charge       = v_time_charge,
    total             = v_time_charge + coalesce(s.food_total, 0),
    sold_pricing      = v_sp,
    correction_reason = btrim(p_reason),
    corrected_by      = auth.uid(),
    corrected_at      = v_now
  -- paid_at, started_at and ended_at deliberately untouched: the money stays
  -- on the day it was taken.
  where id = s.id
  returning * into s;

  perform public.audit(
    'billiards', 'session.corrected',
    format('Corrected %son %s from %s min (%s) to %s min (%s). Reason: %s',
           coalesce(s.label || ' ', ''),
           coalesce((select name from pool_tables where id = s.table_id), 'a table'),
           s.original_billed_minutes, s.original_total,
           s.billed_minutes, s.total, btrim(p_reason)),
    'session', s.id::text, (select name from pool_tables where id = s.table_id),
    jsonb_build_object(
      'reason',                   btrim(p_reason),
      'original_minutes',         s.original_minutes,
      'original_billed_minutes',  s.original_billed_minutes,
      'original_total',           s.original_total,
      'actual_minutes',           s.actual_minutes,
      'billed_minutes',           s.billed_minutes,
      'total',                    s.total,
      'taken_on',                 s.paid_at
    ),
    auth.uid()
  );

  return s;
end $$;

-- ── 9. Type in a session nobody started ──────────────────────────────────
-- Unlike the game shop's current record_session, this one locks the table
-- and refuses while a timer is running there — otherwise a typed-in session
-- would free a table whose real session is still open.
create or replace function billiards.record_session(
  p_table_id uuid,
  p_minutes  int,
  p_items    jsonb default '[]'::jsonb,
  p_label    text default null
)
returns uuid
language plpgsql security definer
set search_path = billiards, public as $$
declare
  v_table    pool_tables%rowtype;
  st         app_settings%rowtype;
  v_sp       jsonb;
  v_session  uuid;
  v_billed   int;
  v_time     int;
  v_food     int := 0;
  v_item     jsonb;
  v_menu     menu_items%rowtype;
  v_qty      int;
  v_now      timestamptz := now();
begin
  if not coalesce(billiards.is_active_admin(), false) then
    raise exception 'Not authorised to record billiards sessions.' using errcode = '42501';
  end if;
  if not exists (select 1 from admins where id = auth.uid()) then
    raise exception 'Your account has no billiards staff profile yet. Ask the owner to add you.'
      using errcode = '42501';
  end if;
  if p_minutes is null or p_minutes <= 0 then
    raise exception 'Session length must be a positive number of minutes.' using errcode = '22023';
  end if;
  if p_minutes > 24 * 60 then
    raise exception 'Session length cannot be more than 24 hours.' using errcode = '22023';
  end if;

  select * into v_table from pool_tables where id = p_table_id for update;
  if not found then
    raise exception 'Unknown table.' using errcode = '23503';
  end if;
  if exists (select 1 from sessions where table_id = v_table.id and status = 'active') then
    raise exception '% has a session running. Close it there instead.', v_table.name
      using errcode = '23514';
  end if;

  select * into st from app_settings where id = true;
  v_sp     := billiards.current_sold_pricing();
  v_billed := bill_minutes(p_minutes, st.min_minutes, st.increment_minutes, st.grace_minutes, 0);
  v_time   := round(billiards.tier_rate(v_billed, v_sp->'points'));

  insert into sessions (
    table_id, started_at, ended_at, status, actual_minutes, billed_minutes,
    waived_minutes, time_charge, food_total, total, paid_at, opened_by, closed_by,
    rate_per_hour, sold_pricing, label, is_recorded
  ) values (
    v_table.id, v_now - make_interval(mins => p_minutes), v_now, 'closed', p_minutes, v_billed,
    0, v_time, 0, v_time, v_now, auth.uid(), auth.uid(),
    st.hourly_rate, v_sp, nullif(btrim(coalesce(p_label, '')), ''), true
  ) returning id into v_session;

  for v_item in select * from jsonb_array_elements(coalesce(p_items, '[]'::jsonb))
  loop
    v_qty := coalesce((v_item->>'qty')::int, 0);
    continue when v_qty <= 0;

    select * into v_menu from menu_items
     where id = (v_item->>'menuItemId')::uuid for update;
    if not found then
      raise exception 'Unknown menu item in order.' using errcode = '23503';
    end if;
    if not v_menu.is_active then
      raise exception '% is no longer on sale.', v_menu.name_en using errcode = '23514';
    end if;
    if v_menu.stock_qty < v_qty then
      raise exception 'Not enough % in stock (% left, % requested).',
        v_menu.name_en, v_menu.stock_qty, v_qty using errcode = '23514';
    end if;

    insert into order_items (session_id, menu_item_id, name_en, name_my, unit_price, qty)
    values (v_session, v_menu.id, v_menu.name_en, v_menu.name_my, v_menu.price, v_qty);

    update menu_items set stock_qty = stock_qty - v_qty where id = v_menu.id;
    insert into stock_movements (menu_item_id, change, reason, session_id, created_by)
      values (v_menu.id, -v_qty, 'sale', v_session, auth.uid());

    v_food := v_food + v_menu.price * v_qty;
  end loop;

  update sessions set food_total = v_food, total = v_time + v_food where id = v_session;
  update pool_tables set state = 'free' where id = v_table.id;

  -- The close trigger only fires on active -> closed, which a typed-in row
  -- never goes through, so it logs itself. Swallowed like the close trigger:
  -- the till must not stop because the log did.
  begin
    perform public.audit(
      'billiards', 'session.recorded',
      format('Recorded %s min on %s for %s.%s',
             v_billed, v_table.name, v_time + v_food,
             case when v_food > 0 then format(' Includes %s of food.', v_food) else '' end),
      'session', v_session::text, v_table.name,
      jsonb_build_object(
        'table', v_table.name, 'minutes', p_minutes, 'billed_minutes', v_billed,
        'time_charge', v_time, 'food_total', v_food, 'total', v_time + v_food,
        'label', nullif(btrim(coalesce(p_label, '')), '')),
      auth.uid()
    );
  exception when others then
    raise warning 'record_session audit failed for session %: %', v_session, sqlerrm;
  end;

  return v_session;
end $$;

-- ── 10. Cancel a running session ─────────────────────────────────────────
-- Game shop behaviour: reason required, every food line goes back on the
-- shelf, an audit row is written, then the session is deleted and the table
-- freed. Nothing is charged.
create or replace function billiards.cancel_active_session(
  p_session_id uuid,
  p_reason     text
)
returns void language plpgsql security definer
set search_path = billiards, public as $$
declare
  s       sessions%rowtype;
  v_table text;
  oi      record;
begin
  if not coalesce(billiards.is_active_admin(), false) then
    raise exception 'Not authorised to run billiards sessions.' using errcode = '42501';
  end if;
  if p_reason is null or btrim(p_reason) = '' then
    raise exception 'A reason is required.' using errcode = '22023';
  end if;

  select * into s from sessions where id = p_session_id and status = 'active' for update;
  if not found then
    raise exception 'That session is not open.' using errcode = '23503';
  end if;
  select name into v_table from pool_tables where id = s.table_id;

  for oi in select menu_item_id, qty from order_items where session_id = s.id
  loop
    update menu_items set stock_qty = stock_qty + oi.qty where id = oi.menu_item_id;
    insert into stock_movements (menu_item_id, change, reason, session_id, created_by, note)
      values (oi.menu_item_id, oi.qty, 'void_return', null, auth.uid(),
              format('Cancelled session on %s: %s', coalesce(v_table, 'a table'), btrim(p_reason)));
  end loop;

  -- Written BEFORE the delete so the record survives the row.
  perform public.audit(
    'billiards', 'session.cancelled',
    format('Cancelled the open session on %s. Reason: %s', coalesce(v_table, 'a table'), btrim(p_reason)),
    'session', s.id::text, v_table,
    jsonb_build_object(
      'table',         v_table,
      'reason',        btrim(p_reason),
      'label',         s.label,
      'started_at',    s.started_at,
      'food_returned', (select coalesce(sum(qty), 0) from order_items where session_id = s.id)
    ),
    auth.uid()
  );

  -- stock_movements.session_id has no cascade; detach the sale rows so the
  -- delete goes through (the ledger keeps them, with the cancel note above).
  update stock_movements set session_id = null where session_id = s.id;
  delete from sessions where id = s.id;
  update pool_tables set state = 'free' where id = s.table_id;
end $$;

-- ── 11. Fix the food on a closed session ─────────────────────────────────
-- p_changes is a JSON array of:
--   {"kind":"add",     "menu_item_id": uuid, "qty": int}
--   {"kind":"remove",  "order_item_id": uuid}
--   {"kind":"set_qty", "order_item_id": uuid, "qty": int}
-- One call, one reason, one audit row.
create or replace function billiards.edit_session_food(
  p_session_id uuid,
  p_changes    jsonb,
  p_reason     text
)
returns billiards.sessions
language plpgsql security definer
set search_path = billiards, public as $$
declare
  s              sessions%rowtype;
  oi             order_items%rowtype;
  m              menu_items%rowtype;
  v_change       jsonb;
  v_kind         text;
  v_id           uuid;
  v_qty          int;
  v_delta        int;
  v_food         int;
  v_change_count int;
  v_table        text;
  v_now          timestamptz := now();
begin
  if not coalesce(billiards.is_active_admin(), false) then
    raise exception 'Only active staff can edit a session''s food.' using errcode = '42501';
  end if;
  if p_reason is null or btrim(p_reason) = '' then
    raise exception 'A reason is required.' using errcode = '22023';
  end if;
  if p_changes is null or jsonb_typeof(p_changes) <> 'array' or jsonb_array_length(p_changes) = 0 then
    raise exception 'At least one change is required.' using errcode = '22023';
  end if;

  select * into s from sessions where id = p_session_id for update;
  if not found then
    raise exception 'Unknown session.' using errcode = '23503';
  end if;
  if s.status <> 'closed' then
    raise exception 'That session is still open. Add or remove items from the session screen instead.'
      using errcode = '23514';
  end if;
  if s.void_reason is not null then
    raise exception 'That session was cancelled. A cancelled session''s food cannot be edited.'
      using errcode = '23514';
  end if;

  v_change_count := jsonb_array_length(p_changes);

  for v_change in select * from jsonb_array_elements(p_changes)
  loop
    v_kind := v_change->>'kind';

    if v_kind = 'add' then
      v_id  := nullif(v_change->>'menu_item_id', '')::uuid;
      v_qty := (v_change->>'qty')::int;
      if v_id is null then
        raise exception 'Unknown menu item.' using errcode = '23503';
      end if;
      if v_qty is null or v_qty <= 0 then
        raise exception 'Quantity must be at least one.' using errcode = '22023';
      end if;

      select * into m from menu_items where id = v_id for update;
      if not found then
        raise exception 'Unknown menu item.' using errcode = '23503';
      end if;
      if not m.is_active then
        raise exception '% is no longer on sale.', m.name_en using errcode = '23514';
      end if;
      if m.stock_qty < v_qty then
        raise exception 'Not enough % in stock (% left, % requested).',
          m.name_en, m.stock_qty, v_qty using errcode = '23514';
      end if;

      insert into order_items (session_id, menu_item_id, name_en, name_my, unit_price, qty)
      values (s.id, m.id, m.name_en, m.name_my, m.price, v_qty);

      update menu_items set stock_qty = stock_qty - v_qty where id = m.id;
      insert into stock_movements (menu_item_id, change, reason, session_id, created_by, note)
        values (m.id, -v_qty, 'sale', s.id, auth.uid(), btrim(p_reason));

    elsif v_kind = 'remove' then
      v_id := nullif(v_change->>'order_item_id', '')::uuid;
      select * into oi from order_items where id = v_id and session_id = s.id for update;
      if not found then
        raise exception 'That item is not on this session''s order.' using errcode = '23503';
      end if;

      update menu_items set stock_qty = stock_qty + oi.qty where id = oi.menu_item_id;
      insert into stock_movements (menu_item_id, change, reason, session_id, created_by, note)
        values (oi.menu_item_id, oi.qty, 'void_return', s.id, auth.uid(), btrim(p_reason));

      delete from order_items where id = oi.id;

    elsif v_kind = 'set_qty' then
      v_id  := nullif(v_change->>'order_item_id', '')::uuid;
      v_qty := (v_change->>'qty')::int;
      if v_qty is null or v_qty <= 0 then
        raise exception 'Quantity must be at least one; remove the item instead.'
          using errcode = '22023';
      end if;
      select * into oi from order_items where id = v_id and session_id = s.id for update;
      if not found then
        raise exception 'That item is not on this session''s order.' using errcode = '23503';
      end if;

      -- unit_price is never touched: the price the customer paid stays.
      v_delta := v_qty - oi.qty;
      if v_delta <> 0 then
        select * into m from menu_items where id = oi.menu_item_id for update;
        if v_delta > 0 and m.stock_qty < v_delta then
          raise exception 'Not enough % in stock (% left, % more requested).',
            m.name_en, m.stock_qty, v_delta using errcode = '23514';
        end if;
        update menu_items set stock_qty = stock_qty - v_delta where id = m.id;
        insert into stock_movements (menu_item_id, change, reason, session_id, created_by, note)
          values (m.id, -v_delta,
                  case when v_delta > 0 then 'sale' else 'void_return' end,
                  s.id, auth.uid(), btrim(p_reason));
        update order_items set qty = v_qty where id = oi.id;
      end if;

    else
      raise exception 'Unknown change kind %.', v_kind using errcode = '22023';
    end if;
  end loop;

  select coalesce(sum(line_total), 0) into v_food from order_items where session_id = s.id;

  update sessions set
    original_food_total = coalesce(s.original_food_total, s.food_total),
    food_total          = v_food,
    -- time_charge is never touched here, so a time fix and a food fix can
    -- land on the same session in either order and still add up.
    total               = coalesce(s.time_charge, 0) + v_food,
    food_edit_reason    = btrim(p_reason),
    food_edited_by      = auth.uid(),
    food_edited_at      = v_now
  where id = s.id
  returning * into s;

  select name into v_table from pool_tables where id = s.table_id;

  perform public.audit(
    'billiards', 'session.food_corrected',
    format('Adjusted food on %s (%s change%s). %s -> %s. Reason: %s',
           coalesce(v_table, 'a table'), v_change_count,
           case when v_change_count = 1 then '' else 's' end,
           coalesce(s.original_food_total, 0), s.food_total, btrim(p_reason)),
    'session', s.id::text, v_table,
    jsonb_build_object(
      'table',               v_table,
      'reason',              btrim(p_reason),
      'changes',             p_changes,
      'original_food_total', s.original_food_total,
      'food_total',          s.food_total,
      'total',               s.total
    ),
    auth.uid()
  );

  return s;
end $$;

-- ── 12. Manual table chip ────────────────────────────────────────────────
create or replace function billiards.set_table_state(p_table_id uuid, p_state text)
returns void language plpgsql security definer
set search_path = billiards, public as $$
begin
  if not coalesce(billiards.is_active_admin(), false) then
    raise exception 'Not authorised.' using errcode = '42501';
  end if;
  if p_state not in ('free', 'reserved', 'occupied') then
    raise exception 'Invalid table state %.', p_state using errcode = '23514';
  end if;
  if exists (select 1 from sessions where table_id = p_table_id and status = 'active') then
    raise exception 'That table has a session running. Close or cancel it instead.'
      using errcode = '23514';
  end if;
  update pool_tables set state = p_state where id = p_table_id;
  if not found then
    raise exception 'Unknown table.' using errcode = '23503';
  end if;
end $$;

-- ── 13. Grants ───────────────────────────────────────────────────────────
revoke all on function billiards.replace_pricing_tiers(jsonb, int, int, int) from public, anon;
grant execute on function billiards.replace_pricing_tiers(jsonb, int, int, int) to authenticated;
revoke all on function billiards.open_session(uuid, text) from public, anon;
grant execute on function billiards.open_session(uuid, text) to authenticated;
revoke all on function billiards.correct_session(uuid, int, text) from public, anon;
grant execute on function billiards.correct_session(uuid, int, text) to authenticated;
revoke all on function billiards.record_session(uuid, int, jsonb, text) from public, anon;
grant execute on function billiards.record_session(uuid, int, jsonb, text) to authenticated;
revoke all on function billiards.cancel_active_session(uuid, text) from public, anon;
grant execute on function billiards.cancel_active_session(uuid, text) to authenticated;
revoke all on function billiards.edit_session_food(uuid, jsonb, text) from public, anon;
grant execute on function billiards.edit_session_food(uuid, jsonb, text) to authenticated;
revoke all on function billiards.set_table_state(uuid, text) from public, anon;
grant execute on function billiards.set_table_state(uuid, text) to authenticated;
revoke all on function billiards.sync_settings_hourly_rate() from public, anon, authenticated;

commit;

notify pgrst, 'reload schema';

-- ── VERIFY (read-only) ───────────────────────────────────────────────────
-- select duration_minutes, rate from billiards.pricing_tiers order by 1;
-- -- expect 30 = half today's hourly rate, 60 = today's hourly rate
-- select billiards.tier_rate(m, billiards.pricing_curve()) as new_price,
--        round(st.hourly_rate * m / 60.0) as old_price, m
--   from generate_series(30, 300, 10) m, billiards.app_settings st where st.id = true;
-- -- expect new_price = old_price on every row
-- select proname from pg_proc where pronamespace = 'billiards'::regnamespace
--    and proname in ('pricing_curve','tier_rate','replace_pricing_tiers','open_session',
--      'record_session','cancel_active_session','edit_session_food','set_table_state');
-- -- expect 8 rows
-- select count(*) from billiards.sessions where sold_pricing is null;
-- -- expect 0
