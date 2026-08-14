import React, { useEffect, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";

import { Screen } from "@/components/Screen";
import { LanguagePicker } from "@/components/LanguagePicker";
import { useTranslation } from "@/context/LocaleContext";
import { supabase } from "@/lib/supabase";
import { colors, spacing, typography } from "@/constants/theme";

/**
 * Landing spot for "I'm checking in" from role selection. The elder side is
 * invite-only in v1 — there is no self-serve "create my own check-in" path,
 * so this screen either forwards someone who already accepted an invite
 * straight to their home screen, or explains that they need the link their
 * family member sent them.
 */
export default function ElderLandingScreen() {
  const { t } = useTranslation();
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    let cancelled = false;

    async function checkExistingMembership() {
      const { data: sessionData } = await supabase.auth.getSession();
      const userId = sessionData.session?.user.id;
      if (!userId) {
        if (!cancelled) setChecking(false);
        return;
      }

      const { data: membership } = await supabase
        .from("circle_members")
        .select("id")
        .eq("user_id", userId)
        .eq("role", "elder")
        .eq("active", true)
        .limit(1)
        .maybeSingle();

      if (cancelled) return;
      if (membership) {
        router.replace("/elder/home");
      } else {
        setChecking(false);
      }
    }

    checkExistingMembership();
    return () => {
      cancelled = true;
    };
  }, []);

  if (checking) {
    return (
      <Screen center>
        <ActivityIndicator size="large" color={colors.primary} />
      </Screen>
    );
  }

  return (
    <Screen center>
      <View style={styles.languageRow}>
        <LanguagePicker compact />
      </View>
      <View style={styles.body}>
        <Ionicons name="mail-open-outline" size={48} color={colors.primary} />
        <Text style={styles.title}>{t("elderWaitingTitle")}</Text>
        <Text style={styles.message}>{t("elderWaitingBody")}</Text>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  languageRow: {
    alignItems: "flex-end",
    marginBottom: spacing.lg,
  },
  body: {
    alignItems: "center",
    gap: spacing.md,
  },
  title: {
    fontSize: typography.title,
    fontWeight: "700",
    color: colors.textPrimary,
    textAlign: "center",
  },
  message: {
    fontSize: typography.bodyLarge,
    color: colors.textSecondary,
    textAlign: "center",
  },
});
