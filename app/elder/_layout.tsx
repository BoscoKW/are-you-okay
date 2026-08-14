import React from "react";
import { Stack } from "expo-router";

/**
 * No headers, no nav chrome anywhere under the elder flow — the elder home
 * screen in particular must have zero controls beyond the check-in button
 * and its undo link. Consent is the one screen here that isn't the home
 * screen, and it deliberately still avoids any tab bar / drawer / settings
 * icon.
 */
export default function ElderLayout() {
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        gestureEnabled: false,
      }}
    />
  );
}
