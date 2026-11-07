-- ============================================================
-- Billiards points: attach a customer to a session, earn on checkout.
--
-- Same design as the game shop (MyaThida_Game/supabase/game-points-migration.sql).
-- Needs, in the hub (PointSystem_AkoATP), in this order:
--   multi-business-points-migration.sql -> session-points-migration.sql
-- and here: billiards-gaming-parity-migration.sql.
--
-- The billiards rule is seeded OFF (public.point_rules, 0 points) until the
-- owner fills it in on the Pricing page, so after this runs nothing is
-- earned yet - sessions just start remembering their customer.
--
-- 1. billiards.sessions gets customer_id (+ name/phone copied for display)
--    and points_rule (frozen when the session first earns).
-- 2. One BEFORE trigger hands checkout, typed-in session, correction, void
--    and customer changes to public.sync_session_points(). Paid time is
--    billed_minutes (after waived blocks). A voided session earns nothing:
--    void_active_session keeps the played minutes in billed_minutes with a
--    zero charge, so eligibility is "closed and not voided", never minutes.
--    A points failure never stops checkout; entering the same phone again
--    re-syncs it.
-- 3. billiards.set_session_customer(): staff attach a registered customer by
--    phone while the table runs, or within 15 minutes of checkout if it has
--    none yet. Later changes: superadmin, audited.
--
-- Not handled on purpose: delete_closed_sessions (superadmin history
-- clean-up) keeps the points those sessions earned. Deleting old rows is
-- housekeeping, not a refund - use a void for that.
-- Safe to re-run.
-- ============================================================

do $$
begin
  if to_regprocedure('public.sync_session_points(text,uuid,uuid,boolean,integer,jsonb)') is null then
    raise exception 'Run the hub''s session-points-migration.sql first.';
  end if;
  if not exists (select 1 from information_schema.columns
                 where table_schema = 'billiards' and table_name = 'sessions' and column_name = 'is_recorded') then
    raise exception 'Run billiards-gaming-parity-migration.sql first.';
  end if;
end $$;

begin;

-- ------------------------------------------------------------
-- 1. Columns
-- ------------------------------------------------------------
alter table billiards.sessions
  add column if not exists customer_id    uuid references public.profiles(id) on delete set null,
  add column if not exists customer_name  text,
  add column if not exists customer_phone text,
  add column if not exists points_rule    jsonb;

create index if not exists billiards_sessions_customer_idx
  on billiards.sessions (customer_id) where customer_id is not null;

-- ------------------------------------------------------------
-- 2. Trigger: keep the ledger in step with the session
-- ------------------------------------------------------------
create or replace function billiards.sync_session_points_trg()
returns trigger
language plpgsql
security definer
set search_path = billiards, public
as $$
begin
  if tg_op = 'UPDATE'
     and new.customer_id    is not distinct from old.customer_id
     and new.status         is not distinct from old.status
     and new.billed_minutes is not distinct from old.billed_minutes
     and new.void_reason    is not distinct from old.void_reason then
    return new;   -- nothing that affects points changed (food, label, table chip...)
  end if;

  if new.customer_id is null and (tg_op = 'INSERT' or old.customer_id is null) then
    return new;   -- nobody to pay and nobody to take back from
  end if;

  begin
    new.points_rule := public.sync_session_points(
      'billiards', new.id, new.customer_id,
      new.status = 'closed' and new.void_reason is null,
      new.billed_minutes, new.points_rule);
  exception when others then
    -- Checkout must not stop because points did. Rolled back to here; the
    -- next change to this session (or the same phone again) re-syncs it.
    raise warning 'billiards points sync failed for session %: %', new.id, sqlerrm;
  end;
  return new;
end $$;

revoke all on function billiards.sync_session_points_trg() from public, anon, authenticated;

-- zz_: BEFORE triggers fire in name order; this must see the final row.
drop trigger if exists zz_billiards_session_points on billiards.sessions;
create trigger zz_billiards_session_points
  before insert or update on billiards.sessions
  for each row execute function billiards.sync_session_points_trg();

-- ------------------------------------------------------------
-- 3. Attaching a customer
-- ------------------------------------------------------------
create or replace function billiards.set_session_customer(p_session_id uuid, p_phone text)
returns jsonb
language plpgsql
security definer
set search_path = billiards, public
as $$
declare
  s        billiards.sessions%rowtype;
  v_table  text;
  v_id     uuid;
  v_name   text;
  v_phone  text;
  v_points int;
  v_late   boolean;
begin
  if not coalesce(billiards.is_active_admin(), false) then
    raise exception 'Not authorised to run billiards sessions.' using errcode = '42501';
  end if;

  select * into s from billiards.sessions where id = p_session_id for update;
  if not found then
    raise exception 'Unknown session.' using errcode = '23503';
  end if;
  if s.void_reason is not null then
    raise exception 'That session was voided. It cannot earn points.' using errcode = '23514';
  end if;

  if btrim(coalesce(p_phone, '')) <> '' then
    select c.id, c.username, c.phone into v_id, v_name, v_phone
      from public.find_customer_by_phone(p_phone) c
     limit 1;
    if v_id is null then
      raise exception 'No customer is registered with that phone number. Ask them to sign up first.'
        using errcode = 'P0002';
    end if;
  end if;

  -- Routine: running table, or a finished session with no customer yet that
  -- ended in the last 15 minutes. Anything else is a late change.
  v_late := s.status = 'closed'
            and not (s.customer_id is null
                     and coalesce(s.ended_at, s.paid_at) > now() - interval '15 minutes');
  if v_late and v_id is distinct from s.customer_id
     and not coalesce(billiards.is_superadmin(), false) then
    raise exception 'Only a superadmin can change the customer on a finished session.'
      using errcode = '42501';
  end if;

  if v_id is not distinct from s.customer_id then
    -- Same customer again: re-sync (repair path after a failed checkout sync).
    update billiards.sessions
       set points_rule = public.sync_session_points(
             'billiards', s.id, s.customer_id, s.status = 'closed' and s.void_reason is null,
             s.billed_minutes, s.points_rule)
     where id = s.id and s.customer_id is not null;
  else
    update billiards.sessions
       set customer_id = v_id, customer_name = v_name, customer_phone = v_phone
     where id = s.id;

    if v_late then
      select name into v_table from billiards.pool_tables where id = s.table_id;
      perform public.audit(
        'billiards', 'session.customer_set',
        format('%s the customer of a finished session on %s%s.',
               case when v_id is null then 'Removed' else 'Set' end,
               coalesce(v_table, 'a table'),
               case when v_id is null then '' else ' to ' || v_name end),
        'session', s.id::text, v_table,
        jsonb_build_object('from', s.customer_name, 'to', v_name),
        auth.uid());
    end if;
  end if;

  select coalesce(sum(points_delta), 0)::int into v_points
    from public.point_transactions
   where app = 'billiards' and source_session_id = s.id and customer_id = v_id;

  return jsonb_build_object('customer_id', v_id, 'username', v_name, 'phone', v_phone,
                            'points', v_points);
end $$;

revoke all on function billiards.set_session_customer(uuid, text) from public, anon;
grant execute on function billiards.set_session_customer(uuid, text) to authenticated, service_role;

commit;
