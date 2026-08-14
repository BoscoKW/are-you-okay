import React, { useState } from "react";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";
import DateTimePicker, { type DateTimePickerEvent } from "@react-native-community/datetimepicker";

import { useTranslation } from "@/context/LocaleContext";
import { colors, radii, spacing, typography } from "@/constants/theme";

interface TimeWindowPickerProps {
  windowStart: Date;
  windowDeadline: Date;
  onChangeStart: (date: Date) => void;
  onChangeDeadline: (date: Date) => void;
}

/**
 * The one and only place a check-in window (start time + deadline) is set —
 * used both in family setup and on the elder's "accept, but change the
 * time" consent path, so the two never drift into different UI patterns.
 */
export function TimeWindowPicker({
  windowStart,
  windowDeadline,
  onChangeStart,
  onChangeDeadline,
}: TimeWindowPickerProps) {
  const { t } = useTranslation();

  return (
    <View style={styles.container}>
      <TimeRow label={t("setupWindowStartLabel")} value={windowStart} onChange={onChangeStart} />
      <TimeRow label={t("setupWindowDeadlineLabel")} value={windowDeadline} onChange={onChangeDeadline} />
      <Text style={styles.help}>{t("setupWindowHelp")}</Text>
    </View>
  );
}

function TimeRow({
  label,
  value,
  onChange,
}: {
  label: string;
  value: Date;
  onChange: (date: Date) => void;
}) {
  const { t } = useTranslation();
  const [show, setShow] = useState(false);
  const formatted = value.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });

  const handleChange = (event: DateTimePickerEvent, selectedDate?: Date) => {
    if (Platform.OS === "android") {
      setShow(false);
      if (event.type === "set" && selectedDate) onChange(selectedDate);
      return;
    }
    if (selectedDate) onChange(selectedDate);
  };

  return (
    <View style={styles.row}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Pressable
        onPress={() => setShow(true)}
        style={styles.valueButton}
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${formatted}`}
        hitSlop={8}
      >
        <Text style={styles.valueText}>{formatted}</Text>
      </Pressable>

      {show && (
        <View style={Platform.OS === "ios" ? styles.iosPickerWrap : undefined}>
          <DateTimePicker
            value={value}
            mode="time"
            display={Platform.OS === "ios" ? "spinner" : "default"}
            onChange={handleChange}
          />
          {Platform.OS === "ios" && (
            <Pressable onPress={() => setShow(false)} style={styles.doneButton} accessibilityRole="button">
              <Text style={styles.doneButtonText}>{t("continueButton")}</Text>
            </Pressable>
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.md,
  },
  row: {
    gap: spacing.xs,
  },
  rowLabel: {
    fontSize: typography.label,
    fontWeight: "600",
    color: colors.textPrimary,
  },
  valueButton: {
    alignSelf: "flex-start",
    minHeight: 48,
    minWidth: 120,
    justifyContent: "center",
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radii.sm,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  valueText: {
    fontSize: typography.bodyLarge,
    color: colors.textPrimary,
    fontWeight: "700",
  },
  iosPickerWrap: {
    backgroundColor: colors.surfaceMuted,
    borderRadius: radii.md,
    paddingBottom: spacing.sm,
  },
  doneButton: {
    alignSelf: "center",
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.lg,
  },
  doneButtonText: {
    color: colors.primary,
    fontWeight: "700",
    fontSize: typography.body,
  },
  help: {
    fontSize: typography.small,
    color: colors.textSecondary,
  },
});
