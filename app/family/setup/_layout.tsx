import React from "react";
import { Stack } from "expo-router";

import { SetupProvider } from "@/context/SetupContext";

/**
 * Wraps the whole account -> elder-info -> window -> review wizard in one
 * provider so draft state survives navigating between the four screens.
 * Nothing here touches Supabase until review.tsx's "Send invite" — see
 * src/context/SetupContext.tsx.
 */
export default function FamilySetupLayout() {
  return (
    <SetupProvider>
      <Stack screenOptions={{ headerShown: false }} />
    </SetupProvider>
  );
}
