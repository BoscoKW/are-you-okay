import { Platform } from "react-native";
import * as Device from "expo-device";
import * as Notifications from "expo-notifications";

import { supabase } from "@/lib/supabase";

/**
 * Push notifications are used for exactly two things in v1, matching
 * notifications.kind in supabase/migrations/0001_init.sql:
 *  - "reminder": the elder's single nudge, sent when tick_process_due_cycles()
 *    advances a cycle from pending -> reminded (window_start_local + reminder_offset_min)
 *  - "escalation": the contact's alert, sent when a cycle advances reminded -> escalating
 *    (window_start_local + deadline_offset_min)
 * No other notification types exist in v1 (no marketing, no digest, etc).
 * The actual sending is server-side (tick + a push worker, not in this repo's
 * scope) — this file only handles the client half: requesting permission and
 * registering this device's Expo push token in the `devices` table.
 */

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

export interface PushRegistrationResult {
  granted: boolean;
  /** The Expo push token to store on circle_members, or null if permission was denied. */
  expoPushToken: string | null;
  error?: string;
}

/**
 * Requests notification permission and returns an Expo push token.
 * Call this once, after the elder accepts consent or the family contact
 * finishes account setup — not on cold start, so the permission prompt has
 * context.
 */
export async function registerForPushNotifications(): Promise<PushRegistrationResult> {
  if (!Device.isDevice) {
    return {
      granted: false,
      expoPushToken: null,
      error: "Push notifications require a physical device.",
    };
  }

  const { status: existingStatus } = await Notifications.getPermissionsAsync();
  let finalStatus = existingStatus;

  if (existingStatus !== "granted") {
    const { status } = await Notifications.requestPermissionsAsync();
    finalStatus = status;
  }

  if (finalStatus !== "granted") {
    return { granted: false, expoPushToken: null, error: "Permission not granted." };
  }

  if (Platform.OS === "android") {
    await Notifications.setNotificationChannelAsync("default", {
      name: "Are You Okay",
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 250, 250, 250],
    });
  }

  try {
    const tokenResponse = await Notifications.getExpoPushTokenAsync();
    return { granted: true, expoPushToken: tokenResponse.data };
  } catch (error) {
    return {
      granted: true,
      expoPushToken: null,
      error: error instanceof Error ? error.message : "Failed to get push token.",
    };
  }
}

/**
 * Registers for push and, if successful, upserts the token into the
 * `devices` table (user_id, expo_push_token, platform, active) so the tick
 * scheduler's push sender can find it. Requires an authenticated session —
 * call this after the elder accepts consent or after the contact signs in,
 * never before. Best-effort: failures are swallowed by design, since not
 * being able to register a push token should never block a check-in or an
 * invite from going through.
 */
export async function registerAndSaveDevice(): Promise<PushRegistrationResult> {
  const result = await registerForPushNotifications();
  if (!result.granted || !result.expoPushToken) return result;

  try {
    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData.session?.user.id;
    if (!userId) return result;

    await supabase.from("devices").upsert(
      {
        user_id: userId,
        expo_push_token: result.expoPushToken,
        platform: Platform.OS === "ios" ? "ios" : "android",
        active: true,
      },
      { onConflict: "user_id,expo_push_token" }
    );
  } catch {
    // Best-effort — see doc comment above.
  }

  return result;
}

/** Subscribe to notifications the app receives while foregrounded. Returns an unsubscribe fn. */
export function subscribeToNotificationsReceived(
  handler: (notification: Notifications.Notification) => void
): () => void {
  const subscription = Notifications.addNotificationReceivedListener(handler);
  return () => subscription.remove();
}

/** Subscribe to the user tapping a notification (foreground, background, or cold start). */
export function subscribeToNotificationResponse(
  handler: (response: Notifications.NotificationResponse) => void
): () => void {
  const subscription = Notifications.addNotificationResponseReceivedListener(handler);
  return () => subscription.remove();
}
