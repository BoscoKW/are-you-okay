// circle-create: family setup flow. An authenticated family member proposes a
// circle for an elder who typically doesn't have an account yet. Creates (or
// reuses) the elder's identity, the circle, both circle_members rows (the
// caller becomes 'contact' via the on_circle_created trigger from
// 0003_functions.sql; the elder is added explicitly here since that trigger
// only auto-adds the creator), a DISABLED checkin_rules row, and an invites
// row with a token to send by SMS. Nothing here activates anything — that
// two-stage consent gate is entirely accept_invite()'s job.
//
// Known v1 limitation — placeholder-to-real-account linkage:
// public.users.id has a hard FK to auth.users(id) (see 0001_init.sql), so a
// "placeholder user" can't just be a bare row in public.users — it has to be
// a real auth.users row. Step 1 below pre-provisions one via the Auth Admin
// API (phone_confirm: false), which fires the existing handle_new_auth_user
// trigger and gives us a genuine public.users row for free, with elder_phone
// as the matching key. The assumption this relies on: when the elder later
// completes phone-OTP sign-in with that SAME phone number (via
// supabase.auth.signInWithOtp / verifyOtp in the client app), GoTrue
// recognizes the existing unconfirmed user and completes sign-in AS that
// same auth.users id — rather than minting a new one — so auth.uid() at
// accept-invite time already equals elder_user_id here with no extra
// reconciliation step. This is the common workaround for "invite by phone"
// (there's no admin.inviteUserByPhone() equivalent of
// admin.inviteUserByEmail() at the time of writing), but it has not been
// verified against a live project in this repo, and exact behavior can
// depend on the GoTrue version and project auth settings. If phone-OTP
// sign-in ever mints a NEW auth.users id instead of reusing this placeholder,
// every row keyed off the placeholder (circles.elder_user_id,
// circle_members.user_id, future checkins.elder_user_id) would need a manual
// reconciliation pass — there is no such reconciliation code in this repo.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { corsHeaders, json } from "../_shared/cors.ts";

interface CircleCreateBody {
  elder_display_name?: string;
  elder_phone?: string;
  window_start_local?: string; // "HH:MM" or "HH:MM:SS"
  reminder_offset_min?: number;
  deadline_offset_min?: number;
  timezone?: string; // IANA name, e.g. "Australia/Sydney"
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "method not allowed" }, 405);

  const authHeader = req.headers.get("Authorization");
  if (!authHeader) return json({ error: "missing Authorization header" }, 401);

  let body: CircleCreateBody;
  try {
    body = JSON.parse(await req.text());
  } catch {
    return json({ error: "invalid JSON body" }, 400);
  }

  const {
    elder_display_name,
    elder_phone,
    window_start_local,
    reminder_offset_min,
    deadline_offset_min,
    timezone,
  } = body;

  if (
    !elder_display_name || !elder_phone || !window_start_local ||
    reminder_offset_min == null || deadline_offset_min == null || !timezone
  ) {
    return json({
      error:
        "elder_display_name, elder_phone, window_start_local, reminder_offset_min, " +
        "deadline_offset_min, and timezone are all required",
    }, 400);
  }
  if (deadline_offset_min <= reminder_offset_min) {
    return json({ error: "deadline_offset_min must be greater than reminder_offset_min" }, 400);
  }

  // User-scoped client: forwards the caller's JWT so auth.uid() inside the
  // RPCs below resolves to the family member making the request — needed by
  // both find_user_by_phone (SECURITY DEFINER, but still auth-gated via the
  // grant) and create_circle_with_elder (which records created_by/creator
  // role from auth.uid()).
  const userClient = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_ANON_KEY")!,
    { global: { headers: { Authorization: authHeader } } },
  );

  // Service-role client: only used for the Auth Admin API call, which an
  // ordinary authenticated user cannot make.
  const adminClient = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  const { data: existingElderId, error: lookupError } = await userClient.rpc("find_user_by_phone", {
    p_phone: elder_phone,
  });
  if (lookupError) return json({ error: lookupError.message }, 400);

  let elderUserId: string | null = existingElderId ?? null;

  if (!elderUserId) {
    // Pre-provision the elder's account. See the file header comment for how
    // this is expected to reconcile once the elder verifies this number
    // themselves. The Admin API call only returns after the underlying
    // auth.users INSERT (and its AFTER INSERT trigger, in the same
    // transaction) has committed, so the matching public.users row is
    // guaranteed to already exist by the time we use elderUserId below.
    const { data: created, error: createError } = await adminClient.auth.admin.createUser({
      phone: elder_phone,
      phone_confirm: false,
      user_metadata: { display_name: elder_display_name },
    });
    if (createError) return json({ error: createError.message }, 400);
    elderUserId = created.user.id;
  }

  const { data: result, error: createCircleError } = await userClient.rpc("create_circle_with_elder", {
    p_elder_user_id: elderUserId,
    p_elder_display_name: elder_display_name,
    p_elder_phone: elder_phone,
    p_window_start_local: window_start_local,
    p_reminder_offset_min: reminder_offset_min,
    p_deadline_offset_min: deadline_offset_min,
    p_timezone: timezone,
  });

  if (createCircleError) return json({ error: createCircleError.message }, 400);
  return json(result);
});
