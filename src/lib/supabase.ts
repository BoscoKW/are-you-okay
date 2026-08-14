import "react-native-get-random-values";
import "react-native-url-polyfill/auto";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { createClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL ?? "";
const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? "";

if (!supabaseUrl || !supabaseAnonKey) {
  // Fail loudly in dev rather than silently no-op-ing every query.
  console.warn(
    "[supabase] EXPO_PUBLIC_SUPABASE_URL / EXPO_PUBLIC_SUPABASE_ANON_KEY are not set. " +
      "Copy .env.example to .env and fill in your project values."
  );
}

/**
 * Shared Supabase client for the whole app. Both the elder and the family
 * contact authenticate the same way — phone OTP, no passwords — see
 * src/hooks/usePhoneAuth.ts. This matches supabase/migrations/0001_init.sql's
 * handle_new_auth_user trigger, which mirrors every new auth.users row into
 * public.users automatically.
 */
export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    storage: AsyncStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});

/**
 * GET requests to edge functions that must work unauthenticated (currently
 * just invite-accept's token preview) aren't supported by
 * supabase.functions.invoke's POST-oriented API, so this calls the gateway
 * directly. Both `apikey` and `Authorization: Bearer <anon key>` are sent
 * since Supabase's edge gateway commonly requires the former and, unless
 * verify_jwt is explicitly disabled for the function, the latter too.
 */
export async function invokeEdgeFunctionGet<T>(
  functionName: string,
  params: Record<string, string>
): Promise<{ data: T | null; error: string | null }> {
  try {
    const query = new URLSearchParams(params).toString();
    const res = await fetch(`${supabaseUrl}/functions/v1/${functionName}?${query}`, {
      method: "GET",
      headers: {
        apikey: supabaseAnonKey,
        Authorization: `Bearer ${supabaseAnonKey}`,
      },
    });
    const json = await res.json();
    if (!res.ok) return { data: null, error: json?.error ?? `Request failed (${res.status})` };
    return { data: json as T, error: null };
  } catch (err) {
    return { data: null, error: err instanceof Error ? err.message : "Network error." };
  }
}
