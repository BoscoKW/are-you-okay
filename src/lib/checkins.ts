import type {
  CheckinCycle,
  CheckinRule,
  DisplayStatus,
  HistoryDay,
  HistoryDayStatus,
} from "@/types/database";

/** "HH:MM" or "HH:MM:SS" -> a Date on the given base day (defaults to today), local time. */
export function timeStringToDate(time: string, base: Date = new Date()): Date {
  const [hours, minutes] = time.split(":").map(Number);
  const result = new Date(base);
  result.setHours(hours ?? 0, minutes ?? 0, 0, 0);
  return result;
}

/** Date -> "HH:MM:SS", the format checkin_rules.window_start_local expects. */
export function dateToTimeString(date: Date): string {
  return `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}:00`;
}

/** Date -> a locale-friendly display string, e.g. "8:00 AM". */
export function formatTimeLabel(date: Date): string {
  return date.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
}

/**
 * checkin_rules stores window_start_local + two minute offsets, not two
 * clock times — but the product spec calls for exactly two simple time
 * pickers ("window opens" / "check in by"), so the UI only ever collects
 * start + deadline. This derives deadline_offset_min from that pair, and a
 * reminder_offset_min at the midpoint (min 15 min, always < deadline) since
 * v1 doesn't surface a third "remind me at" picker.
 */
export function deriveOffsetsFromTimes(
  windowStart: Date,
  windowDeadline: Date
): { deadlineOffsetMin: number; reminderOffsetMin: number } {
  const rawDeadline = Math.round((windowDeadline.getTime() - windowStart.getTime()) / 60_000);
  const deadlineOffsetMin = Math.max(rawDeadline, 1);
  const reminderOffsetMin = Math.min(Math.max(Math.floor(deadlineOffsetMin / 2), 15), deadlineOffsetMin - 1);
  return { deadlineOffsetMin, reminderOffsetMin: Math.max(reminderOffsetMin, 0) };
}

/** window_start_local + deadline_offset_min -> the clock time shown to the elder as "check in by". */
export function computeDeadlineDate(rule: Pick<CheckinRule, "window_start_local" | "deadline_offset_min">, base: Date = new Date()): Date {
  const start = timeStringToDate(rule.window_start_local, base);
  return new Date(start.getTime() + rule.deadline_offset_min * 60_000);
}

/** Today's date as YYYY-MM-DD, local time (matches checkin_cycles.cycle_date). */
export function todayIsoDate(): string {
  const now = new Date();
  const offsetMs = now.getTimezoneOffset() * 60_000;
  return new Date(now.getTime() - offsetMs).toISOString().slice(0, 10);
}

/**
 * Derives the family-facing DisplayStatus (checked_in / due_soon / overdue /
 * unresolved) from today's cycle. cycle.status is the source of truth
 * (pending -> reminded -> escalating -> resolved, driven by the tick
 * scheduler); the deadline clock time is only used as a fallback for the
 * rare case where today's cycle row doesn't exist yet (e.g. before the
 * scheduler's first run of the day).
 */
export function computeDisplayStatus(
  cycle: CheckinCycle | undefined,
  rule: Pick<CheckinRule, "window_start_local" | "deadline_offset_min">,
  now: Date = new Date()
): DisplayStatus {
  if (!cycle) {
    const deadline = computeDeadlineDate(rule, now);
    return now.getTime() > deadline.getTime() ? "overdue" : "due_soon";
  }

  switch (cycle.status) {
    case "resolved":
      return "checked_in";
    case "escalating":
      return "unresolved";
    case "reminded":
      return "overdue";
    case "pending":
    default:
      return "due_soon";
  }
}

/** Builds the last N days (default 7, including today) of history for HistoryStrip. */
export function buildHistoryDays(cycles: CheckinCycle[], days = 7): HistoryDay[] {
  const cyclesByDate = new Map(cycles.map((c) => [c.cycle_date, c]));
  const result: HistoryDay[] = [];
  const today = new Date();

  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(d.getDate() - i);
    const offsetMs = d.getTimezoneOffset() * 60_000;
    const isoDate = new Date(d.getTime() - offsetMs).toISOString().slice(0, 10);

    const cycle = cyclesByDate.get(isoDate);
    result.push({
      date: isoDate,
      status: cycleToHistoryStatus(cycle, i === 0),
      resolvedAtLabel: cycle?.resolved_at ? formatTimeLabel(new Date(cycle.resolved_at)) : undefined,
    });
  }

  return result;
}

function cycleToHistoryStatus(cycle: CheckinCycle | undefined, isToday: boolean): HistoryDayStatus {
  if (!cycle) return isToday ? "pending" : "no_data";
  if (cycle.status === "resolved") {
    return cycle.resolution_method === "checkin" ? "checked_in" : "confirmed_phone";
  }
  if (cycle.status === "escalating") return "missed";
  return "pending";
}
