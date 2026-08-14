-- 0002_rls.sql
-- Enables RLS on every table (no table is open by default) and defines the
-- read/write policies. Membership checks go through SECURITY DEFINER helper
-- functions owned by the migration role: since that role owns the tables,
-- RLS is bypassed *inside* those functions, which is what avoids infinite
-- recursion on circle_members' own policy (a plain subquery against
-- circle_members from within a circle_members policy would otherwise
-- re-trigger the same policy). All privileged writes to checkin_cycles /
-- checkins / notifications / alert_events / invites happen through the
-- SECURITY DEFINER RPCs in 0003_functions.sql instead of table-level
-- INSERT/UPDATE policies — those RPCs enforce their own authorization using
-- auth.uid(), which is a stronger guarantee than a row filter for a
-- guarded-compare-and-swap state machine.

-- ---------------------------------------------------------------------------
-- Helper functions
-- ---------------------------------------------------------------------------

create function public.is_active_member(p_circle_id uuid, p_user_id uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from circle_members cm
    where cm.circle_id = p_circle_id
      and cm.user_id = p_user_id
      and cm.active
      and cm.removed_at is null
  );
$$;

create function public.is_privileged_member(p_circle_id uuid, p_user_id uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from circle_members cm
    where cm.circle_id = p_circle_id
      and cm.user_id = p_user_id
      and cm.active
      and cm.removed_at is null
      and cm.role in ('admin', 'contact')
  );
$$;

create function public.is_active_member_of_cycle(p_cycle_id uuid, p_user_id uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from checkin_cycles cc
    join circle_members cm on cm.circle_id = cc.circle_id
    where cc.id = p_cycle_id
      and cm.user_id = p_user_id
      and cm.active
      and cm.removed_at is null
  );
$$;

create function public.shares_circle_with(p_other_user_id uuid, p_user_id uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from circle_members cm1
    join circle_members cm2 on cm2.circle_id = cm1.circle_id
    where cm1.user_id = p_user_id
      and cm2.user_id = p_other_user_id
      and cm1.active and cm1.removed_at is null
      and cm2.active and cm2.removed_at is null
  );
$$;

-- ---------------------------------------------------------------------------
-- Enable RLS everywhere
-- ---------------------------------------------------------------------------
alter table public.users enable row level security;
alter table public.circles enable row level security;
alter table public.circle_members enable row level security;
alter table public.checkin_rules enable row level security;
alter table public.checkin_cycles enable row level security;
alter table public.checkins enable row level security;
alter table public.notifications enable row level security;
alter table public.alert_events enable row level security;
alter table public.invites enable row level security;
alter table public.devices enable row level security;

-- ---------------------------------------------------------------------------
-- users
-- ---------------------------------------------------------------------------
create policy users_select on public.users
  for select using (id = auth.uid() or public.shares_circle_with(id));

create policy users_insert_self on public.users
  for insert with check (id = auth.uid());

create policy users_update_self on public.users
  for update using (id = auth.uid()) with check (id = auth.uid());

-- ---------------------------------------------------------------------------
-- circles
-- ---------------------------------------------------------------------------
create policy circles_select on public.circles
  for select using (public.is_active_member(id));

-- Any authenticated user may propose a circle; the handle_new_circle trigger
-- (0003_functions.sql) atomically adds them as a member so this never leaves
-- an orphaned circle with zero members.
create policy circles_insert on public.circles
  for insert with check (auth.uid() is not null);

create policy circles_update on public.circles
  for update using (public.is_privileged_member(id)) with check (public.is_privileged_member(id));

-- ---------------------------------------------------------------------------
-- circle_members
-- ---------------------------------------------------------------------------
create policy circle_members_select on public.circle_members
  for select using (public.is_active_member(circle_id));

-- Bootstrap membership (circle creator) and elder acceptance both happen via
-- SECURITY DEFINER functions and bypass this policy entirely. This policy
-- only governs a privileged member manually adding someone later.
create policy circle_members_insert on public.circle_members
  for insert with check (public.is_privileged_member(circle_id));

create policy circle_members_update on public.circle_members
  for update using (public.is_privileged_member(circle_id)) with check (public.is_privileged_member(circle_id));

-- ---------------------------------------------------------------------------
-- checkin_rules
-- ---------------------------------------------------------------------------
create policy checkin_rules_select on public.checkin_rules
  for select using (public.is_active_member(circle_id));

create policy checkin_rules_insert on public.checkin_rules
  for insert with check (public.is_privileged_member(circle_id));

-- Note: enabling a rule set (enabled = true) as part of accept_invite() goes
-- through a SECURITY DEFINER RPC, not this policy — this only covers a
-- privileged member editing the schedule directly.
create policy checkin_rules_update on public.checkin_rules
  for update using (public.is_privileged_member(circle_id)) with check (public.is_privileged_member(circle_id));

-- ---------------------------------------------------------------------------
-- checkin_cycles — read-only for clients; all writes go through
-- submit_checkin / resolve_alert / the tick RPCs.
-- ---------------------------------------------------------------------------
create policy checkin_cycles_select on public.checkin_cycles
  for select using (public.is_active_member(circle_id));

-- ---------------------------------------------------------------------------
-- checkins — read-only for clients; inserted only by submit_checkin().
-- ---------------------------------------------------------------------------
create policy checkins_select on public.checkins
  for select using (public.is_active_member_of_cycle(cycle_id));

-- ---------------------------------------------------------------------------
-- notifications — only active, non-removed circle_members of the circle.
-- ---------------------------------------------------------------------------
create policy notifications_select on public.notifications
  for select using (public.is_active_member_of_cycle(cycle_id));

-- ---------------------------------------------------------------------------
-- alert_events — same visibility as notifications; append-only (no
-- update/delete policy exists for any role other than the table owner).
-- ---------------------------------------------------------------------------
create policy alert_events_select on public.alert_events
  for select using (public.is_active_member_of_cycle(cycle_id));

-- ---------------------------------------------------------------------------
-- invites — members of the circle can list its invites. Token-based
-- unauthenticated lookup for the accept flow deliberately does NOT go
-- through a table policy (a USING(true) policy would expose the whole table
-- to anyone who can query it, not just the row matching their token) — it
-- goes through the narrow get_invite_by_token() RPC in 0003_functions.sql
-- instead, which returns at most the single row matching the given token.
-- ---------------------------------------------------------------------------
create policy invites_select_members on public.invites
  for select using (public.is_active_member(circle_id));

create policy invites_insert on public.invites
  for insert with check (public.is_privileged_member(circle_id) and created_by = auth.uid());

-- ---------------------------------------------------------------------------
-- devices — strictly private to the owning user. The tick function reads
-- across users using the service_role key, which bypasses RLS entirely.
-- ---------------------------------------------------------------------------
create policy devices_select_own on public.devices
  for select using (user_id = auth.uid());

create policy devices_insert_own on public.devices
  for insert with check (user_id = auth.uid());

create policy devices_update_own on public.devices
  for update using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy devices_delete_own on public.devices
  for delete using (user_id = auth.uid());
