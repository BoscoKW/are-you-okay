// Stubbed Expo push sender. The correctness of the state-transition logic in
// tick/index.ts does not depend on this actually delivering anything today —
// swap the TODO body for a real call once an Expo access token exists.

export interface ExpoPushMessage {
  title: string;
  body: string;
  data?: Record<string, unknown>;
}

export async function sendExpoPush(token: string, message: ExpoPushMessage): Promise<void> {
  // TODO: POST { to: token, ...message } to https://exp.host/--/api/v2/push/send
  // with an Expo access token (Authorization: Bearer <token>), and handle the
  // per-ticket error response (DeviceNotRegistered should deactivate the
  // device row). Left as a log-only no-op until real push credentials exist.
  console.log(`[sendExpoPush:stub] would send to ${token}:`, message);
}
