-- ============================================================================
-- phase1-audit-remediation.sql
--
-- Two fixes from the pre-launch security audit's Phase 1 (ground-truth
-- read against the live database). Both are additive/idempotent — safe to
-- run any time.
-- ============================================================================


-- ── 1. Recover billiards.delete_closed_sessions ─────────────────────────────
--
-- Called from src/app/actions/sessions.ts:170 and typed in
-- src/lib/types/database.ts:132, and granted to `authenticated` by
-- PointSystem_AkoATP/audit-money-migration.sql:307-309 — but no CREATE
-- FUNCTION for it existed in any of the three repos. It was evidently
-- created directly in the Supabase SQL editor at some point (consistent
-- with this file's own note above that migrations can't be applied from
-- this dev environment and are run by hand), and then never committed
-- anywhere.
--
-- This recovers it verbatim from the live production definition
-- (pg_get_functiondef, read 2026-09-06) so an authoritative function has a
-- source of truth that can be reviewed and restored. `create or replace`
-- is idempotent — running this against production changes nothing, since
-- it reproduces exactly what's already there.
--
-- Verified present and correct at recovery time:
--   - superadmin-only, NULL-safe: `if not coalesce(billiards.is_superadmin(), false)`
--   - >=7-day-in-the-past cutoff: `if p_to is null or p_to > now() - interval '7 days'`
--   - hard DELETE of billiards.sessions, with stock_movements.session_id
--     nulled first (no cascade on that FK) rather than deleted, so the
--     ledger row survives the session it belonged to
--   - writes an audit() row summarizing count + revenue deleted

create or replace function billiards.delete_closed_sessions(
  p_to   timestamptz,
  p_from timestamptz default null
)
returns integer
language plpgsql
security definer
set search_path to 'billiards', 'public'
as $function$
declare
  v_ids     uuid[];
  v_revenue numeric;
  v_count   integer;
begin
  if not coalesce(billiards.is_superadmin(), false) then
    raise exception 'Only a superadmin can delete sessions.' using errcode = '42501';
  end if;
  if p_to is null or p_to > now() - interval '7 days' then
    raise exception 'Cutoff must be at least 7 days in the past.' using errcode = '22023';
  end if;

  select array_agg(id), coalesce(sum(total), 0)
    into v_ids, v_revenue
    from billiards.sessions
   where status = 'closed'
     and paid_at < p_to
     and (p_from is null or paid_at >= p_from);

  v_count := coalesce(array_length(v_ids, 1), 0);
  if v_count = 0 then
    return 0;
  end if;

  -- stock_movements.session_id has no cascade, so the link is cleared first.
  -- The ledger row itself stays: what left the shelf is still true even after
  -- the session it belonged to is gone.
  update billiards.stock_movements set session_id = null where session_id = any(v_ids);
  delete from billiards.sessions where id = any(v_ids);

  perform public.audit(
    'billiards', 'sessions.bulk_deleted',
    format('Permanently deleted %s closed session(s)%s up to %s, worth %s MMK.',
           v_count,
           case when p_from is null then '' else ' from ' || p_from::date end,
           p_to::date, v_revenue),
    'session_range', null, null,
    jsonb_build_object('count', v_count, 'revenue', v_revenue, 'from', p_from, 'to', p_to)
  );

  return v_count;
end $function$;

revoke all on function billiards.delete_closed_sessions(timestamptz, timestamptz) from public, anon;
grant execute on function billiards.delete_closed_sessions(timestamptz, timestamptz) to authenticated;


-- ── 2. Tighten app_settings public SELECT ───────────────────────────────────
--
-- settings_select_public was `using (true)` — anon-readable pricing and
-- business_name — justified as "shown on the signed-out login screen"
-- (billiards-schema-migration.sql:362-363). That login screen does not
-- exist in this repo (auth lives on the hub, not here), so the
-- justification is stale. Tightened to match every other table's pattern:
-- active-staff-only.

drop policy if exists settings_select_public on billiards.app_settings;

create policy settings_select on billiards.app_settings
  for select using (billiards.is_active_admin());
