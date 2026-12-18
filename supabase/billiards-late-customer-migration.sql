-- ============================================================
-- billiards-late-customer-migration.sql
--
-- Run in the FUTSAL Supabase project, after billiards-points-migration.sql.
-- SAFE TO RE-RUN: yes. Run it BEFORE deploying the code that uses it.
--
-- Staff forgot the customer's phone and the session is already finished
-- (client decision, 2026-12-18):
--   * any active staff may ADD a missing customer for 7 days after the end;
--   * after 7 days, or to CHANGE or REMOVE a customer: superadmin only;
--   * anything later than 15 minutes is written to the audit log.
-- Before this, staff had 15 minutes and no screen offered it.
--
-- Also refused: a counter sale (no time played, nothing to earn), and a late
-- add while points are switched off - the "off" rule would be frozen on the
-- session, so it could never earn afterwards.
--
-- Only billiards.set_session_customer() changes. If billiards-points-migration.sql
-- is ever run again, run this file again after it.
-- ============================================================

do $$
begin
  if to_regprocedure('billiards.set_session_customer(uuid,text)') is null then
    raise exception 'Run billiards-points-migration.sql first.';
  end if;
end $$;

begin;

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
  v_ended  timestamptz;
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

  if s.table_id is null and v_id is not null then
    raise exception 'That was a counter sale with no time played. It cannot earn points.' using errcode = '23514';
  end if;

  -- Routine: a running session, or adding a missing customer within 15
  -- minutes of the end. Anything later on a finished session is "late":
  -- audited. Staff may still ADD a missing customer for 7 days; changing or
  -- removing one, or adding after that, is the owner's.
  v_ended := coalesce(s.ended_at, s.paid_at);
  v_late  := s.status = 'closed'
             and not (s.customer_id is null and coalesce(v_ended > now() - interval '15 minutes', false));
  if v_late and v_id is distinct from s.customer_id and not coalesce(billiards.is_superadmin(), false) then
    if s.customer_id is not null then
      raise exception 'Only a superadmin can change the customer on a finished session.'
        using errcode = '42501';
    end if;
    if not coalesce(v_ended > now() - interval '7 days', false) then
      raise exception 'That session finished more than 7 days ago. Only a superadmin can add a customer now.'
        using errcode = '42501';
    end if;
  end if;

  if v_late and v_id is not null and v_id is distinct from s.customer_id and s.points_rule is null
     and not coalesce((select is_active from public.point_rules where app = 'billiards'), false) then
    raise exception 'Points are switched off. Switch them on before adding a customer to a finished session.'
      using errcode = '23514';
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

notify pgrst, 'reload schema';
