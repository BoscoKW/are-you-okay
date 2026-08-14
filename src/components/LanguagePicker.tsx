import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { useLocale } from "@/context/LocaleContext";
import { LOCALE_LABELS, SUPPORTED_LOCALES } from "@/lib/i18n";
import { colors, radii, spacing, typography } from "@/constants/theme";
import type { Locale } from "@/types/database";

interface LanguagePickerProps {
  /** Compact mode for headers/toolbars; default is a full-width segmented control for onboarding. */
  compact?: boolean;
}

/**
 * Lets the person using THIS device pick their own interface language.
 * Independent per person by design — see src/context/LocaleContext.tsx.
 */
export function LanguagePicker({ compact = false }: LanguagePickerProps) {
  const { locale, setLocale, t } = useLocale();

  return (
    <View style={compact ? styles.compactContainer : styles.container}>
      {!compact && <Text style={styles.label}>{t("languagePickerLabel")}</Text>}
      <View style={styles.segmentedControl}>
        {SUPPORTED_LOCALES.map((option) => (
          <LanguageOption
            key={option}
            option={option}
            selected={locale === option}
            compact={compact}
            onSelect={setLocale}
          />
        ))}
      </View>
    </View>
  );
}

function LanguageOption({
  option,
  selected,
  compact,
  onSelect,
}: {
  option: Locale;
  selected: boolean;
  compact: boolean;
  onSelect: (locale: Locale) => void;
}) {
  return (
    <Pressable
      onPress={() => onSelect(option)}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={LOCALE_LABELS[option]}
      style={[
        styles.segment,
        compact && styles.segmentCompact,
        selected && styles.segmentSelected,
      ]}
      hitSlop={8}
    >
      <Text
        style={[
          styles.segmentText,
          compact && styles.segmentTextCompact,
          selected && styles.segmentTextSelected,
        ]}
      >
        {LOCALE_LABELS[option]}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.xs,
  },
  compactContainer: {
    alignSelf: "flex-end",
  },
  label: {
    fontSize: typography.label,
    color: colors.textSecondary,
    fontWeight: "600",
  },
  segmentedControl: {
    flexDirection: "row",
    backgroundColor: colors.surfaceMuted,
    borderRadius: radii.md,
    padding: 4,
    gap: 4,
  },
  segment: {
    flex: 1,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radii.sm,
    alignItems: "center",
    justifyContent: "center",
    minHeight: 44,
  },
  segmentCompact: {
    flex: 0,
    paddingVertical: 6,
    paddingHorizontal: 10,
    minHeight: 36,
  },
  segmentSelected: {
    backgroundColor: colors.surface,
    shadowColor: colors.textPrimary,
    shadowOpacity: 0.08,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 1 },
    elevation: 1,
  },
  segmentText: {
    fontSize: typography.body,
    color: colors.textSecondary,
    fontWeight: "600",
  },
  segmentTextCompact: {
    fontSize: typography.small,
  },
  segmentTextSelected: {
    color: colors.textPrimary,
  },
});
