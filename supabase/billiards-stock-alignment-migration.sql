-- ============================================================================
-- billiards-stock-alignment-migration.sql
--
-- Brings billiards stock/catalogue permissions in line with the game shop:
-- an active admin runs the counter (restock, enable/disable a menu item),
-- a superadmin manages the catalogue (add/rename/reprice/delete). Mirrors
-- game.set_stock / game.set_product_active
-- (MyaThida_Game/supabase/game-admin-permissions-migration.sql:147-221).
--
-- This deliberately REVERSES part of
-- PointSystem_AkoATP/billiards-permission-alignment-migration.sql, which had
-- made adjust_stock superadmin-only to match what was (at the time) believed
-- to be the game shop's rule. The game shop was since widened the other way
-- (game-admin-permissions-migration.sql) — a plain admin restocks and
-- toggles availability, only add/rename/reprice/delete stays superadmin.
-- This file makes billiards follow that.
--
-- NOT changed: menu_items INSERT/UPDATE/DELETE (add/rename/reprice) and
-- menu_categories writes stay superadmin-only, matching game's
-- products_write_superadmin. adjust_stock keeps its DELTA signature and
-- (restock/adjustment) whitelist — converting it to game's absolute-count
-- set_stock would be a UX rewrite, not a permission fix, and is out of scope.
--
-- IDEMPOTENT. Safe to re-run. Run after billiards-correct-session-migration.sql.
-- ============================================================================

set search_path to 'billiards', 'public';

do $$
begin
  if to_regclass('billiards.stock_movements') is null then
    raise exception 'billiards.stock_movements does not exist. Nothing was changed.';
  end if;
end $$;

-- ── 1. stock_movements: void_return reason + a note column ──────────────
-- note is used so a void's restock stops being indistinguishable from a
-- manual recount, matching game.stock_movements.note
-- (game-corrections-migration.sql:48-58).
alter table billiards.stock_movements
  add column if not exists note text;

do $$
declare
  v_constraint text;
begin
  select conname into v_constraint
    from pg_constraint
   where conrelid = 'billiards.stock_movements'::regclass
     and contype = 'c'
     and pg_get_constraintdef(oid) ilike '%reason%';

  if v_constraint is not null then
    execute format('alter table billiards.stock_movements drop constraint %I', v_constraint);
  end if;

  alter table billiards.stock_movements
    add constraint stock_movements_reason_check
    check (reason in ('sale', 'restock', 'adjustment', 'void_return'));
end $$;

-- ── 2. Void functions log the restock as void_return, with a note ───────
-- Byte-identical to the deployed bodies (billiards-schema-migration.sql:
-- 600-677 and 679-728) except the stock_movements insert.
create or replace function billiards.void_active_session(
  p_session_id uuid,
  p_payment_method text,
  p_reason text,
  p_void_food boolean default false
)
returns billiards.sessions language plpgsql security definer
set search_path to 'billiards', 'public' as $$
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
      insert into stock_movements (menu_item_id, change, reason, session_id, created_by, note)
        values (oi.menu_item_id, oi.qty, 'void_return', s.id, auth.uid(),
                'Restored by void of session ' || s.id::text);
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

create or replace function billiards.void_closed_session_time(
  p_session_id uuid,
  p_reason text,
  p_void_food boolean default false
)
returns billiards.sessions language plpgsql security definer
set search_path to 'billiards', 'public' as $$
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
      insert into stock_movements (menu_item_id, change, reason, session_id, created_by, note)
        values (oi.menu_item_id, oi.qty, 'void_return', s.id, auth.uid(),
                'Restored by retroactive void of session ' || s.id::text);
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

-- ── 3. adjust_stock: superadmin -> any active admin ──────────────────────
-- Byte-identical to the deployed body
-- (PointSystem_AkoATP/billiards-permission-alignment-migration.sql:46-76)
-- except the guard.
create or replace function billiards.adjust_stock(
  p_menu_item_id uuid,
  p_delta integer,
  p_reason text default 'adjustment'::text
)
returns billiards.menu_items
language plpgsql
security definer
set search_path to 'billiards', 'public'
as $function$
declare
  result menu_items;
begin
  if not coalesce(is_active_admin(), false) then
    raise exception 'not authorized';
  end if;
  if p_reason not in ('restock','adjustment') then
    raise exception 'invalid reason %', p_reason;
  end if;

  update menu_items set stock_qty = greatest(0, stock_qty + p_delta) where id = p_menu_item_id returning * into result;
  if not found then
    raise exception 'menu item not found';
  end if;

  insert into stock_movements (menu_item_id, change, reason, created_by)
    values (p_menu_item_id, p_delta, p_reason, auth.uid());

  return result;
end;
$function$;

revoke all on function billiards.adjust_stock(uuid, integer, text) from public, anon;
grant execute on function billiards.adjust_stock(uuid, integer, text) to authenticated, service_role;

-- ── 4. set_menu_item_active: new narrow RPC for any active admin ────────
-- Mirrors game.set_product_active (game-admin-permissions-migration.sql:
-- 203-218). RLS cannot restrict by column, and menu_items_update/_delete
-- stay superadmin-only (they also guard price/name), so this is its own
-- security-definer function that only ever touches `is_active`.
create or replace function billiards.set_menu_item_active(
  p_menu_item_id uuid,
  p_active       boolean
)
returns void language plpgsql security definer
set search_path to 'billiards', 'public' as $$
begin
  if not coalesce(is_active_admin(), false) then
    raise exception 'Only active staff can change item availability.' using errcode = '42501';
  end if;

  update menu_items set is_active = p_active where id = p_menu_item_id;
  if not found then
    raise exception 'Unknown menu item.' using errcode = '23503';
  end if;
end $$;

revoke all on function billiards.set_menu_item_active(uuid, boolean) from public, anon;
grant execute on function billiards.set_menu_item_active(uuid, boolean) to authenticated;

notify pgrst, 'reload schema';

-- ── VERIFY ────────────────────────────────────────────────────────────────
-- select conname, pg_get_constraintdef(oid) from pg_constraint
--  where conrelid = 'billiards.stock_movements'::regclass and contype = 'c';
-- -- expect the reason check to include 'void_return'
--
-- select column_name from information_schema.columns
--  where table_schema = 'billiards' and table_name = 'stock_movements' and column_name = 'note';
--
-- select proname from pg_proc
--  where pronamespace = 'billiards'::regnamespace
--    and proname in ('adjust_stock','set_menu_item_active','void_active_session','void_closed_session_time');
--
-- -- as a plain admin: should now succeed
-- select billiards.adjust_stock('<menu item id>', 5, 'restock');
-- select billiards.set_menu_item_active('<menu item id>', false);
-- -- as a plain admin: should still fail with 42501/not authorized
-- update billiards.menu_items set price = 999 where id = '<menu item id>';
-- select billiards.void_closed_session_time('<session id>', 'test', false);
