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
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from admins where id = auth.uid() and is_active
  );
$$;

create or replace function is_superadmin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from admins where id = auth.uid() and is_active and role = 'superadmin'
  );
$$;

-- Lets any authenticated user change their own display language without
-- being able to touch role/is_active (those columns are superadmin-only).
create or replace function set_preferred_lang(lang text)
returns void language plpgsql security definer set search_path = public as $$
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
returns sessions language plpgsql security definer set search_path = public as $$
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
returns order_items language plpgsql security definer set search_path = public as $$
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
returns void language plpgsql security definer set search_path = public as $$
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
returns menu_items language plpgsql security definer set search_path = public as $$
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
