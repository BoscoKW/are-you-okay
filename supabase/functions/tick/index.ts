// tick: the scheduler heartbeat. Meant to be invoked once a minute.
//
// Wiring it up (out of scope for this repo, needs a live project):
//   - pg_cron, from inside the database:
//       select cron.schedule(
//         'are-you-okay-tick',
//         '* * * * *',
//         $$select net.http_post(
//             url := 'https://<project-ref>.functions.supabase.co/tick',
//             headers := jsonb_build_object('Authorization', 'Bearer <service_role_key>')
//           )$$
//       );
//   - or any external cron (GitHub Actions schedule, cron-job.org, etc.)
//     doing `POST /functions/v1/tick` with `Authorization: Bearer <service_role_key>`
//     once a minute.
//
// Each invocation:
//   1. ensure_daily_cycles_all() — creates today's checkin_cycles row (local
//      date, per each circle's timezone) for every enabled circle that
//      doesn't have one yet. Idempotent (unique(circle_id, cycle_date)).
//   2. tick_process_due_cycles() — claims due, non-resolved cycles with
//      FOR UPDATE SKIP LOCKED (safe if two tick invocations overlap),
//      advances pending -> reminded -> escalating via a guarded
//      compare-and-swap, and enqueues notifications rows via
//      INSERT ... ON CONFLICT DO NOTHING RETURNING — so the rows this
//      function gets back are exactly the newly-created notifications,
//      never a duplicate, even if this function is retried.
//   3. For each of those, look up the recipient's active device tokens and
//      call the stubbed sendExpoPush() (see _shared/push.ts).
//
// This function must run with the service_role key: tick_process_due_cycles
// and ensure_daily_cycles_all are both revoked from anon/authenticated in
// 0003_functions.sql and granted to service_role only.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { corsHeaders, json } from "../_shared/cors.ts";
import { sendExpoPush } from "../_shared/push.ts";

interface DueNotification {
  notification_id: string;
  cycle_id: string;
  recipient_member_id: string;
  recipient_user_id: string;
  kind: "reminder" | "escalation";
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  const { error: ensureError } = await supabase.rpc("ensure_daily_cycles_all");
  if (ensureError) return json({ error: ensureError.message }, 500);

  const { data, error } = await supabase.rpc("tick_process_due_cycles");
  if (error) return json({ error: error.message }, 500);

  const dueNotifications = (data ?? []) as DueNotification[];
  let sent = 0;
  const failures: { notification_id: string; error: string }[] = [];

  for (const n of dueNotifications) {
    const { data: devices, error: devicesError } = await supabase
      .from("devices")
      .select("expo_push_token")
      .eq("user_id", n.recipient_user_id)
      .eq("active", true);

    if (devicesError) {
      failures.push({ notification_id: n.notification_id, error: devicesError.message });
      continue;
    }

    for (const device of devices ?? []) {
      try {
        await sendExpoPush(device.expo_push_token, {
          title: n.kind === "reminder" ? "Just checking in" : "Missed check-in",
          body:
            n.kind === "reminder"
              ? "Don't forget to tap I'm Okay today."
              : "A check-in was missed today — you may want to follow up.",
          data: { cycle_id: n.cycle_id, kind: n.kind },
        });
        sent++;
      } catch (err) {
        failures.push({ notification_id: n.notification_id, error: String(err) });
      }
    }
  }

  return json({ claimed: dueNotifications.length, sent, failures });
});
