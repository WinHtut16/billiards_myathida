-- ============================================================================
-- perf-indexes-migration.sql
--
-- From a performance audit (2026-09-18): billiards-schema-migration.sql
-- creates exactly one non-PK/unique index (sessions_one_active_per_table).
-- Every FK below has none, so every lookup on it — the nested
-- `select("*, order_items(*)")` in getActiveSessions/getSessionDetail/
-- getClosedSessions (src/lib/data/sessions.ts), the report/dashboard scans
-- filtering `sessions.status`/ordering `paid_at`, and delete_closed_sessions'
-- FK-check + stock_movements.session_id null-out — is a sequential scan.
-- Harmless at today's row counts; grows linearly with the hall's trading
-- history and the bulk-delete path is the worst of it.
--
-- `create index if not exists` — idempotent, safe to re-run. Not CONCURRENTLY:
-- the Supabase SQL Editor runs each statement in an implicit transaction,
-- which CONCURRENTLY cannot run inside, and these tables are small enough
-- today that a plain create index's brief write-lock is not a concern.
-- ============================================================================

-- order_items.session_id: every session's line-item join (active sessions,
-- session detail, closed-session reports) filters on this.
create index if not exists order_items_session_id_idx
  on billiards.order_items (session_id);

-- order_items.menu_item_id: stock/menu reporting and delete_closed_sessions'
-- restock-on-void path join through this.
create index if not exists order_items_menu_item_id_idx
  on billiards.order_items (menu_item_id);

-- sessions(status, paid_at desc): getClosedSessions/getAllTimeSummary/
-- previewClosedSessionsRange/delete_closed_sessions all filter
-- status = 'closed' and either order by or range-filter paid_at.
create index if not exists sessions_status_paid_at_idx
  on billiards.sessions (status, paid_at desc);

-- stock_movements.session_id: delete_closed_sessions nulls this out per
-- deleted session (no cascade on this FK, by design — see
-- phase1-audit-remediation.sql); the export backup also filters on it.
create index if not exists stock_movements_session_id_idx
  on billiards.stock_movements (session_id);

-- stock_movements.menu_item_id: stock history/reporting per menu item.
create index if not exists stock_movements_menu_item_id_idx
  on billiards.stock_movements (menu_item_id);
