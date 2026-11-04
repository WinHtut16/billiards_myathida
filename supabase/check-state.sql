-- ============================================================================
-- check-state.sql  (READ-ONLY — changes nothing)
--
-- Run in the SQL Editor of the futsal project before applying
-- billiards-gaming-parity-migration.sql. Each row says whether one earlier
-- billiards migration is already live. Anything showing "missing" must be run
-- first, in the order listed.
-- ============================================================================

select step, migration, case when ok then 'applied' else 'missing' end as status
from (values
  (1, 'billiards-correct-session-migration.sql',
      to_regprocedure('billiards.correct_session(uuid,int,text)') is not null
      and to_regprocedure('billiards.bill_minutes(numeric,int,int,int,int)') is not null),
  (2, 'billiards-stock-alignment-migration.sql',
      exists (select 1 from information_schema.columns
               where table_schema = 'billiards' and table_name = 'stock_movements'
                 and column_name = 'note')
      and to_regprocedure('billiards.set_menu_item_active(uuid,boolean)') is not null),
  (3, 'perf-indexes-migration.sql (optional, speed only)',
      exists (select 1 from pg_indexes where schemaname = 'billiards'
               and indexname = 'sessions_status_paid_at_idx')),
  (4, 'perf-rls-initplan-migration.sql (optional, speed only)',
      to_regprocedure('billiards.sessions_summary(timestamptz,timestamptz)') is not null),
  (5, 'migrations/0007_me_rpc.sql (optional, speed only)',
      to_regprocedure('billiards.me()') is not null),
  (6, 'billiards-gaming-parity-migration.sql (this release)',
      to_regclass('billiards.pricing_tiers') is not null
      and to_regprocedure('billiards.open_session(uuid,text)') is not null)
) as t(step, migration, ok)
order by step;

-- Today's prices (the rate card is seeded from these).
select hourly_rate, min_minutes, increment_minutes, grace_minutes
  from billiards.app_settings where id = true;
