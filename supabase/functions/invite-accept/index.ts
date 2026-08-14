// invite-accept: the two-stage consent gate for a proposed circle.
//   GET  ?token=...      — unauthenticated preview (the plain-language "who
//                          sees your check-ins / what happens if you miss
//                          one" screen), backed by get_invite_by_token().
//   POST { token, action: "accept" | "decline", overrides? } — authenticated
//                          as the invited elder. "accept" activates the
//                          circle's checkin_rules and joins the elder to
//                          circle_members; "edit" is expressed as accept +
//                          overrides (elder can tweak the proposed schedule
//                          in the same step they consent to it, rather than
//                          as a separate action); "decline" archives the
//                          circle and nothing goes live. A circle never
//                          activates just because an invite row exists.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { corsHeaders, json } from "../_shared/cors.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  const url = new URL(req.url);

  if (req.method === "GET") {
    const token = url.searchParams.get("token");
    if (!token) return json({ error: "token query param required" }, 400);

    // No Authorization header needed — get_invite_by_token() is the narrow,
    // token-gated read path described in 0002_rls.sql's invites comment.
    const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!);
    const { data, error } = await supabase.rpc("get_invite_by_token", { p_token: token });
    if (error) return json({ error: error.message }, 400);
    if (!data) return json({ error: "invite not found" }, 404);
    return json({ invite: data });
  }

  if (req.method !== "POST") return json({ error: "method not allowed" }, 405);

  const authHeader = req.headers.get("Authorization");
  if (!authHeader) return json({ error: "missing Authorization header" }, 401);

  let body: {
    token?: string;
    action?: "accept" | "decline";
    overrides?: {
      window_start_local?: string; // "HH:MM:SS" or "HH:MM"
      reminder_offset_min?: number;
      deadline_offset_min?: number;
      timezone?: string; // IANA name, e.g. "Australia/Sydney"
    };
  };
  try {
    body = JSON.parse(await req.text());
  } catch {
    return json({ error: "invalid JSON body" }, 400);
  }

  if (!body.token || !body.action) return json({ error: "token and action are required" }, 400);
  if (!["accept", "decline"].includes(body.action)) {
    return json({ error: "action must be accept or decline" }, 400);
  }

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_ANON_KEY")!,
    { global: { headers: { Authorization: authHeader } } },
  );

  const { data, error } = await supabase.rpc("accept_invite", {
    p_token: body.token,
    p_action: body.action,
    p_window_start_local: body.overrides?.window_start_local ?? null,
    p_reminder_offset_min: body.overrides?.reminder_offset_min ?? null,
    p_deadline_offset_min: body.overrides?.deadline_offset_min ?? null,
    p_timezone: body.overrides?.timezone ?? null,
  });

  if (error) return json({ error: error.message }, 400);
  return json(data);
});
