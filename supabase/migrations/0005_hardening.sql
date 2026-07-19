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
