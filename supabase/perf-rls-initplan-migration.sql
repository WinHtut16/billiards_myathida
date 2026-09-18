-- ============================================================================
-- perf-rls-initplan-migration.sql
--
-- From a performance audit (2026-09-18). Two independent changes, bundled
-- into one file because both are gated on the same db-tests run before
-- either touches production:
--
--   1. Every billiards RLS policy calls is_active_admin()/is_superadmin()
--      bare. Both are SECURITY DEFINER functions doing 2-3 subqueries each
--      (public.has_app_access/app_role, a billiards.admins lookup) — on an
--      unqualified call inside a policy, Postgres's planner is not
--      guaranteed to evaluate it once per statement; it can re-run per row.
--      Wrapping each call as a scalar subquery, `(select fn())`, is the
--      documented Supabase/Postgres pattern for making the planner treat it
--      as an initPlan — evaluated once and reused. This does not change what
--      any policy allows: every predicate below is byte-for-byte the same
--      boolean expression the current policy already evaluates, just wrapped.
--
--   2. billiards.sessions_summary(): getAllTimeSummary() and the /reports
--      all-time KPI currently pull every closed session's total/time_charge/
--      food_total to the client and sum in JS. One aggregate RPC replaces
--      that with a single row from Postgres. SECURITY INVOKER, not DEFINER —
--      it must run under the CALLING admin's own RLS visibility, the same as
--      a plain `select` on billiards.sessions would, not bypass it.
--
-- IDEMPOTENT. Safe to re-run. Not yet run against production — see
-- ../PointSystem_AkoATP/db-tests/run.sh (98-billiards-perf.sql) for the
-- checks this must pass first.
-- ============================================================================

begin;

-- ── 1. RLS initplan wrapping ─────────────────────────────────────────────────
-- ALTER POLICY only touches the clauses named; role bindings (the handful of
-- policies with an explicit `to authenticated`) and everything else about
-- each policy is left as-is.

alter policy admins_select_self on billiards.admins
  using (id = auth.uid() or (select billiards.is_superadmin()));
alter policy admins_update_superadmin on billiards.admins
  using ((select billiards.is_superadmin()))
  with check ((select billiards.is_superadmin()));

alter policy pool_tables_select on billiards.pool_tables
  using ((select billiards.is_active_admin()));
alter policy pool_tables_write_superadmin on billiards.pool_tables
  using ((select billiards.is_superadmin()))
  with check ((select billiards.is_superadmin()));

-- settings_select_public was replaced by settings_select in
-- phase1-audit-remediation.sql; this repo's own supabase/migrations/0001
-- still has the old name, but the live/tested policy is settings_select.
alter policy settings_select on billiards.app_settings
  using ((select billiards.is_active_admin()));
alter policy settings_update_superadmin on billiards.app_settings
  using ((select billiards.is_superadmin()))
  with check ((select billiards.is_superadmin()));

alter policy menu_categories_select on billiards.menu_categories
  using ((select billiards.is_active_admin()));
alter policy menu_categories_insert on billiards.menu_categories
  with check ((select billiards.is_superadmin()));
alter policy menu_categories_update on billiards.menu_categories
  using ((select billiards.is_superadmin()))
  with check ((select billiards.is_superadmin()));
alter policy menu_categories_delete on billiards.menu_categories
  using ((select billiards.is_superadmin()));

alter policy menu_items_select on billiards.menu_items
  using ((select billiards.is_active_admin()));
alter policy menu_items_insert on billiards.menu_items
  with check ((select billiards.is_superadmin()));
alter policy menu_items_update_superadmin on billiards.menu_items
  using ((select billiards.is_superadmin()))
  with check ((select billiards.is_superadmin()));
alter policy menu_items_delete_superadmin on billiards.menu_items
  using ((select billiards.is_superadmin()));

alter policy sessions_select on billiards.sessions
  using ((select billiards.is_active_admin()));
alter policy sessions_insert on billiards.sessions
  with check ((select billiards.is_active_admin()));

alter policy order_items_select on billiards.order_items
  using ((select billiards.is_active_admin()));

alter policy stock_movements_select on billiards.stock_movements
  using ((select billiards.is_active_admin()));
alter policy stock_movements_insert on billiards.stock_movements
  with check ((select billiards.is_superadmin()));

-- ── 2. sessions_summary aggregate RPC ────────────────────────────────────────
-- Same rank as an ordinary read: any active billiards admin, via
-- sessions_select's is_active_admin() — not superadmin-gated, matching
-- getAllTimeSummary()'s current callers (/reports, open to any admin).

-- OUT parameters, not `returns table(...)` — a `table(...)`/SETOF return
-- comes back from PostgREST as a JSON array even when the body is a bare
-- aggregate that can only ever produce one row, which would make the
-- supabase-js call site handle an array for no reason (and need `.single()`,
-- which does not type-check against this repo's hand-written, non-generated
-- Database type — see AGENTS.md on that file). OUT params make this a
-- single-row/composite return, exactly like checkout_session's `returns
-- sessions` — PostgREST hands back one JSON object, matching every other RPC
-- call in this codebase.
create or replace function billiards.sessions_summary(
  p_from timestamptz default null,
  p_to   timestamptz default null,
  out revenue numeric,
  out time_revenue numeric,
  out food_revenue numeric,
  out session_count integer
)
language sql
stable
security invoker
set search_path to 'billiards', 'public'
as $$
  select
    coalesce(sum(total), 0)       as revenue,
    coalesce(sum(time_charge), 0) as time_revenue,
    coalesce(sum(food_total), 0)  as food_revenue,
    count(*)::integer             as session_count
  from billiards.sessions
  where status = 'closed'
    and (p_from is null or paid_at >= p_from)
    and (p_to   is null or paid_at <  p_to);
$$;

-- Explicit revoke/grant, matching adjust_stock/delete_closed_sessions rather
-- than relying on billiards-schema-migration.sql's default-privilege grant to
-- anon — this returns numbers, not a per-row RLS-filtered set, so there is no
-- reason for a key with no session to be able to call it at all.
revoke all on function billiards.sessions_summary(timestamptz, timestamptz) from public, anon;
grant execute on function billiards.sessions_summary(timestamptz, timestamptz) to authenticated;

commit;

notify pgrst, 'reload schema';
