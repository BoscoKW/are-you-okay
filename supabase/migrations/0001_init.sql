-- 0001_init.sql
-- Core v1 schema for "Are You Okay?": users/circles/membership, the check-in
-- rule + cycle + checkin tables, notifications/alert_events/invites/devices.
-- Pure DDL only — RLS lives in 0002_rls.sql, business-logic functions in 0003_functions.sql.

create extension if not exists pgcrypto; -- gen_random_uuid()

-- ---------------------------------------------------------------------------
-- users: app-level profile row, 1:1 with an auth.users row (auth.uid()).
-- ---------------------------------------------------------------------------
create table public.users (
  id uuid primary key references auth.users (id) on delete cascade,
  phone text,
  display_name text not null default '',
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);

-- Keeps public.users in sync with auth.users so every authenticated user has
-- a profile row without the client having to insert one itself. Standard
-- Supabase pattern.
create function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.users (id, phone, display_name)
  values (new.id, new.phone, coalesce(new.raw_user_meta_data ->> 'display_name', ''))
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_auth_user();

-- ---------------------------------------------------------------------------
-- circles: one elder per circle. v1 UI only ever surfaces one contact, but
-- membership itself is modeled as a proper table (see circle_members) so a
-- second/third contact can be added later without a schema rewrite.
-- ---------------------------------------------------------------------------
create table public.circles (
  id uuid primary key default gen_random_uuid(),
  elder_user_id uuid not null references public.users (id),
  name text not null,
  created_at timestamptz not null default now(),
  archived_at timestamptz,
  archived_reason text
);

create index circles_elder_user_id_idx on public.circles (elder_user_id);

-- ---------------------------------------------------------------------------
-- circle_members
-- ---------------------------------------------------------------------------
create table public.circle_members (
  id uuid primary key default gen_random_uuid(),
  circle_id uuid not null references public.circles (id) on delete cascade,
  user_id uuid not null references public.users (id),
  role text not null check (role in ('elder', 'contact', 'admin')),
  relationship text,
  active boolean not null default true,
  removed_at timestamptz,
  removed_by uuid references public.users (id),
  unique (circle_id, user_id)
);

create index circle_members_circle_id_idx on public.circle_members (circle_id);
create index circle_members_user_id_idx on public.circle_members (user_id);
-- Fast "am I an active member" lookups (used heavily by RLS helper functions).
create index circle_members_active_idx on public.circle_members (circle_id, user_id)
  where active and removed_at is null;

-- ---------------------------------------------------------------------------
-- checkin_rules: one active rule set per circle in v1 (hence unique circle_id).
-- timezone is always an IANA name (e.g. "Australia/Sydney"), never a fixed
-- UTC offset, so DST transitions resolve correctly.
-- ---------------------------------------------------------------------------
create table public.checkin_rules (
  id uuid primary key default gen_random_uuid(),
  circle_id uuid not null unique references public.circles (id) on delete cascade,
  window_start_local time not null,
  reminder_offset_min int not null check (reminder_offset_min >= 0),
  deadline_offset_min int not null check (deadline_offset_min > reminder_offset_min),
  timezone text not null,
  enabled boolean not null default false -- flips true only via invite-accept (two-stage consent)
);

-- ---------------------------------------------------------------------------
-- checkin_cycles: one row per circle per local calendar day.
-- ---------------------------------------------------------------------------
create table public.checkin_cycles (
  id uuid primary key default gen_random_uuid(),
  circle_id uuid not null references public.circles (id) on delete cascade,
  cycle_date date not null,
  status text not null default 'pending'
    check (status in ('pending', 'reminded', 'escalating', 'resolved')),
  next_action_at timestamptz, -- when tick should next act; null once terminal/resolved
  resolved_at timestamptz,
  resolved_by uuid references public.circle_members (id),
  resolution_method text check (resolution_method in ('checkin', 'confirmed_phone', 'confirmed_in_person')),
  created_at timestamptz not null default now(),
  unique (circle_id, cycle_date)
);

create index checkin_cycles_circle_id_idx on public.checkin_cycles (circle_id);
-- The tick scheduler's main query: due, non-resolved cycles.
create index checkin_cycles_due_idx on public.checkin_cycles (next_action_at)
  where status <> 'resolved' and next_action_at is not null;

-- ---------------------------------------------------------------------------
-- checkins: append-only log of check-in taps. server_received_at is
-- authoritative for all logic; client_submitted_at is informational only.
-- ---------------------------------------------------------------------------
create table public.checkins (
  id uuid primary key default gen_random_uuid(),
  cycle_id uuid not null references public.checkin_cycles (id) on delete cascade,
  elder_user_id uuid not null references public.users (id),
  method text not null default 'app_tap' check (method in ('app_tap')),
  client_submitted_at timestamptz,
  server_received_at timestamptz not null default now()
);

create index checkins_cycle_id_idx on public.checkins (cycle_id);

-- ---------------------------------------------------------------------------
-- notifications: the unique constraint below IS the idempotency key that
-- prevents duplicate sends when the tick worker retries.
-- ---------------------------------------------------------------------------
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  cycle_id uuid not null references public.checkin_cycles (id) on delete cascade,
  recipient_member_id uuid not null references public.circle_members (id),
  kind text not null check (kind in ('reminder', 'escalation')),
  channel text not null check (channel in ('push')),
  created_at timestamptz not null default now(),
  unique (cycle_id, recipient_member_id, kind, channel)
);

create index notifications_cycle_id_idx on public.notifications (cycle_id);

-- ---------------------------------------------------------------------------
-- alert_events: append-only audit log. Never updated or deleted (enforced by
-- the absence of UPDATE/DELETE RLS policies in 0002_rls.sql).
-- ---------------------------------------------------------------------------
create table public.alert_events (
  id uuid primary key default gen_random_uuid(),
  cycle_id uuid not null references public.checkin_cycles (id) on delete cascade,
  event_type text not null check (event_type in ('state_transition', 'resolution_attempt')),
  actor_member_id uuid references public.circle_members (id),
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index alert_events_cycle_id_idx on public.alert_events (cycle_id);

-- ---------------------------------------------------------------------------
-- invites: the two-stage consent gate lives on top of this table (see
-- accept_invite() in 0003_functions.sql) — a row existing here never, by
-- itself, activates anything.
-- ---------------------------------------------------------------------------
create table public.invites (
  id uuid primary key default gen_random_uuid(),
  circle_id uuid not null references public.circles (id) on delete cascade,
  invited_phone text not null,
  token text not null unique,
  expires_at timestamptz not null,
  accepted_at timestamptz,
  accepted_by_user_id uuid references public.users (id),
  created_by uuid not null references public.users (id),
  created_at timestamptz not null default now()
);

create index invites_circle_id_idx on public.invites (circle_id);

-- ---------------------------------------------------------------------------
-- devices: Expo push tokens.
-- ---------------------------------------------------------------------------
create table public.devices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users (id) on delete cascade,
  expo_push_token text not null,
  platform text not null check (platform in ('ios', 'android')),
  active boolean not null default true,
  unique (user_id, expo_push_token)
);

create index devices_user_id_idx on public.devices (user_id) where active;
