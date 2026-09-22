-- ============================================================================
-- billiards-correct-session-migration.sql
--
-- Brings billiards in line with the game shop's ability to re-price a closed
-- session (game.correct_session, MyaThida_Game/supabase/
-- game-admin-permissions-migration.sql:35-142) instead of only being able to
-- zero it via void_closed_session_time. A correction edits the duration and
-- lets the same billing rule re-derive the money; the original figures are
-- kept so a second correction still shows the first ones.
--
-- Open to any active admin (billiards.is_active_admin()), not superadmin-only
-- — same trust level game settled on: a wrong duration is a mistake anyone on
-- shift should be able to fix, and it is still fully traceable via
-- corrected_by/corrected_at and the audit() call below. Voiding a session
-- outright stays a separate, still-superadmin-only path
-- (void_closed_session_time).
--
-- IDEMPOTENT. Safe to re-run. This dev environment cannot reach Supabase
-- Postgres directly (see docs/SUPABASE-NETWORK-BLOCK.md) — run this by hand
-- in the SQL Editor, then run the diagnostic in step 2 before deciding on the
-- backfill, then the VERIFY block at the bottom.
-- ============================================================================

set search_path to 'billiards', 'public';

-- ── 0. Preconditions ─────────────────────────────────────────────────────
do $$
begin
  if to_regprocedure('public.audit(text,text,text,text,text,text,jsonb,uuid)') is null then
    raise exception 'public.audit(...) has not been applied. Nothing was changed.';
  end if;
  if to_regclass('billiards.sessions') is null then
    raise exception 'billiards.sessions does not exist. Nothing was changed.';
  end if;
end $$;

-- ── 1. Columns needed to record and reverse a correction ────────────────
-- All nullable: existing closed rows have none of this, and reads already
-- go through `select("*")` (src/lib/data/sessions.ts), so absence degrades
-- to "not yet correctable" rather than breaking a query.
alter table billiards.sessions
  add column if not exists actual_minutes           int,
  add column if not exists rate_per_hour             int,
  add column if not exists original_minutes          int,
  add column if not exists original_billed_minutes   int,
  add column if not exists original_total            int,
  add column if not exists correction_reason         text,
  add column if not exists corrected_by               uuid references billiards.admins(id),
  add column if not exists corrected_at               timestamptz;

-- ── 2. Backfill rate_per_hour on existing closed sessions ───────────────
-- Run this SELECT first and read the result before running the UPDATE below.
--
--   select distinct round(time_charge * 60.0 / nullif(billed_minutes, 0))
--     from billiards.sessions where status = 'closed' and void_reason is null;
--
-- If it returns a single value equal to the current app_settings.hourly_rate
-- (expected, since the rate has not changed historically), the flat backfill
-- below is correct and simpler than a per-row derivation (which would be off
-- by +/-2 MMK from round()). correct_session() also falls back to the live
-- app_settings.hourly_rate via coalesce() when rate_per_hour is null, so
-- leaving old rows unbackfilled is survivable, just less precise if the rate
-- has changed since they were taken.
--
-- update billiards.sessions
--    set rate_per_hour = (select hourly_rate from billiards.app_settings where id = true)
--  where status = 'closed' and rate_per_hour is null;

-- ── 3. billiards.bill_minutes() — the one billing rule, no longer inlined ──
-- Signature matched to game.bill_minutes (game-live-sessions-migration.sql:
-- 73-102). immutable because it reads nothing; plpgsql rather than sql so a
-- zero increment raises instead of dividing by zero into a not-null column.
create or replace function billiards.bill_minutes(
  p_elapsed           numeric,
  p_min_minutes       int,
  p_increment_minutes int,
  p_grace_minutes     int,
  p_waive_blocks      int default 0
)
returns int language plpgsql immutable as $$
declare
  v_billed int;
  v_waive  int;
begin
  if p_increment_minutes is null or p_increment_minutes <= 0 then
    raise exception 'Billing increment must be positive (got %).', p_increment_minutes
      using errcode = '22023';
  end if;
  if p_min_minutes is null or p_min_minutes < 0 then
    raise exception 'Minimum charged minutes must not be negative (got %).', p_min_minutes
      using errcode = '22023';
  end if;

  v_billed := greatest(
    p_min_minutes,
    (ceil(greatest(0, coalesce(p_elapsed, 0) - coalesce(p_grace_minutes, 0))
          / p_increment_minutes) * p_increment_minutes)::int
  );
  -- At most one block, and never through the floor.
  v_waive := least(greatest(coalesce(p_waive_blocks, 0), 0), 1) * p_increment_minutes;
  return greatest(p_min_minutes, v_billed - v_waive);
end $$;

-- ── 4. checkout_session now calls bill_minutes and snapshots the rate ──────
-- Same signature as the deployed version (billiards-schema-migration.sql:
-- 451-514) — no new arguments, existing callers are unaffected. Also stamps
-- actual_minutes (the raw elapsed time, rounded) and rate_per_hour (the rate
-- actually charged) so a later correction can re-derive money without
-- re-reading a rate that may have since changed.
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
  elapsed_minutes numeric;
  v_billed_minutes integer;
  v_billed_after integer;
  v_time_charge integer;
  v_food_total integer;
  v_now timestamptz := now();
begin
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

  elapsed_minutes := greatest(0, extract(epoch from (v_now - s.started_at)) / 60);

  v_billed_minutes := bill_minutes(elapsed_minutes, st.min_minutes, st.increment_minutes, st.grace_minutes, 0);
  v_billed_after    := bill_minutes(elapsed_minutes, st.min_minutes, st.increment_minutes, st.grace_minutes, p_waive_blocks);

  v_time_charge := round(st.hourly_rate * v_billed_after / 60.0);

  select coalesce(sum(line_total), 0) into v_food_total from order_items where session_id = s.id;

  update sessions set
    status = 'closed',
    ended_at = v_now,
    actual_minutes = round(elapsed_minutes),
    rate_per_hour = st.hourly_rate,
    billed_minutes = v_billed_after,
    waived_minutes = v_billed_minutes - v_billed_after,
    time_charge = v_time_charge,
    food_total = v_food_total,
    total = v_time_charge + v_food_total,
    payment_method = p_payment_method,
    paid_at = v_now,
    closed_by = auth.uid()
  where id = s.id
  returning * into s;

  return s;
end;
$$;

-- ── 5. billiards.correct_session — re-price a closed session ────────────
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
  v_billed      int;
  v_time_charge int;
  v_now         timestamptz := now();
begin
  -- Any active admin. Still requires a reason and is logged with
  -- corrected_by, so it stays traceable even though it is not
  -- superadmin-only. Voiding a session outright is a separate, still
  -- superadmin-only function (void_closed_session_time) — this only fixes a
  -- wrong duration/amount.
  if not is_active_admin() then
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
  -- A running session has no settled charge to correct; check it out first.
  if s.status <> 'closed' then
    raise exception 'That session is still active. Check it out before correcting it.'
      using errcode = '23514';
  end if;
  -- Voiding is terminal. Re-pricing a written-off session would quietly put
  -- money back on a row the owner already decided to zero.
  if s.void_reason is not null then
    raise exception 'That session was voided. A voided session cannot be corrected.'
      using errcode = '23514';
  end if;

  select * into st from app_settings where id = true;

  -- Same rule as checkout: one duration, one price. rate_per_hour comes off
  -- the SESSION snapshot, not the live settings row — a price change since
  -- the customer paid must not move a bill they already agreed to. Blocks
  -- and grace come from the current settings, because those describe how
  -- the hall rounds, not what it charges for this particular table.
  v_billed      := bill_minutes(p_minutes, st.min_minutes, st.increment_minutes, st.grace_minutes, 0);
  v_time_charge := round(coalesce(s.rate_per_hour, st.hourly_rate) * v_billed / 60.0);

  update sessions set
    original_minutes        = coalesce(s.original_minutes,        s.actual_minutes),
    original_billed_minutes = coalesce(s.original_billed_minutes, s.billed_minutes),
    original_total          = coalesce(s.original_total,          s.total),
    actual_minutes    = p_minutes,
    billed_minutes    = v_billed,
    time_charge       = v_time_charge,
    -- Food is untouched. A wrong duration is not a wrong plate of food; use
    -- void_closed_session_time if the whole sale was wrong.
    total             = v_time_charge + coalesce(s.food_total, 0),
    correction_reason = btrim(p_reason),
    corrected_by      = auth.uid(),
    corrected_at      = v_now
  -- paid_at, started_at and ended_at are deliberately NOT in this list.
  -- Reports key on paid_at (src/lib/data/sessions.ts) — the money must stay
  -- on the day it was taken.
  where id = s.id
  returning * into s;

  -- No exception handler here, unlike checkout. checkout swallows a broken
  -- audit call because a till must not stop; this is back-office work with
  -- nobody waiting, so a correction that cannot be recorded must not happen.
  perform public.audit(
    'billiards', 'session.corrected',
    format('Corrected a session from %s min (%s) to %s min (%s). Reason: %s',
           s.original_billed_minutes, s.original_total,
           s.billed_minutes, s.total, btrim(p_reason)),
    'session', s.id::text, null,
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

revoke all on function billiards.correct_session(uuid, int, text) from public, anon;
grant execute on function billiards.correct_session(uuid, int, text) to authenticated;

notify pgrst, 'reload schema';

-- ── VERIFY ────────────────────────────────────────────────────────────────
-- select column_name from information_schema.columns
--  where table_schema = 'billiards' and table_name = 'sessions'
--    and column_name in ('actual_minutes','rate_per_hour','original_minutes',
--      'original_billed_minutes','original_total','correction_reason',
--      'corrected_by','corrected_at');
-- -- expect all 8 rows back
--
-- select proname from pg_proc
--  where pronamespace = 'billiards'::regnamespace
--    and proname in ('bill_minutes','correct_session');
-- -- expect both rows back
