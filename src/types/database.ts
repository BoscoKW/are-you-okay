/**
 * Shared TypeScript types for the "Are You Okay?" data model.
 *
 * These mirror the REAL Supabase Postgres schema in supabase/migrations
 * (0001_init.sql, 0002_rls.sql, 0003_functions.sql, 0004_circle_create.sql),
 * which appeared in this repo mid-build and was read directly to align
 * these types — they are not a guess. See the final build report for the
 * handful of gaps found between that schema and this v1 product spec
 * (elder consent preview data, and undo-checkin).
 */

/** UI-only concept — there is no `language` column anywhere in the schema. Each person's choice lives only in their own device's AsyncStorage (see src/context/LocaleContext.tsx). */
export type Locale = "en" | "yue";

export interface AppUser {
  id: string;
  phone: string | null;
  display_name: string;
  created_at: string;
  deleted_at: string | null;
}

/** One elder per circle. circles.name is the ELDER's display name (set at circle-create time), not the contact's. */
export interface Circle {
  id: string;
  elder_user_id: string;
  name: string;
  created_at: string;
  archived_at: string | null;
  archived_reason: string | null;
}

export type CircleMemberRole = "elder" | "contact" | "admin";

/** No display_name/phone/language columns here — join to AppUser via user_id for those. */
export interface CircleMember {
  id: string;
  circle_id: string;
  user_id: string;
  role: CircleMemberRole;
  relationship: string | null;
  active: boolean;
  removed_at: string | null;
  removed_by: string | null;
}

/** A CircleMember row with its joined `users` row (PostgREST embed: `circle_members(*, users(*))`). */
export interface CircleMemberWithUser extends CircleMember {
  users: AppUser;
}

/**
 * One active rule set per circle. Deliberately offset-based rather than two
 * absolute clock times: reminder_offset_min / deadline_offset_min are
 * minutes after window_start_local. `enabled` only flips true inside
 * accept_invite() — a disabled rule row existing is not the same as the
 * circle being live.
 */
export interface CheckinRule {
  id: string;
  circle_id: string;
  /** "HH:MM:SS", local to `timezone`. */
  window_start_local: string;
  reminder_offset_min: number;
  deadline_offset_min: number;
  /** IANA name, e.g. "Australia/Sydney". */
  timezone: string;
  enabled: boolean;
}

export type CheckinCycleStatus = "pending" | "reminded" | "escalating" | "resolved";

export type ResolutionMethod = "checkin" | "confirmed_phone" | "confirmed_in_person";

/** One row per circle per local calendar day. Read-only for clients — every write goes through submit_checkin()/resolve_alert()/tick. */
export interface CheckinCycle {
  id: string;
  circle_id: string;
  cycle_date: string;
  status: CheckinCycleStatus;
  next_action_at: string | null;
  resolved_at: string | null;
  resolved_by: string | null;
  resolution_method: ResolutionMethod | null;
  created_at: string;
}

/** Append-only. Inserted only by submit_checkin(). No undo/void column exists yet — see final report. */
export interface Checkin {
  id: string;
  cycle_id: string;
  elder_user_id: string;
  method: "app_tap";
  client_submitted_at: string | null;
  server_received_at: string;
}

export type NotificationKind = "reminder" | "escalation";

export interface AppNotification {
  id: string;
  cycle_id: string;
  recipient_member_id: string;
  kind: NotificationKind;
  channel: "push";
  created_at: string;
}

/** The two-stage consent gate lives on top of this table via accept_invite() — a row existing here never, by itself, activates anything. */
export interface Invite {
  id: string;
  circle_id: string;
  invited_phone: string;
  token: string;
  expires_at: string;
  accepted_at: string | null;
  accepted_by_user_id: string | null;
  created_by: string;
  created_at: string;
}

export interface Device {
  id: string;
  user_id: string;
  expo_push_token: string;
  platform: "ios" | "android";
  active: boolean;
}

/** Derived, UI-facing status used by StatusBadge — not a raw DB column. */
export type DisplayStatus = "checked_in" | "due_soon" | "overdue" | "unresolved";

/** One day's outcome as shown in HistoryStrip — derived from a CheckinCycle. */
export type HistoryDayStatus = "checked_in" | "confirmed_phone" | "missed" | "pending" | "no_data";

export interface HistoryDay {
  /** ISO date (YYYY-MM-DD). */
  date: string;
  status: HistoryDayStatus;
  /** Time the cycle was resolved, formatted for display (e.g. "8:14 AM"). */
  resolvedAtLabel?: string;
}
