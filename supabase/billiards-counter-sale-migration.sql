-- ============================================================================
-- Counter sales: drinks and snacks sold to someone who is not playing.
--
-- A counter sale is a closed session with NO table. That one fact
-- (sessions.table_id is null) is the whole marker; there is no extra column.
-- It reuses everything a session already has: order_items for the lines,
-- stock_movements for the shelf, total/food_total for every revenue figure,
-- and the existing food-edit and void flows.
--
--   1. sessions.table_id becomes nullable, with a check that a row with no
--      table is closed and carries no time (billed_minutes and time_charge 0).
--   2. A guard trigger gives a readable error if anything tries to add time
--      or a table to a counter sale (correct_session, a direct update).
--      The check constraint alone would also stop it, but with a cryptic error.
--   3. billiards.record_counter_sale(p_items, p_label): one call, closed and
--      paid at once, stock taken off, audit row written. No payment method
--      (client decision, same as record_session).
--   4. billiards.sessions_summary(): session_count and table_revenue now
--      cover table sessions only, plus a new counter_count. revenue,
--      time_revenue and food_revenue still include counter sales.
--
-- Points need no change: a counter sale has no customer and 0 billed minutes,
-- so the zz_ points trigger posts nothing.
--
-- Additive. The live app keeps working before the new code ships: every
-- existing function still always sets table_id.
-- IDEMPOTENT. Safe to re-run.
-- ============================================================================

begin;

-- ── 1. Nullable table + shape rule ───────────────────────────────────────
alter table billiards.sessions alter column table_id drop not null;

alter table billiards.sessions drop constraint if exists sessions_counter_sale_shape;
alter table billiards.sessions add constraint sessions_counter_sale_shape
  check (
    table_id is not null
    or (status = 'closed'
        and coalesce(billed_minutes, 0) = 0
        and coalesce(time_charge, 0) = 0)
  );

comment on column billiards.sessions.table_id is
  'The pool table played on. NULL means a counter sale: drinks/snacks only,
   no table, no time (see billiards-counter-sale-migration.sql).';

-- ── 2. Guard: no time and no table on a counter sale ─────────────────────
create or replace function billiards.counter_sale_guard()
returns trigger
language plpgsql
set search_path = billiards, public as $$
begin
  if old.table_id is null and (
       new.table_id is not null
       or coalesce(new.billed_minutes, 0) <> 0
       or coalesce(new.time_charge, 0) <> 0
     ) then
    raise exception 'This is a counter sale. It has no table time to correct.'
      using errcode = '23514';
  end if;
  return new;
end $$;

drop trigger if exists counter_sale_guard on billiards.sessions;
create trigger counter_sale_guard
  before update on billiards.sessions
  for each row execute function billiards.counter_sale_guard();

-- ── 3. Record a counter sale ─────────────────────────────────────────────
create or replace function billiards.record_counter_sale(
  p_items jsonb,
  p_label text default null
)
returns uuid
language plpgsql security definer
set search_path = billiards, public as $$
declare
  v_session uuid;
  v_food    int := 0;
  v_lines   int := 0;
  v_item    jsonb;
  v_menu    menu_items%rowtype;
  v_qty     int;
  v_now     timestamptz := now();
  v_label   text := nullif(btrim(coalesce(p_label, '')), '');
begin
  if not coalesce(billiards.is_active_admin(), false) then
    raise exception 'Not authorised to record billiards sales.' using errcode = '42501';
  end if;
  if not exists (select 1 from admins where id = auth.uid()) then
    raise exception 'Your account has no billiards staff profile yet. Ask the owner to add you.'
      using errcode = '42501';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' then
    raise exception 'Add at least one item.' using errcode = '22023';
  end if;

  insert into sessions (
    table_id, started_at, ended_at, status, actual_minutes, billed_minutes,
    waived_minutes, time_charge, food_total, total, paid_at, opened_by, closed_by,
    label, is_recorded
  ) values (
    null, v_now, v_now, 'closed', 0, 0,
    0, 0, 0, 0, v_now, auth.uid(), auth.uid(),
    v_label, true
  ) returning id into v_session;

  for v_item in select * from jsonb_array_elements(p_items)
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

    v_food  := v_food + v_menu.price * v_qty;
    v_lines := v_lines + 1;
  end loop;

  -- An empty sale is a mistake, not a record. Raising rolls the insert back.
  if v_lines = 0 then
    raise exception 'Add at least one item.' using errcode = '22023';
  end if;

  update sessions set food_total = v_food, total = v_food where id = v_session;

  -- Swallowed like record_session's: the till must not stop because the log did.
  begin
    perform public.audit(
      'billiards', 'session.counter_sale',
      format('Recorded a counter sale for %s.', v_food),
      'session', v_session::text, 'Counter sale',
      jsonb_build_object('food_total', v_food, 'total', v_food, 'lines', v_lines, 'label', v_label),
      auth.uid()
    );
  exception when others then
    raise warning 'record_counter_sale audit failed for session %: %', v_session, sqlerrm;
  end;

  return v_session;
end $$;

revoke all on function billiards.record_counter_sale(jsonb, text) from public, anon;
grant execute on function billiards.record_counter_sale(jsonb, text) to authenticated;

-- ── 4. Summary: tables-only count and average ────────────────────────────
-- OUT parameters change, so the old function has to go first.
drop function if exists billiards.sessions_summary(timestamptz, timestamptz);

create function billiards.sessions_summary(
  p_from timestamptz default null,
  p_to   timestamptz default null,
  out revenue       numeric,
  out time_revenue  numeric,
  out food_revenue  numeric,
  out session_count integer,
  out table_revenue numeric,
  out counter_count integer
)
language sql
stable
security invoker
set search_path to 'billiards', 'public'
as $$
  select
    coalesce(sum(total), 0)                                      as revenue,
    coalesce(sum(time_charge), 0)                                as time_revenue,
    coalesce(sum(food_total), 0)                                 as food_revenue,
    (count(*) filter (where table_id is not null))::integer      as session_count,
    coalesce(sum(total) filter (where table_id is not null), 0)  as table_revenue,
    (count(*) filter (where table_id is null))::integer          as counter_count
  from billiards.sessions
  where status = 'closed'
    and (p_from is null or paid_at >= p_from)
    and (p_to   is null or paid_at <  p_to);
$$;

revoke all on function billiards.sessions_summary(timestamptz, timestamptz) from public, anon;
grant execute on function billiards.sessions_summary(timestamptz, timestamptz) to authenticated;

commit;

notify pgrst, 'reload schema';
