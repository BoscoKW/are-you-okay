import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";

import { useTranslation } from "@/context/LocaleContext";
import { colors, radii, spacing, typography } from "@/constants/theme";
import type { DisplayStatus } from "@/types/database";

interface StatusBadgeProps {
  status: DisplayStatus;
  /** Compact renders icon + short label inline (e.g. for the history strip). */
  compact?: boolean;
}

const STATUS_CONFIG: Record<
  DisplayStatus,
  { icon: keyof typeof Ionicons.glyphMap; color: string; labelKey: "statusCheckedIn" | "statusDueSoon" | "statusOverdue" | "statusUnresolved" }
> = {
  checked_in: { icon: "checkmark-circle", color: colors.statusCheckedIn, labelKey: "statusCheckedIn" },
  due_soon: { icon: "time-outline", color: colors.statusDueSoon, labelKey: "statusDueSoon" },
  overdue: { icon: "alert-circle-outline", color: colors.statusOverdue, labelKey: "statusOverdue" },
  unresolved: { icon: "call-outline", color: colors.statusUnresolved, labelKey: "statusUnresolved" },
};

/**
 * Status is ALWAYS icon + text together. Color alone never carries the
 * meaning — colorblind users and quick glances both need the icon shape and
 * the word, not just the hue.
 */
export function StatusBadge({ status, compact = false }: StatusBadgeProps) {
  const { t } = useTranslation();
  const config = STATUS_CONFIG[status];
  const label = t(config.labelKey);

  return (
    <View
      style={[styles.container, compact && styles.compactContainer, { borderColor: config.color }]}
      accessible
      accessibilityRole="text"
      accessibilityLabel={label}
    >
      <Ionicons name={config.icon} size={compact ? 16 : 20} color={config.color} />
      <Text style={[styles.label, compact && styles.compactLabel, { color: config.color }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    alignSelf: "flex-start",
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.sm,
    borderRadius: radii.pill,
    borderWidth: 1.5,
  },
  compactContainer: {
    paddingVertical: 2,
    paddingHorizontal: spacing.xs,
  },
  label: {
    fontSize: typography.body,
    fontWeight: "700",
  },
  compactLabel: {
    fontSize: typography.small,
  },
});
