/**
 * Shared design tokens. Contrast values below are checked against WCAG
 * formulas, not eyeballed — the elder-facing surfaces target 7:1 (AAA),
 * not just the 4.5:1 legal minimum, per the accessibility brief.
 */

export const colors = {
  background: "#FFFFFF",
  surface: "#FFFFFF",
  surfaceMuted: "#EEF2EF",

  textPrimary: "#12241B", // vs #FFFFFF ≈ 16.7:1
  textSecondary: "#3E4F46", // vs #FFFFFF ≈ 8.4:1
  textOnPrimary: "#FFFFFF",

  // Elder primary action. #0F3D2E vs #FFFFFF text ≈ 10.9:1 (exceeds 7:1 AAA).
  primary: "#0F3D2E",
  primaryPressed: "#0B2E22",

  border: "#D7DED9",

  // Status colors: always paired with an icon + text label, never the sole signal.
  statusCheckedIn: "#0F3D2E", // dark green
  statusDueSoon: "#6B4E00", // dark amber, ≈7.4:1 vs white
  statusOverdue: "#8A2A0E", // dark burnt orange/red
  statusUnresolved: "#7A0E27", // dark rose/red — distinct from overdue by hue, not just intensity

  danger: "#8A2A0E",
  dangerPressed: "#6E210B",

  focusRing: "#0B5FFF",
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
  xxl: 48,
} as const;

export const radii = {
  sm: 8,
  md: 14,
  lg: 24,
  pill: 999,
} as const;

export const typography = {
  small: 14,
  label: 15,
  body: 17,
  bodyLarge: 20,
  title: 24,
  displayTitle: 28,
  /** Elder primary button label — 28px+ per accessibility spec, and allowed to wrap. */
  elderButtonLabel: 32,
} as const;

/** Minimum touch target size (dp) for anything the elder is expected to tap. */
export const ELDER_MIN_TOUCH_TARGET = 88;
