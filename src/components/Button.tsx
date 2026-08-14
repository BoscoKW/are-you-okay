import React from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";

import { colors, radii, spacing, typography } from "@/constants/theme";

type ButtonVariant = "primary" | "secondary" | "danger" | "text";
type ButtonSize = "default" | "large";

interface ButtonProps {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  size?: ButtonSize;
  disabled?: boolean;
  loading?: boolean;
  accessibilityHint?: string;
}

/**
 * General-purpose button for family/onboarding/consent screens. Not used on
 * the elder home screen — that screen has exactly one control (CheckInButton)
 * plus a low-key text link, by design.
 */
export function Button({
  label,
  onPress,
  variant = "primary",
  size = "default",
  disabled,
  loading,
  accessibilityHint,
}: ButtonProps) {
  const isDisabled = disabled || loading;

  return (
    <Pressable
      onPress={onPress}
      disabled={isDisabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: isDisabled }}
      hitSlop={8}
      style={({ pressed }) => [
        styles.base,
        size === "large" && styles.baseLarge,
        variantStyles[variant].container,
        isDisabled && styles.disabled,
        pressed && !isDisabled && styles.pressed,
      ]}
    >
      <View style={styles.content}>
        {loading && (
          <ActivityIndicator
            color={variant === "primary" || variant === "danger" ? colors.textOnPrimary : colors.primary}
            style={styles.spinner}
          />
        )}
        <Text
          style={[styles.label, size === "large" && styles.labelLarge, variantStyles[variant].label]}
          maxFontSizeMultiplier={1.8}
        >
          {label}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: 52,
    borderRadius: radii.md,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
  baseLarge: {
    minHeight: 88,
    paddingVertical: spacing.md,
  },
  content: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  spinner: {
    marginRight: spacing.xs,
  },
  disabled: {
    opacity: 0.5,
  },
  pressed: {
    opacity: 0.9,
  },
  label: {
    fontSize: typography.body,
    fontWeight: "700",
    textAlign: "center",
  },
  labelLarge: {
    fontSize: typography.bodyLarge,
  },
});

const variantStyles: Record<ButtonVariant, { container: object; label: object }> = {
  primary: {
    container: { backgroundColor: colors.primary },
    label: { color: colors.textOnPrimary },
  },
  secondary: {
    container: { backgroundColor: colors.surface, borderWidth: 1.5, borderColor: colors.border },
    label: { color: colors.textPrimary },
  },
  danger: {
    container: { backgroundColor: colors.danger },
    label: { color: colors.textOnPrimary },
  },
  text: {
    container: { backgroundColor: "transparent", minHeight: 44 },
    label: { color: colors.primary },
  },
};
