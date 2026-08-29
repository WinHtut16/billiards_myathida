-- ============================================================
-- billiards-schema-migration.sql
--
-- Moves the billiards POS into the FUTSAL Supabase project, under its own
-- `billiards` schema. Run this in the SQL Editor of the futsal project
-- (mmyjtvlnuizpwktpkuij) AFTER app-access-migration.sql.
--
-- Why a schema rather than a second project: the free tier allows two active
-- projects and both slots are taken, so the game shop has nowhere to go. It
-- also means all three businesses share one auth.users, which is what lets one
-- login cover them. And free projects pause after seven days idle - folding
-- billiards into the project with real daily traffic means it can never
-- silently pause on the client mid-shift.
--
-- GENERATED from supabase/migrations/0001..0006 in the billiards repo, with two
-- mechanical changes and one deliberate one:
--   * every `set search_path = public` widened to `billiards, public`
--   * objects created into `billiards` via the session search_path below
--   * is_active_admin()/is_superadmin() rebound to the shared grants (bottom)
-- Do not hand-edit the middle section; regenerate it if those migrations change.
--
-- SAFE TO RE-RUN? No. It creates tables and seeds them. To start over:
--   drop schema billiards cascade;  -- destroys all billiards data
-- ============================================================

-- ── Refuse to run in the wrong project ──────────────────────────────────────
-- This belongs in the FUTSAL project (mmyjtvlnuizpwktpkuij), which holds the
-- shared auth.users and the app_access grants. Running it in the old billiards
-- project (bvxovbuvqdqsvbpahrsy) would create the schema successfully and then
-- fail later in ways that point nowhere near the cause, because the helpers it
-- binds to do not exist there.
--
-- Checked before anything is created, so a wrong-project run changes nothing.
do $$
begin
  if to_regclass('public.app_access') is null
     or to_regprocedure('public.has_app_access(text)') is null
     or to_regprocedure('public.app_role(text)') is null then
    raise exception
      'Wrong project. This must run in the futsal Supabase project, where app-access-migration.sql has already been applied. Nothing was created.';
  end if;

  if to_regclass('billiards.sessions') is not null then
    raise exception
      'The billiards schema already exists here. This migration is not re-runnable - to start over, run: drop schema billiards cascade;';
  end if;
end $$;

create schema if not exists billiards;

-- PostgREST needs to see the schema. This alone is not enough: also add
-- `billiards` to Settings > API > Exposed schemas in the dashboard, or the
-- client's db:{schema:'billiards'} calls come back as 404s.
grant usage on schema billiards to anon, authenticated, service_role;
alter default privileges in schema billiards
  grant all on tables to anon, authenticated, service_role;
alter default privileges in schema billiards
  grant all on functions to anon, authenticated, service_role;
alter default privileges in schema billiards
  grant all on sequences to anon, authenticated, service_role;

-- Unqualified CREATEs below land in the first schema on this path.
set search_path = billiards, public;

-- ========================================================================
-- from supabase/migrations/0001_init.sql
-- ========================================================================
-- Billiards POS schema
-- Roles: 'superadmin' | 'admin'. Auth handled by Supabase Auth (auth.users).

create table admins (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  role text not null check (role in ('superadmin','admin')),
  preferred_lang text not null default 'en' check (preferred_lang in ('en','my')),
  is_active boolean not null default true,
  created_by uuid references admins(id),
  created_at timestamptz not null default now()
);

create table pool_tables (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  display_order int not null default 0,
  is_active boolean not null default true
);

create table app_settings (
  id boolean primary key default true check (id),
  business_name text not null default 'MyaThida Billiards',
  currency text not null default 'MMK',
  hourly_rate integer not null default 5000,
  min_minutes integer not null default 30,
  increment_minutes integer not null default 10
);

create table menu_categories (
  id uuid primary key default gen_random_uuid(),
  name_en text not null,
  name_my text not null,
  display_order int not null default 0
);

create table menu_items (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references menu_categories(id),
  name_en text not null,
  name_my text not null,
  price integer not null check (price >= 0),
  stock_qty integer not null default 0 check (stock_qty >= 0),
  low_stock_threshold integer not null default 10,
  is_active boolean not null default true
);

create table sessions (
  id uuid primary key default gen_random_uuid(),
  table_id uuid not null references pool_tables(id),
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  status text not null default 'active' check (status in ('active','closed')),
  billed_minutes integer,
  time_charge integer,
  food_total integer not null default 0,
  total integer,
  payment_method text check (payment_method in ('cash','kbzpay','wave','other')),
  paid_at timestamptz,
  opened_by uuid not null references admins(id),
  closed_by uuid references admins(id)
);

-- Only one active session per table at a time.
create unique index sessions_one_active_per_table
  on sessions (table_id) where (status = 'active');

create table order_items (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references sessions(id) on delete cascade,
  menu_item_id uuid not null references menu_items(id),
  name_en text not null,
  name_my text not null,
  unit_price integer not null,
  qty integer not null check (qty > 0),
  line_total integer generated always as (unit_price * qty) stored,
  created_at timestamptz not null default now()
);

create table stock_movements (
  id uuid primary key default gen_random_uuid(),
  menu_item_id uuid not null references menu_items(id),
  change integer not null,
  reason text not null check (reason in ('sale','restock','adjustment')),
  session_id uuid references sessions(id),
  created_by uuid references admins(id),
  created_at timestamptz not null default now()
);

insert into app_settings (id) values (true);

-- ---------------------------------------------------------------------
-- Helper functions
-- ---------------------------------------------------------------------

create or replace function is_active_admin()
returns boolean language sql stable security definer set search_path = billiards, public as $$
  select exists (
    select 1 from admins where id = auth.uid() and is_active
  );
$$;

create or replace function is_superadmin()
returns boolean language sql stable security definer set search_path = billiards, public as $$
  select exists (
    select 1 from admins where id = auth.uid() and is_active and role = 'superadmin'
  );
$$;

-- Lets any authenticated user change their own display language without
-- being able to touch role/is_active (those columns are superadmin-only).
create or replace function set_preferred_lang(lang text)
returns void language plpgsql security definer set search_path = billiards, public as $$
begin
  if lang not in ('en','my') then
    raise exception 'invalid language %', lang;
  end if;
  update admins set preferred_lang = lang where id = auth.uid();
end;
$$;

-- Atomically closes a session: computes the bill from current settings +
-- order_items server-side so the amount can't be manipulated by the client.
create or replace function checkout_session(p_session_id uuid, p_payment_method text)
returns sessions language plpgsql security definer set search_path = billiards, public as $$
declare
  s sessions;
  st app_settings;
  elapsed_minutes numeric;
  v_billed_minutes integer;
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
  v_billed_minutes := greatest(st.min_minutes, ceil(elapsed_minutes / st.increment_minutes) * st.increment_minutes);
  v_time_charge := round(st.hourly_rate * v_billed_minutes / 60.0);

  select coalesce(sum(line_total), 0) into v_food_total from order_items where session_id = s.id;

  update sessions set
    status = 'closed',
    ended_at = v_now,
    billed_minutes = v_billed_minutes,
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

-- Adds an item to an active session's order, decrementing stock in the
-- same transaction so two staff devices can't oversell an item.
create or replace function add_order_item(p_session_id uuid, p_menu_item_id uuid, p_qty integer default 1)
returns order_items language plpgsql security definer set search_path = billiards, public as $$
declare
  item menu_items;
  existing order_items;
  result order_items;
begin
  if not is_active_admin() then
    raise exception 'not authorized';
  end if;
  if not exists (select 1 from sessions where id = p_session_id and status = 'active') then
    raise exception 'session not active';
  end if;

  select * into item from menu_items where id = p_menu_item_id and is_active for update;
  if not found then
    raise exception 'menu item not found';
  end if;
  if item.stock_qty < p_qty then
    raise exception 'insufficient stock';
  end if;

  update menu_items set stock_qty = stock_qty - p_qty where id = item.id;
  insert into stock_movements (menu_item_id, change, reason, session_id, created_by)
    values (item.id, -p_qty, 'sale', p_session_id, auth.uid());

  select * into existing from order_items where session_id = p_session_id and menu_item_id = p_menu_item_id;
  if found then
    update order_items set qty = qty + p_qty where id = existing.id returning * into result;
  else
    insert into order_items (session_id, menu_item_id, name_en, name_my, unit_price, qty)
      values (p_session_id, item.id, item.name_en, item.name_my, item.price, p_qty)
      returning * into result;
  end if;

  return result;
end;
$$;

-- Removes one unit of an item from an active session's order, restoring stock.
create or replace function remove_order_item(p_session_id uuid, p_menu_item_id uuid, p_qty integer default 1)
returns void language plpgsql security definer set search_path = billiards, public as $$
declare
  existing order_items;
begin
  if not is_active_admin() then
    raise exception 'not authorized';
  end if;
  if not exists (select 1 from sessions where id = p_session_id and status = 'active') then
    raise exception 'session not active';
  end if;

  select * into existing from order_items where session_id = p_session_id and menu_item_id = p_menu_item_id;
  if not found then
    return;
  end if;

  update menu_items set stock_qty = stock_qty + least(p_qty, existing.qty) where id = p_menu_item_id;
  insert into stock_movements (menu_item_id, change, reason, session_id, created_by)
    values (p_menu_item_id, least(p_qty, existing.qty), 'adjustment', p_session_id, auth.uid());

  if existing.qty <= p_qty then
    delete from order_items where id = existing.id;
  else
    update order_items set qty = qty - p_qty where id = existing.id;
  end if;
end;
$$;

-- Manual stock adjustment (restock or correction) from the /menu screen.
-- Kept separate from the 'sale' reason used by add_order_item/remove_order_item.
create or replace function adjust_stock(p_menu_item_id uuid, p_delta integer, p_reason text default 'adjustment')
returns menu_items language plpgsql security definer set search_path = billiards, public as $$
declare
  result menu_items;
begin
  if not is_active_admin() then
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
$$;

-- ---------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------

alter table admins enable row level security;
alter table pool_tables enable row level security;
alter table app_settings enable row level security;
alter table menu_categories enable row level security;
alter table menu_items enable row level security;
alter table sessions enable row level security;
alter table order_items enable row level security;
alter table stock_movements enable row level security;

-- admins: everyone can read their own row; superadmins can read/update all.
-- Inserts happen only via the service-role key (superadmin seed script /
-- admin-creation server action), so there is no INSERT policy here.
create policy admins_select_self on admins for select
  using (id = auth.uid() or is_superadmin());
create policy admins_update_superadmin on admins for update
  using (is_superadmin()) with check (is_superadmin());

-- pool_tables: readable by any active admin; only superadmins configure them.
create policy pool_tables_select on pool_tables for select using (is_active_admin());
create policy pool_tables_write_superadmin on pool_tables for all
  using (is_superadmin()) with check (is_superadmin());

-- app_settings: publicly readable (business name/currency shown on the
-- signed-out login screen); only superadmins edit.
create policy settings_select_public on app_settings for select using (true);
create policy settings_update_superadmin on app_settings for update
  using (is_superadmin()) with check (is_superadmin());

-- menu: both roles can manage the menu and stock day-to-day.
create policy menu_categories_all on menu_categories for all
  using (is_active_admin()) with check (is_active_admin());
create policy menu_items_all on menu_items for all
  using (is_active_admin()) with check (is_active_admin());

-- sessions / order_items: both roles operate the POS.
-- (checkout, add/remove order items happen via the SECURITY DEFINER
-- functions above so stock and totals stay consistent.)
create policy sessions_all on sessions for all
  using (is_active_admin()) with check (is_active_admin());
create policy order_items_select on order_items for select using (is_active_admin());

create policy stock_movements_select on stock_movements for select using (is_active_admin());
create policy stock_movements_insert on stock_movements for insert with check (is_active_admin());

-- ---------------------------------------------------------------------
-- Realtime
-- ---------------------------------------------------------------------
alter publication supabase_realtime add table sessions;
alter publication supabase_realtime add table order_items;
alter publication supabase_realtime add table menu_items;

-- ========================================================================
-- from supabase/migrations/0002_seed.sql
-- ========================================================================
-- Seed data: 3 pool tables, menu categories & items.
-- Prices are illustrative — the client is still surveying rates; edit
-- via /settings (table rate) and /menu (item prices) once decided.

insert into pool_tables (name, display_order) values
  ('Pool Table 1', 1),
  ('Pool Table 2', 2),
  ('Pool Table 3', 3);

with cats as (
  insert into menu_categories (name_en, name_my, display_order) values
    ('Drinks', 'အချိုရည်', 1),
    ('Snacks', 'အဆာပြေ', 2),
    ('Food', 'အစားအစာ', 3)
  returning id, name_en
)
insert into menu_items (category_id, name_en, name_my, price, stock_qty, low_stock_threshold)
select c.id, v.name_en, v.name_my, v.price, v.stock_qty, v.low_stock_threshold
from cats c
join (values
  ('Drinks', 'Drinking Water', 'သောက်ရေ', 500, 64, 12),
  ('Drinks', 'Myanmar Beer', 'မြန်မာဘီယာ', 3000, 9, 12),
  ('Drinks', 'Coca-Cola', 'ကိုကာကိုလာ', 1000, 38, 12),
  ('Drinks', 'Green Tea', 'လက်ဖက်ရည်စိမ်း', 300, 50, 10),
  ('Drinks', 'Red Bull', 'ရက်ဘူး', 1500, 6, 10),
  ('Drinks', 'Coffee', 'ကော်ဖီ', 1000, 28, 8),
  ('Snacks', 'Roasted Peanuts', 'မြေပဲလှော်', 1500, 20, 8),
  ('Snacks', 'Potato Chips', 'အာလူးကြော်', 1000, 24, 8),
  ('Snacks', 'Samosa', 'စမူဆာ', 500, 33, 10),
  ('Food', 'Fried Rice', 'ထမင်းကြော်', 3500, 16, 5),
  ('Food', 'Fried Noodles', 'ခေါက်ဆွဲကြော်', 3000, 13, 5)
) as v(cat_name, name_en, name_my, price, stock_qty, low_stock_threshold)
on v.cat_name = c.name_en;

update app_settings set business_name = 'MyaThida Billiards' where id = true;

-- ========================================================================
-- from supabase/migrations/0003_billing_grace_waive.sql
-- ========================================================================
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
returns sessions language plpgsql security definer set search_path = billiards, public as $$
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

-- ========================================================================
-- from supabase/migrations/0004_admin_phone.sql
-- ========================================================================
-- Phone-based admin accounts.
--
-- Non-tech admin staff don't manage real email accounts, so admins are
-- created by name + phone number instead. Supabase Auth still needs an
-- email string internally; a synthetic one (<phone>@myathida.local, built
-- in src/lib/phone.ts) is used as the Auth identity. Superadmins keep real
-- email and the existing forgot-password flow.

alter table admins
  add column if not exists phone text unique;

-- Lets a signed-in admin/superadmin update their own name/phone without
-- touching role/is_active. Mirrors the existing set_preferred_lang pattern
-- (no self-UPDATE RLS policy exists on admins; this is the escape hatch).
create or replace function update_own_profile(p_full_name text, p_phone text)
returns void language plpgsql security definer set search_path = billiards, public as $$
begin
  update admins set full_name = p_full_name, phone = p_phone where id = auth.uid();
end;
$$;

-- ========================================================================
-- from supabase/migrations/0005_hardening.sql
-- ========================================================================
-- Pre-launch hardening: pricing-settings sanity constraints + RLS tightening.
--
-- (1) app_settings: min_minutes / increment_minutes must be >= 1. A 0 here
--     divides-by-zero in checkout_session (table becomes un-closable) and
--     produces an infinite running estimate in computeBill.
-- (2) RLS: the "only superadmins edit/delete menu items" and "bills aren't
--     hand-editable" rules previously lived only in the server actions, while
--     the base-table policies allowed ANY active admin to write directly via
--     the REST/JS API. Tighten the policies to match the intended model.

-- ---------------------------------------------------------------------
-- (1) Pricing settings guards
-- ---------------------------------------------------------------------
alter table app_settings
  add constraint app_settings_min_minutes_positive check (min_minutes >= 1),
  add constraint app_settings_increment_minutes_positive check (increment_minutes >= 1);

-- ---------------------------------------------------------------------
-- (2) RLS tightening
-- ---------------------------------------------------------------------

-- sessions: active admins may read and open (insert) sessions. Closing a
-- session goes through the checkout_session SECURITY DEFINER function, and
-- bulk-delete uses the service role — both bypass RLS — so there is no need
-- for a general UPDATE/DELETE policy. Removing it stops an admin from
-- hand-editing a bill (e.g. `update sessions set total = 0`) via the API.
drop policy if exists sessions_all on sessions;
create policy sessions_select on sessions for select using (is_active_admin());
create policy sessions_insert on sessions for insert with check (is_active_admin());

-- menu_items: active admins may read and add items; day-to-day stock changes
-- go through the adjust_stock SECURITY DEFINER function (bypasses RLS). But
-- editing an item (price/name) and deleting it are superadmin-only — matching
-- deleteMenuItem/updateMenuItem's server-side guard, now enforced in the DB.
drop policy if exists menu_items_all on menu_items;
create policy menu_items_select on menu_items for select using (is_active_admin());
create policy menu_items_insert on menu_items for insert with check (is_active_admin());
create policy menu_items_update_superadmin on menu_items for update
  using (is_superadmin()) with check (is_superadmin());
create policy menu_items_delete_superadmin on menu_items for delete
  using (is_superadmin());

-- ========================================================================
-- from supabase/migrations/0006_void_session_time.sql
-- ========================================================================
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
returns sessions language plpgsql security definer set search_path = billiards, public as $$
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
returns sessions language plpgsql security definer set search_path = billiards, public as $$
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


-- ============================================================
-- Rebind authorization to the shared, per-business grants.
--
-- Replaces the two local helpers. Everything else - every RLS policy, every
-- SECURITY DEFINER function - calls these two by name and so needs no change.
--
-- The `admins` table deliberately SURVIVES. sessions.opened_by and
-- stock_movements.created_by hold not-null FKs to it, so it is the local staff
-- directory and dropping it would take the session history with it. What
-- changes is that its `role` column is no longer authoritative: rank now comes
-- from public.app_role('billiards').
--
-- CONSEQUENCE worth knowing: granting someone billiards access in app_access is
-- necessary but not sufficient to let them OPEN a table - they also need an
-- `admins` row, or the opened_by foreign key rejects the insert. The staff
-- screen must create both together.
-- ============================================================

-- Can this person use the billiards POS at all?
-- Both conditions matter: the shared grant is the gate, and the local
-- soft-delete still locks out a removed staff member even if a stale grant
-- lingers.
create or replace function billiards.is_active_admin()
returns boolean language sql stable security definer
set search_path = billiards, public as $$
  -- has_app_access() is built from EXISTS, so it is already NOT NULL; the
  -- coalesce below is belt and braces so this cannot regress the way
  -- is_superadmin() did.
  select coalesce(public.has_app_access('billiards'), false)
     and not exists (
       select 1 from billiards.admins
       where id = auth.uid() and is_active = false
     );
$$;

-- Rank within billiards specifically. A global superadmin passes; so does
-- someone granted 'superadmin' for billiards alone, which is the point of the
-- per-business model - the hall manager can run the hall without inheriting the
-- power to purge futsal bookings.
-- The coalesce is load-bearing, not defensive tidying.
--
-- public.app_role() returns NULL for someone with no access to this business,
-- so `app_role(...) = 'superadmin'` is NULL rather than FALSE. Several callers
-- are plpgsql guards shaped like:
--
--     if not is_superadmin() then raise exception '...'; end if;
--
-- and `not NULL` is NULL, so the IF is not true, the raise never fires, and the
-- superadmin-only operation proceeds. Verified against this exact schema before
-- the coalesce was added: an account with NO billiards grant successfully ran
-- void_closed_session_time and zeroed a closed session's takings. The original
-- function used `select exists(...)`, which can never be NULL - this hazard was
-- introduced by rebinding to app_role, and coalesce is what removes it.
--
-- Any future helper here that feeds a plpgsql guard must be NOT NULL too.
create or replace function billiards.is_superadmin()
returns boolean language sql stable security definer
set search_path = billiards, public as $$
  select coalesce(public.app_role('billiards') = 'superadmin', false)
     and not exists (
       select 1 from billiards.admins
       where id = auth.uid() and is_active = false
     );
$$;

-- ============================================================
-- Drop the superseded 2-argument checkout_session.
--
-- 0003 added the grace/waive version as checkout_session(uuid, text, integer)
-- with a defaulted third argument. Because that is a different signature,
-- `create or replace` created a SECOND function rather than replacing the
-- original - and nothing ever dropped it. Both still exist in the current
-- billiards project.
--
-- Two reasons to remove it while the schema is being rebuilt anyway:
--
--   * Ambiguity. Calling with two arguments now matches both candidates and
--     fails with "function is not unique". The app always passes all three
--     (src/app/actions/sessions.ts), so this has never bitten - it just waits
--     for the first two-argument caller.
--   * A second, reachable billing implementation. The old one is SECURITY
--     DEFINER, is exposed over PostgREST by name, and predates grace_minutes
--     and the waive cap, so it bills by the superseded rules. AGENTS.md asks
--     that computeBill stay in sync with checkout_session; that is not really
--     possible while there are two of them.
-- ============================================================
drop function if exists billiards.checkout_session(uuid, text);

reset search_path;
