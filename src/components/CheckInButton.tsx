import React, { useRef } from "react";
import { Animated, Pressable, StyleSheet, Text, View } from "react-native";

import { useReducedMotion } from "@/hooks/useReducedMotion";
import { colors, ELDER_MIN_TOUCH_TARGET, radii, spacing, typography } from "@/constants/theme";

interface CheckInButtonProps {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  accessibilityHint?: string;
}

/**
 * The one button on the elder home screen. Non-negotiable specs:
 *  - min 88x88dp target (it's actually much larger — full-width square-ish)
 *  - 28px+ label text that wraps rather than clipping under large system fonts
 *  - fires on touch-release inside bounds, not touch-down, so a tremor that
 *    lifts off the target and lands elsewhere doesn't double-register
 *    (this is Pressable's default onPress behavior — release outside bounds
 *    cancels the press, which is exactly the tremor-safety property we want)
 *  - 7:1+ contrast against its background
 *  - any press animation has a static equivalent under reduced-motion
 */
export function CheckInButton({ label, onPress, disabled, accessibilityHint }: CheckInButtonProps) {
  const reduceMotion = useReducedMotion();
  const scale = useRef(new Animated.Value(1)).current;

  const animateTo = (value: number) => {
    if (reduceMotion) {
      scale.setValue(value);
      return;
    }
    Animated.spring(scale, {
      toValue: value,
      useNativeDriver: true,
      speed: 20,
      bounciness: 6,
    }).start();
  };

  return (
    <Pressable
      onPress={onPress}
      onPressIn={() => animateTo(0.97)}
      onPressOut={() => animateTo(1)}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: !!disabled }}
      hitSlop={spacing.md}
      style={({ pressed }) => [
        styles.touchArea,
        disabled && styles.disabled,
        pressed && !reduceMotion && styles.pressed,
      ]}
    >
      <Animated.View style={[styles.button, { transform: [{ scale }] }]}>
        <Text style={styles.label} maxFontSizeMultiplier={2.2}>
          {label}
        </Text>
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  touchArea: {
    width: "100%",
    minHeight: ELDER_MIN_TOUCH_TARGET * 3,
    alignItems: "center",
    justifyContent: "center",
  },
  disabled: {
    opacity: 0.5,
  },
  pressed: {
    opacity: 0.95,
  },
  button: {
    width: "100%",
    minWidth: ELDER_MIN_TOUCH_TARGET,
    minHeight: ELDER_MIN_TOUCH_TARGET * 3,
    backgroundColor: colors.primary,
    borderRadius: radii.lg,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.xl,
  },
  label: {
    color: colors.textOnPrimary,
    fontSize: typography.elderButtonLabel,
    fontWeight: "800",
    textAlign: "center",
    flexShrink: 1,
    flexWrap: "wrap",
  },
});
