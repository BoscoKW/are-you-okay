import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";

import { useTranslation } from "@/context/LocaleContext";
import { colors, radii, spacing, typography } from "@/constants/theme";
import type { HistoryDay, HistoryDayStatus } from "@/types/database";

interface HistoryStripProps {
  days: HistoryDay[];
}

const INTL_LOCALE: Record<string, string> = { en: "en-US", yue: "zh-HK" };

const DAY_CONFIG: Record<
  HistoryDayStatus,
  { icon: keyof typeof Ionicons.glyphMap; color: string; labelKey: "statusCheckedIn" | "statusUnresolved" }
> = {
  checked_in: { icon: "checkmark-circle", color: colors.statusCheckedIn, labelKey: "statusCheckedIn" },
  confirmed_phone: { icon: "call", color: colors.statusCheckedIn, labelKey: "statusCheckedIn" },
  missed: { icon: "close-circle", color: colors.statusOverdue, labelKey: "statusUnresolved" },
  pending: { icon: "ellipse-outline", color: colors.textSecondary, labelKey: "statusCheckedIn" },
  no_data: { icon: "remove-outline", color: colors.border, labelKey: "statusCheckedIn" },
};

/** Read-only 7-day strip on the family dashboard. Each day pairs an icon with its weekday letter — never color alone. */
export function HistoryStrip({ days }: HistoryStripProps) {
  const { t, locale } = useTranslation();
  const intlLocale = INTL_LOCALE[locale] ?? "en-US";

  return (
    <View style={styles.container}>
      {days.map((day) => {
        const config = DAY_CONFIG[day.status];
        const date = new Date(`${day.date}T00:00:00`);
        const weekdayLabel = new Intl.DateTimeFormat(intlLocale, { weekday: "narrow" }).format(date);
        const dayNumber = date.getDate();
        const statusWord = day.status === "missed" ? t("statusUnresolved") : t(config.labelKey);

        return (
          <View
            key={day.date}
            style={styles.day}
            accessible
            accessibilityRole="text"
            accessibilityLabel={`${weekdayLabel} ${dayNumber}: ${statusWord}`}
          >
            <Text style={styles.weekday}>{weekdayLabel}</Text>
            <Ionicons name={config.icon} size={22} color={config.color} />
            <Text style={styles.dayNumber}>{dayNumber}</Text>
          </View>
        );
      })}
    </View>
  );
}

const ELDER_HISTORY_COLUMN_WIDTH = 36;

const styles = StyleSheet.create({
  container: {
    flexDirection: "row",
    justifyContent: "space-between",
    backgroundColor: colors.surfaceMuted,
    borderRadius: radii.md,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.sm,
  },
  day: {
    alignItems: "center",
    gap: 4,
    minWidth: ELDER_HISTORY_COLUMN_WIDTH,
  },
  weekday: {
    fontSize: typography.small,
    color: colors.textSecondary,
    fontWeight: "600",
  },
  dayNumber: {
    fontSize: typography.small,
    color: colors.textSecondary,
  },
});
