-- Billing fairness: grace buffer + waivable last block.
--
-- Problem: `ceil()` rounding tips a session into the next 10-min block the
-- instant it crosses a boundary (30:00.001 -> 40 min), so a customer who
-- stopped playing at ~30 min but checks out 1-2 min later is billed 40.
--
-- Fix: a configurable grace buffer (default 5 min) forgives the first few
-- minutes of each new block, and checkout can waive exactly the last block
-- (bounded server-side, logged via sessions.waived_minutes).

alter table app_settings
  add column if not exists grace_minutes integer not null default 5 check (grace_minutes >= 0);

alter table sessions
  add column if not exists waived_minutes integer not null default 0;

-- Replaces the 2-arg checkout_session. The new optional p_waive_blocks arg
-- (default 0) keeps existing callers working during rollout.
create or replace function checkout_session(
  p_session_id uuid,
  p_payment_method text,
  p_waive_blocks integer default 0
)
returns sessions language plpgsql security definer set search_path = public as $$
declare
  s sessions;
  st app_settings;
  elapsed_minutes numeric;
  v_billed_minutes integer;
  v_waive_minutes integer;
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

  -- Grace: only roll into the next block once elapsed passes boundary + grace.
  v_billed_minutes := greatest(
    st.min_minutes,
    ceil(greatest(0, elapsed_minutes - st.grace_minutes) / st.increment_minutes) * st.increment_minutes
  );

  -- Waive at most one block, never below the minimum.
  v_waive_minutes := least(greatest(coalesce(p_waive_blocks, 0), 0), 1) * st.increment_minutes;
  v_billed_after := greatest(st.min_minutes, v_billed_minutes - v_waive_minutes);

  v_time_charge := round(st.hourly_rate * v_billed_after / 60.0);

  select coalesce(sum(line_total), 0) into v_food_total from order_items where session_id = s.id;

  update sessions set
    status = 'closed',
    ended_at = v_now,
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
