-- 0003_functions.sql
-- The state machine, as SECURITY DEFINER RPCs, plus the circle-bootstrap
-- trigger and invite-lookup-by-token function. Every write to
-- checkin_cycles goes through a guarded UPDATE ... WHERE status <> 'resolved'
-- (or an equivalent status-preserving CAS in tick_process_due_cycles) so a
-- check-in racing an escalation always resolves the cycle: whichever UPDATE
-- commits first wins, and the loser's guard clause simply matches zero rows.

-- ---------------------------------------------------------------------------
-- Circle bootstrap: whoever creates a circle becomes its first member
-- (elder, if they created it for themselves; contact otherwise). This runs
-- SECURITY DEFINER so it bypasses circle_members' RLS for this one insert —
-- otherwise circle creation would be a chicken-and-egg problem (you can't
-- pass is_privileged_member() before you have any members).
-- ---------------------------------------------------------------------------
create function public.handle_new_circle()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into circle_members (circle_id, user_id, role, active)
  values (
    new.id,
    auth.uid(),
    case when auth.uid() = new.elder_user_id then 'elder' else 'contact' end,
    true
  )
  on conflict (circle_id, user_id) do nothing;
  return new;
end;
$$;

create trigger on_circle_created
  after insert on public.circles
  for each row execute function public.handle_new_circle();

-- ---------------------------------------------------------------------------
-- ensure_daily_cycle_for_circle: idempotently creates today's (local date,
-- per the circle's timezone) checkin_cycles row if it doesn't exist yet.
-- next_action_at is set to when the reminder should fire. Called both by
-- submit_checkin() (defensively, in case a check-in arrives before tick has
-- ever run for this circle today) and by tick via ensure_daily_cycles_all().
-- ---------------------------------------------------------------------------
create function public.ensure_daily_cycle_for_circle(p_circle_id uuid)
returns public.checkin_cycles
language plpgsql
security definer
set search_path = public
as $$
declare
  v_rule checkin_rules;
  v_local_date date;
  v_window_start_ts timestamptz;
  v_cycle checkin_cycles;
begin
  select * into v_rule from checkin_rules where circle_id = p_circle_id and enabled = true;
  if not found then
    return null;
  end if;

  v_local_date := (now() at time zone v_rule.timezone)::date;
  v_window_start_ts := (v_local_date::text || ' ' || v_rule.window_start_local::text)::timestamp
    at time zone v_rule.timezone;

  insert into checkin_cycles (circle_id, cycle_date, status, next_action_at)
  values (
    p_circle_id,
    v_local_date,
    'pending',
    v_window_start_ts + make_interval(mins => v_rule.reminder_offset_min)
  )
  on conflict (circle_id, cycle_date) do nothing;

  select * into v_cycle from checkin_cycles where circle_id = p_circle_id and cycle_date = v_local_date;
  return v_cycle;
end;
$$;

-- ---------------------------------------------------------------------------
-- ensure_daily_cycles_all: the "make sure today's rows exist" half of tick.
-- Service-role only (see grants at the bottom of this file).
-- ---------------------------------------------------------------------------
create function public.ensure_daily_cycles_all()
returns setof public.checkin_cycles
language plpgsql
security definer
set search_path = public
as $$
declare
  r record;
  v_cycle checkin_cycles;
begin
  for r in select circle_id from checkin_rules where enabled = true loop
    v_cycle := ensure_daily_cycle_for_circle(r.circle_id);
    if v_cycle.id is not null then
      return next v_cycle;
    end if;
  end loop;
  return;
end;
$$;

-- ---------------------------------------------------------------------------
-- submit_checkin: the elder taps "I'm Okay". Guarded UPDATE resolves the
-- cycle from ANY non-resolved status — always allowed to win, per spec.
-- A zero-row CAS result (already resolved concurrently, e.g. by
-- resolve_alert running a beat earlier) is not an error: we still record
-- the checkins row and return the cycle's current state.
-- ---------------------------------------------------------------------------
create function public.submit_checkin(p_client_submitted_at timestamptz default now())
returns public.checkin_cycles
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_member circle_members;
  v_cycle checkin_cycles;
  v_updated checkin_cycles;
  v_cas_won boolean;
begin
  if v_user_id is null then
    raise exception 'not authenticated';
  end if;

  select cm.* into v_member
  from circle_members cm
  where cm.user_id = v_user_id
    and cm.role = 'elder'
    and cm.active
    and cm.removed_at is null
  limit 1;

  if not found then
    raise exception 'no active elder membership found for this user';
  end if;

  v_cycle := ensure_daily_cycle_for_circle(v_member.circle_id);
  if v_cycle.id is null then
    raise exception 'no enabled check-in rules for this circle';
  end if;

  update checkin_cycles
  set status = 'resolved',
      resolution_method = 'checkin',
      resolved_at = now(),
      resolved_by = v_member.id,
      next_action_at = null
  where id = v_cycle.id
    and status <> 'resolved'
  returning * into v_updated;

  -- Capture the CAS outcome now — FOUND reflects the most recent statement,
  -- and the checkins insert below (which always runs, per spec) would
  -- otherwise clobber it.
  v_cas_won := found;

  insert into checkins (cycle_id, elder_user_id, method, client_submitted_at, server_received_at)
  values (v_cycle.id, v_user_id, 'app_tap', p_client_submitted_at, now());

  if v_cas_won then
    insert into alert_events (cycle_id, event_type, actor_member_id, payload)
    values (v_cycle.id, 'state_transition', v_member.id,
      jsonb_build_object('from', v_cycle.status, 'to', 'resolved', 'via', 'checkin'));
    v_cycle := v_updated;
  else
    -- Already resolved concurrently (e.g. a contact just confirmed by phone). No-op, not an error.
    insert into alert_events (cycle_id, event_type, actor_member_id, payload)
    values (v_cycle.id, 'resolution_attempt', v_member.id,
      jsonb_build_object('via', 'checkin', 'already_resolved', true));
    select * into v_cycle from checkin_cycles where id = v_cycle.id;
  end if;

  return v_cycle;
end;
$$;

-- ---------------------------------------------------------------------------
-- resolve_alert: a contact/admin confirms the elder is okay via phone or in
-- person. Same guarded-CAS pattern as submit_checkin.
-- ---------------------------------------------------------------------------
create function public.resolve_alert(p_cycle_id uuid, p_method text)
returns public.checkin_cycles
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_cycle checkin_cycles;
  v_member circle_members;
  v_updated checkin_cycles;
begin
  if v_user_id is null then
    raise exception 'not authenticated';
  end if;

  if p_method not in ('confirmed_phone', 'confirmed_in_person') then
    raise exception 'invalid resolution method: %', p_method;
  end if;

  select * into v_cycle from checkin_cycles where id = p_cycle_id;
  if not found then
    raise exception 'cycle not found';
  end if;

  select cm.* into v_member
  from circle_members cm
  where cm.circle_id = v_cycle.circle_id
    and cm.user_id = v_user_id
    and cm.role in ('admin', 'contact')
    and cm.active
    and cm.removed_at is null
  limit 1;

  if not found then
    raise exception 'not an active contact/admin member of this circle';
  end if;

  update checkin_cycles
  set status = 'resolved',
      resolution_method = p_method,
      resolved_at = now(),
      resolved_by = v_member.id,
      next_action_at = null
  where id = p_cycle_id
    and status <> 'resolved'
  returning * into v_updated;

  if found then
    insert into alert_events (cycle_id, event_type, actor_member_id, payload)
    values (p_cycle_id, 'state_transition', v_member.id,
      jsonb_build_object('from', v_cycle.status, 'to', 'resolved', 'via', p_method));
    v_cycle := v_updated;
  else
    -- Already resolved concurrently (e.g. the elder just checked in). No-op, not an error.
    insert into alert_events (cycle_id, event_type, actor_member_id, payload)
    values (p_cycle_id, 'resolution_attempt', v_member.id,
      jsonb_build_object('via', p_method, 'already_resolved', true));
    select * into v_cycle from checkin_cycles where id = p_cycle_id;
  end if;

  return v_cycle;
end;
$$;

-- ---------------------------------------------------------------------------
-- get_invite_by_token: the ONLY way an unauthenticated caller can read an
-- invites row — returns at most the single row matching the token, never
-- the table. Used by invite-accept's GET (preview) path.
-- ---------------------------------------------------------------------------
create function public.get_invite_by_token(p_token text)
returns public.invites
language sql
stable
security definer
set search_path = public
as $$
  select * from invites where token = p_token;
$$;

-- ---------------------------------------------------------------------------
-- accept_invite: the two-stage consent gate. 'decline' archives the circle
-- (invites has no dedicated declined state in this v1 schema, so decline is
-- represented via circles.archived_at/archived_reason). 'accept' upserts the
-- elder's circle_members row, applies optional schedule edits, flips
-- checkin_rules.enabled to true, and stamps invites.accepted_at. Only the
-- circle's designated elder_user_id may accept/decline their own invite.
-- ---------------------------------------------------------------------------
create function public.accept_invite(
  p_token text,
  p_action text,
  p_window_start_local time default null,
  p_reminder_offset_min int default null,
  p_deadline_offset_min int default null,
  p_timezone text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_invite invites;
  v_circle circles;
begin
  if v_user_id is null then
    raise exception 'not authenticated';
  end if;

  if p_action not in ('accept', 'decline') then
    raise exception 'action must be accept or decline';
  end if;

  select * into v_invite from invites where token = p_token;
  if not found then
    raise exception 'invite not found';
  end if;

  select * into v_circle from circles where id = v_invite.circle_id;
  if not found then
    raise exception 'circle not found';
  end if;

  if v_circle.elder_user_id <> v_user_id then
    raise exception 'only the invited elder may respond to this invite';
  end if;

  if v_circle.archived_at is not null then
    return jsonb_build_object('circle_id', v_circle.id, 'status', 'already_archived');
  end if;

  if p_action = 'decline' then
    update circles
    set archived_at = now(), archived_reason = 'invite_declined'
    where id = v_circle.id;

    return jsonb_build_object('circle_id', v_circle.id, 'status', 'declined');
  end if;

  -- accept
  if v_invite.expires_at < now() then
    raise exception 'invite has expired';
  end if;

  insert into circle_members (circle_id, user_id, role, active)
  values (v_circle.id, v_user_id, 'elder', true)
  on conflict (circle_id, user_id)
  do update set active = true, removed_at = null, removed_by = null, role = 'elder';

  update checkin_rules
  set enabled = true,
      window_start_local = coalesce(p_window_start_local, window_start_local),
      reminder_offset_min = coalesce(p_reminder_offset_min, reminder_offset_min),
      deadline_offset_min = coalesce(p_deadline_offset_min, deadline_offset_min),
      timezone = coalesce(p_timezone, timezone)
  where circle_id = v_circle.id;

  if not found then
    raise exception 'circle has no check-in rules configured yet';
  end if;

  update invites
  set accepted_at = now(), accepted_by_user_id = v_user_id
  where id = v_invite.id and accepted_at is null;

  return jsonb_build_object('circle_id', v_circle.id, 'status', 'accepted');
end;
$$;

-- ---------------------------------------------------------------------------
-- tick_process_due_cycles: the scheduler's core step. Claims due, non-
-- resolved cycles with FOR UPDATE SKIP LOCKED (safe under concurrent
-- invocations of tick), advances pending -> reminded -> escalating, and
-- enqueues the matching notifications row per active contact/admin member
-- via INSERT ... ON CONFLICT DO NOTHING RETURNING — the RETURNING set is
-- exactly the newly-created notifications, which gives idempotent-by-
-- construction "what should I actually push right now" output. Once a cycle
-- reaches 'escalating', next_action_at is set to null: no further automatic
-- transition happens (this is the "terminal-unresolved" state referenced in
-- the spec — the cycle can still be resolved manually at any time via
-- submit_checkin or resolve_alert, it just stops being touched by tick).
-- ---------------------------------------------------------------------------
create function public.tick_process_due_cycles()
returns table (
  notification_id uuid,
  cycle_id uuid,
  recipient_member_id uuid,
  recipient_user_id uuid,
  kind text
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_claimed record;
  v_rule checkin_rules;
  v_window_start_ts timestamptz;
  v_new_status text;
  v_new_next_action_at timestamptz;
  v_notification_kind text;
  v_rows_updated int;
begin
  for v_claimed in
    select cc.id, cc.circle_id, cc.status, cc.cycle_date
    from checkin_cycles cc
    where cc.status <> 'resolved'
      and cc.next_action_at is not null
      and cc.next_action_at <= now()
    order by cc.next_action_at
    for update of cc skip locked
  loop
    if v_claimed.status = 'pending' then
      v_new_status := 'reminded';
      v_notification_kind := 'reminder';
    elsif v_claimed.status = 'reminded' then
      v_new_status := 'escalating';
      v_notification_kind := 'escalation';
    else
      -- Already escalating (or an unexpected status) — nothing further to auto-advance.
      continue;
    end if;

    select * into v_rule from checkin_rules where circle_id = v_claimed.circle_id;

    if v_new_status = 'escalating' then
      v_new_next_action_at := null; -- terminal-unresolved: tick stops touching this cycle
    else
      v_window_start_ts := (v_claimed.cycle_date::text || ' ' || v_rule.window_start_local::text)::timestamp
        at time zone v_rule.timezone;
      v_new_next_action_at := v_window_start_ts + make_interval(mins => v_rule.deadline_offset_min);
    end if;

    -- Re-check status in the guard clause: even under FOR UPDATE SKIP LOCKED
    -- (which prevents two ticks from racing each other), a check-in or
    -- manual resolution could have committed and released the row lock
    -- between our SELECT above and this UPDATE. Zero rows here just means
    -- someone else resolved it first — that's fine, skip and move on.
    v_rows_updated := null; -- reset each iteration; INTO leaves stale values on a 0-row UPDATE
    update checkin_cycles
    set status = v_new_status, next_action_at = v_new_next_action_at
    where id = v_claimed.id and status = v_claimed.status
    returning 1 into v_rows_updated;

    if v_rows_updated is null then
      continue;
    end if;

    insert into alert_events (cycle_id, event_type, payload)
    values (v_claimed.id, 'state_transition',
      jsonb_build_object('from', v_claimed.status, 'to', v_new_status, 'via', 'tick'));

    return query
      with ins as (
        insert into notifications (cycle_id, recipient_member_id, kind, channel)
        select v_claimed.id, cm.id, v_notification_kind, 'push'
        from circle_members cm
        where cm.circle_id = v_claimed.circle_id
          and cm.role in ('admin', 'contact')
          and cm.active
          and cm.removed_at is null
        on conflict (cycle_id, recipient_member_id, kind, channel) do nothing
        returning id, cycle_id, recipient_member_id, kind
      )
      select ins.id, ins.cycle_id, ins.recipient_member_id, cm.user_id, ins.kind
      from ins
      join circle_members cm on cm.id = ins.recipient_member_id;
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- Grants: authenticated users may call the user-facing RPCs; only
-- service_role may run the scheduler internals.
-- ---------------------------------------------------------------------------
revoke all on function public.submit_checkin(timestamptz) from public;
grant execute on function public.submit_checkin(timestamptz) to authenticated;

revoke all on function public.resolve_alert(uuid, text) from public;
grant execute on function public.resolve_alert(uuid, text) to authenticated;

revoke all on function public.accept_invite(text, text, time, int, int, text) from public;
grant execute on function public.accept_invite(text, text, time, int, int, text) to authenticated;

revoke all on function public.get_invite_by_token(text) from public;
grant execute on function public.get_invite_by_token(text) to anon, authenticated;

revoke all on function public.ensure_daily_cycle_for_circle(uuid) from public;
revoke all on function public.ensure_daily_cycles_all() from public;
revoke all on function public.tick_process_due_cycles() from public;
grant execute on function public.ensure_daily_cycle_for_circle(uuid) to service_role;
grant execute on function public.ensure_daily_cycles_all() to service_role;
grant execute on function public.tick_process_due_cycles() to service_role;
