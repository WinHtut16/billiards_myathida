-- ============================================================================
-- 0007_me_rpc.sql
--
-- Perf: (app)/layout.tsx runs on every navigation, every server-action
-- revalidation, and every 10s useAutoRefresh() poll tick (see
-- src/lib/hooks/useAutoRefresh.ts). It currently does 3 separate reads in
-- parallel to answer 4 questions:
--   - getCurrentAdmin()  -> auth.getUser() [now getClaims(), no network] +
--                           a select on admins            (1 round trip)
--   - getSettings()      -> a select on app_settings      (1 round trip)
--   - isSuperadmin()     -> rpc(is_superadmin)             (1 round trip)
-- That's 4 Sydney round trips 2 waves deep (the admins select needs the
-- user id from getClaims/getUser first) on literally every render of the
-- app. billiards.me() collapses all four questions into one row from one
-- query.
--
-- OUT parameters, not `returns table(...)`: PostgREST hands back a single
-- JSON object rather than an array, exactly like checkout_session's
-- `returns sessions` and sessions_summary()'s OUT params (see
-- supabase/perf-rls-initplan-migration.sql) — the supabase-js call site
-- treats `data` as one object, no `.single()`/array-unwrap needed.
--
-- SECURITY INVOKER, not DEFINER: the two selects below (admins, app_settings)
-- must run under the calling admin's own RLS visibility, same as if the
-- client had run them separately. billiards.is_superadmin() is already
-- SECURITY DEFINER internally, so it does its own privilege elevation
-- regardless of this function's mode.
--
-- Correctness note (checked, not incidental): if the caller's own admins row
-- has is_active = false, RLS's settings_select policy (via is_active_admin())
-- denies them app_settings, so the join below returns zero rows and me()
-- returns NULL as a whole -- the same as "no admins row at all". Both cases
-- already hit the identical `if (!admin || !admin.is_active) redirect(...)`
-- in (app)/layout.tsx, so this collapses a distinction the layout was never
-- reading two different ways in the first place.
--
-- IDEMPOTENT (create or replace). Not yet applied to production -- see
-- AGENTS.md: this dev environment has no route to run it; the owner runs it
-- via the Supabase SQL Editor. src/lib/data/me.ts falls back to the previous
-- 3-call path on PGRST202 (function not found) until it's confirmed applied.
-- ============================================================================

create or replace function billiards.me(
  out full_name text,
  out is_active boolean,
  out is_superadmin boolean,
  out business_name text
)
language sql
stable
security invoker
set search_path to 'billiards', 'public'
as $$
  select a.full_name, a.is_active, billiards.is_superadmin(), s.business_name
  from billiards.admins a, billiards.app_settings s
  where a.id = auth.uid();
$$;
