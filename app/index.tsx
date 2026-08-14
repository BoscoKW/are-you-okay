import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";

import { Screen } from "@/components/Screen";
import { Button } from "@/components/Button";
import { LanguagePicker } from "@/components/LanguagePicker";
import { useTranslation } from "@/context/LocaleContext";
import { colors, radii, spacing, typography } from "@/constants/theme";

/**
 * First-launch role selection. This is the fork in the road: everything
 * under app/elder is reachable only from here (or a consent deep link) and
 * everything under app/family only from here. v1 has exactly these two
 * roles — no admin/multi-contact chooser.
 */
export default function RoleSelectScreen() {
  const { t } = useTranslation();

  return (
    <Screen center>
      <View style={styles.languageRow}>
        <LanguagePicker compact />
      </View>

      <View style={styles.header}>
        <Text style={styles.title}>{t("roleSelectTitle")}</Text>
        <Text style={styles.subtitle}>{t("roleSelectSubtitle")}</Text>
      </View>

      <View style={styles.options}>
        <RoleOption
          icon="hand-left-outline"
          title={t("roleSelectElder")}
          hint={t("roleSelectElderHint")}
          onPress={() => router.push("/elder")}
        />
        <RoleOption
          icon="people-outline"
          title={t("roleSelectFamily")}
          hint={t("roleSelectFamilyHint")}
          onPress={() => router.push("/family/setup/account")}
        />
      </View>
    </Screen>
  );
}

function RoleOption({
  icon,
  title,
  hint,
  onPress,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  hint: string;
  onPress: () => void;
}) {
  return (
    <View style={styles.optionCard}>
      <Ionicons name={icon} size={32} color={colors.primary} style={styles.optionIcon} />
      <Text style={styles.optionHint}>{hint}</Text>
      <Button label={title} onPress={onPress} />
    </View>
  );
}

const styles = StyleSheet.create({
  languageRow: {
    alignItems: "flex-end",
  },
  header: {
    gap: spacing.sm,
    alignItems: "center",
  },
  title: {
    fontSize: typography.displayTitle,
    fontWeight: "800",
    color: colors.textPrimary,
    textAlign: "center",
  },
  subtitle: {
    fontSize: typography.bodyLarge,
    color: colors.textSecondary,
    textAlign: "center",
  },
  options: {
    gap: spacing.md,
    marginTop: spacing.lg,
  },
  optionCard: {
    borderWidth: 1.5,
    borderColor: colors.border,
    borderRadius: radii.lg,
    padding: spacing.lg,
    gap: spacing.sm,
    backgroundColor: colors.surface,
  },
  optionIcon: {
    marginBottom: spacing.xs,
  },
  optionHint: {
    fontSize: typography.body,
    color: colors.textSecondary,
  },
});
