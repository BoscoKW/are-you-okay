-- 0004_circle_create.sql
-- Backs the circle-create edge function (family setup flow): finding/reusing
-- an elder's users row by phone, and atomically creating the circle +
-- circle_members (elder) + a disabled checkin_rules row + an invites row.
-- The elder's users row itself is NOT created here — public.users.id has a
-- hard FK to auth.users(id), so "creating a placeholder user" has to go
-- through the Auth Admin API (auth.admin.createUser), which only the edge
-- function can call. This migration only adds the SQL half.

-- ---------------------------------------------------------------------------
-- find_user_by_phone: lets an authenticated caller check whether a users row
-- already exists for a given phone number, before deciding whether to
-- pre-provision a new one. SECURITY DEFINER because the caller does not yet
-- share a circle with that user (users_select's RLS policy would otherwise
-- hide the row from them), and this only leaks an id, not a full profile.
-- ---------------------------------------------------------------------------
create function public.find_user_by_phone(p_phone text)
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select id from users where phone = p_phone and deleted_at is null order by created_at limit 1;
$$;

-- ---------------------------------------------------------------------------
-- create_circle_with_elder: the rest of circle-create, once the caller has
-- an elder_user_id in hand (found via find_user_by_phone, or freshly
-- provisioned via the Auth Admin API). Creates circles (which fires the
-- on_circle_created trigger from 0003_functions.sql, adding the CALLER as a
-- 'contact' circle_members row), then explicitly adds the elder's own
-- circle_members row — the trigger only auto-adds the creator, not a
-- third-party elder_user_id — then a disabled checkin_rules row and a
-- fresh-token invites row. Nothing here flips checkin_rules.enabled to true;
-- that only happens inside accept_invite() once the elder actually consents.
-- ---------------------------------------------------------------------------
create function public.create_circle_with_elder(
  p_elder_user_id uuid,
  p_elder_display_name text,
  p_elder_phone text,
  p_window_start_local time,
  p_reminder_offset_min int,
  p_deadline_offset_min int,
  p_timezone text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_creator uuid := auth.uid();
  v_circle circles;
  v_invite invites;
  v_token text;
begin
  if v_creator is null then
    raise exception 'not authenticated';
  end if;

  if not exists (select 1 from users where id = p_elder_user_id) then
    raise exception 'elder user not found: %', p_elder_user_id;
  end if;

  if p_deadline_offset_min <= p_reminder_offset_min then
    raise exception 'deadline_offset_min must be greater than reminder_offset_min';
  end if;

  insert into circles (elder_user_id, name)
  values (p_elder_user_id, p_elder_display_name)
  returning * into v_circle;
  -- on_circle_created fires here: since v_creator <> p_elder_user_id in the
  -- normal family-setup flow, it adds v_creator as role = 'contact'.

  insert into circle_members (circle_id, user_id, role, active)
  values (v_circle.id, p_elder_user_id, 'elder', true)
  on conflict (circle_id, user_id) do nothing;

  insert into checkin_rules (
    circle_id, window_start_local, reminder_offset_min, deadline_offset_min, timezone, enabled
  )
  values (
    v_circle.id, p_window_start_local, p_reminder_offset_min, p_deadline_offset_min, p_timezone, false
  );

  -- 24 random bytes, hex-encoded: URL-safe with no padding/escaping to worry
  -- about, 192 bits of entropy is plenty for an invite token.
  v_token := encode(gen_random_bytes(24), 'hex');

  insert into invites (circle_id, invited_phone, token, expires_at, created_by)
  values (v_circle.id, p_elder_phone, v_token, now() + interval '7 days', v_creator)
  returning * into v_invite;

  return jsonb_build_object(
    'circle_id', v_circle.id,
    'invite_id', v_invite.id,
    'invite_token', v_invite.token,
    'invite_expires_at', v_invite.expires_at
  );
end;
$$;

revoke all on function public.find_user_by_phone(text) from public;
grant execute on function public.find_user_by_phone(text) to authenticated;

revoke all on function public.create_circle_with_elder(uuid, text, text, time, int, int, text) from public;
grant execute on function public.create_circle_with_elder(uuid, text, text, time, int, int, text) to authenticated;
