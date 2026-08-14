// checkin-submit: the elder taps "I'm Okay". Thin wrapper around the
// submit_checkin() Postgres function (see supabase/migrations/0003_functions.sql),
// which performs the guarded compare-and-swap resolve of today's
// checkin_cycles row — always allowed to win from any non-resolved status —
// and always records the checkins row, even on a no-op (already resolved).
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { corsHeaders, json } from "../_shared/cors.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "method not allowed" }, 405);

  const authHeader = req.headers.get("Authorization");
  if (!authHeader) return json({ error: "missing Authorization header" }, 401);

  let body: { client_submitted_at?: string } = {};
  try {
    const text = await req.text();
    if (text) body = JSON.parse(text);
  } catch {
    return json({ error: "invalid JSON body" }, 400);
  }

  // Forward the caller's JWT so submit_checkin()'s auth.uid() resolves to the
  // elder making the request — the function enforces its own authorization,
  // it does not trust anything else in the request body.
  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_ANON_KEY")!,
    { global: { headers: { Authorization: authHeader } } },
  );

  const { data, error } = await supabase.rpc("submit_checkin", {
    p_client_submitted_at: body.client_submitted_at ?? new Date().toISOString(),
  });

  if (error) return json({ error: error.message }, 400);
  return json({ cycle: data });
});
