-- 0005_undo_checkin.sql
-- Backs the elder home screen's short undo window after a check-in tap.
-- Same SECURITY DEFINER + guarded-UPDATE pattern as submit_checkin /
-- resolve_alert: the informative pre-checks below exist only to give the
-- client a specific error message, the actual correctness guarantee is the
-- single guarded UPDATE's WHERE clause, which re-validates everything
-- atomically at the moment it runs.

-- ---------------------------------------------------------------------------
-- undo_checkin: reverts a cycle the elder JUST resolved via their own tap
-- (never a contact's phone/in-person resolution), within a short window of
-- resolved_at. v1 simplification: always reverts to 'pending' with
-- next_action_at recomputed from checkin_rules as if the check-in never
-- happened, rather than restoring whatever exact status preceded it — the
-- cycle can only have been 'pending' or 'reminded' at that point anyway, and
-- both cases fully re-arm correctly from 'pending' (worst case: one extra
-- reminder notification fires that wouldn't have under the 'reminded'
-- state, which is a harmless, conservative outcome for a wellbeing check-in
-- app). The undone checkins row is deleted rather than voided in place — no
-- void/undone_at column exists on checkins in this v1 schema — and the undo
-- itself is recorded as a state_transition in alert_events, which is what
-- carries the audit trail forward.
-- ---------------------------------------------------------------------------
create function public.undo_checkin(p_cycle_id uuid)
returns public.checkin_cycles
language plpgsql
security definer
set search_path = public
as $$
declare
  v_undo_window constant interval := interval '5 minutes';
  v_user_id uuid := auth.uid();
  v_cycle checkin_cycles;
  v_member circle_members;
  v_rule checkin_rules;
  v_window_start_ts timestamptz;
  v_new_next_action_at timestamptz;
  v_updated checkin_cycles;
  v_deleted_checkin_id uuid;
begin
  if v_user_id is null then
    raise exception 'not authenticated';
  end if;

  select * into v_cycle from checkin_cycles where id = p_cycle_id;
  if not found then
    raise exception 'cycle not found';
  end if;

  select cm.* into v_member
  from circle_members cm
  where cm.circle_id = v_cycle.circle_id
    and cm.user_id = v_user_id
    and cm.role = 'elder'
    and cm.active
    and cm.removed_at is null
  limit 1;

  if not found then
    raise exception 'not the active elder on this circle';
  end if;

  -- Informative pre-checks (not the correctness guarantee — see header).
  if v_cycle.status <> 'resolved' or v_cycle.resolution_method <> 'checkin'
     or v_cycle.resolved_by <> v_member.id then
    raise exception 'this cycle was not resolved by your own check-in, so it cannot be undone';
  end if;

  if v_cycle.resolved_at is null or v_cycle.resolved_at <= now() - v_undo_window then
    raise exception 'the undo window has expired';
  end if;

  select * into v_rule from checkin_rules where circle_id = v_cycle.circle_id;
  if not found then
    raise exception 'no check-in rules configured for this circle';
  end if;

  v_window_start_ts := (v_cycle.cycle_date::text || ' ' || v_rule.window_start_local::text)::timestamp
    at time zone v_rule.timezone;
  v_new_next_action_at := v_window_start_ts + make_interval(mins => v_rule.reminder_offset_min);

  -- The actual guard: re-checks status/method/owner/window atomically at
  -- update time, so a second undo call (or one racing a fresh check-in /
  -- resolve_alert / tick escalation) can't double-revert or clobber a
  -- newer, unrelated resolution.
  update checkin_cycles
  set status = 'pending',
      resolution_method = null,
      resolved_at = null,
      resolved_by = null,
      next_action_at = v_new_next_action_at
  where id = p_cycle_id
    and status = 'resolved'
    and resolution_method = 'checkin'
    and resolved_by = v_member.id
    and resolved_at > now() - v_undo_window
  returning * into v_updated;

  if not found then
    raise exception 'this check-in can no longer be undone';
  end if;

  delete from checkins
  where id = (
    select id from checkins
    where cycle_id = p_cycle_id and elder_user_id = v_user_id
    order by server_received_at desc
    limit 1
  )
  returning id into v_deleted_checkin_id;

  insert into alert_events (cycle_id, event_type, actor_member_id, payload)
  values (p_cycle_id, 'state_transition', v_member.id,
    jsonb_build_object('from', 'resolved', 'to', 'pending', 'via', 'undo_checkin',
      'deleted_checkin_id', v_deleted_checkin_id));

  return v_updated;
end;
$$;

revoke all on function public.undo_checkin(uuid) from public;
grant execute on function public.undo_checkin(uuid) to authenticated;
