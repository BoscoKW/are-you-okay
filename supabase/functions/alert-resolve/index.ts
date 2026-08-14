// alert-resolve: a family contact marks the elder okay via a phone call or
// in-person visit that happened outside the app. Thin wrapper around the
// resolve_alert() Postgres function, which applies the same guarded
// compare-and-swap as submit_checkin (resolve from any non-resolved status)
// and records resolved_by as the contact's circle_members row.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { corsHeaders, json } from "../_shared/cors.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "method not allowed" }, 405);

  const authHeader = req.headers.get("Authorization");
  if (!authHeader) return json({ error: "missing Authorization header" }, 401);

  let body: { cycle_id?: string; method?: string };
  try {
    body = JSON.parse(await req.text());
  } catch {
    return json({ error: "invalid JSON body" }, 400);
  }

  if (!body.cycle_id || !body.method) {
    return json({ error: "cycle_id and method are required" }, 400);
  }
  if (!["confirmed_phone", "confirmed_in_person"].includes(body.method)) {
    return json({ error: "method must be confirmed_phone or confirmed_in_person" }, 400);
  }

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_ANON_KEY")!,
    { global: { headers: { Authorization: authHeader } } },
  );

  const { data, error } = await supabase.rpc("resolve_alert", {
    p_cycle_id: body.cycle_id,
    p_method: body.method,
  });

  if (error) return json({ error: error.message }, 400);
  return json({ cycle: data });
});
