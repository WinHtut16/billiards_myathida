-- Billing correction for stale/forgotten sessions (e.g. staff forgot to
-- check a table out overnight, session ran 9-10h). Rather than deleting the
-- row (which would destroy any real food revenue and the audit trail), this
-- zeroes only the time charge and keeps a mandatory reason + who/when.
--
-- Two entry points, two trust levels:
--   - void_active_session: at checkout time, any active admin (same trust
--     level as checkout_session/the existing 1-block waive) — the admin
--     catching their own mistake in the moment.
--   - void_closed_session_time: retroactive correction for mistakes only
--     noticed later (report review), superadmin-only.
--
-- Both also take p_void_food (default false), for the edge case where the
-- whole session was a mistake and food/drink was wrongly entered too, not
-- just the time — restocks every order_items line back onto menu_items and
-- zeroes food_total/total along with time_charge. order_items rows
-- themselves are left in place (same correction-not-delete pattern as the
-- time charge) so what was mistakenly rung up is still visible in the
-- session detail; only the money and the stock ledger get put back.
--
-- Non-null void_reason IS the flag — no new status/enum value needed, and
-- getClosedSessions/getAllTimeSummary need zero changes since they already
-- just sum the total/time_charge/food_total columns.

alter table sessions
  add column if not exists void_reason text null,
  add column if not exists voided_by uuid null references admins(id),
  add column if not exists voided_at timestamptz null;

create or replace function void_active_session(
  p_session_id uuid,
  p_payment_method text,
  p_reason text,
  p_void_food boolean default false
)
returns sessions language plpgsql security definer set search_path = public as $$
declare
  s sessions;
  elapsed_minutes numeric;
  v_food_total integer;
  v_now timestamptz := now();
  oi record;
begin
  if not is_active_admin() then
    raise exception 'not authorized';
  end if;
  if p_payment_method not in ('cash','kbzpay','wave','other') then
    raise exception 'invalid payment method %', p_payment_method;
  end if;
  if p_reason is null or length(trim(p_reason)) = 0 then
    raise exception 'a reason is required';
  end if;

  select * into s from sessions where id = p_session_id and status = 'active' for update;
  if not found then
    raise exception 'session not found or already closed';
  end if;

  elapsed_minutes := greatest(0, extract(epoch from (v_now - s.started_at)) / 60);
  select coalesce(sum(line_total), 0) into v_food_total from order_items where session_id = s.id;

  if p_void_food then
    for oi in select menu_item_id, qty from order_items where session_id = s.id loop
      update menu_items set stock_qty = stock_qty + oi.qty where id = oi.menu_item_id;
      insert into stock_movements (menu_item_id, change, reason, session_id, created_by)
        values (oi.menu_item_id, oi.qty, 'adjustment', s.id, auth.uid());
    end loop;
    v_food_total := 0;
  end if;

  update sessions set
    status = 'closed',
    ended_at = v_now,
    billed_minutes = round(elapsed_minutes),
    waived_minutes = 0,
    time_charge = 0,
    food_total = v_food_total,
    total = v_food_total,
    payment_method = p_payment_method,
    paid_at = v_now,
    closed_by = auth.uid(),
    void_reason = p_reason,
    voided_by = auth.uid(),
    voided_at = v_now
  where id = s.id
  returning * into s;

  return s;
end;
$$;

create or replace function void_closed_session_time(
  p_session_id uuid,
  p_reason text,
  p_void_food boolean default false
)
returns sessions language plpgsql security definer set search_path = public as $$
declare
  s sessions;
  v_now timestamptz := now();
  v_food_total integer;
  oi record;
begin
  if not is_superadmin() then
    raise exception 'not authorized';
  end if;
  if p_reason is null or length(trim(p_reason)) = 0 then
    raise exception 'a reason is required';
  end if;

  select * into s from sessions
    where id = p_session_id and status = 'closed' and void_reason is null
    for update;
  if not found then
    raise exception 'session not found, still active, or already corrected';
  end if;

  v_food_total := s.food_total;

  if p_void_food then
    for oi in select menu_item_id, qty from order_items where session_id = s.id loop
      update menu_items set stock_qty = stock_qty + oi.qty where id = oi.menu_item_id;
      insert into stock_movements (menu_item_id, change, reason, session_id, created_by)
        values (oi.menu_item_id, oi.qty, 'adjustment', s.id, auth.uid());
    end loop;
    v_food_total := 0;
  end if;

  update sessions set
    time_charge = 0,
    food_total = v_food_total,
    total = v_food_total,
    void_reason = p_reason,
    voided_by = auth.uid(),
    voided_at = v_now
  where id = s.id
  returning * into s;

  return s;
end;
$$;
