import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";

import { Screen } from "@/components/Screen";
import { Button } from "@/components/Button";
import { TimeWindowPicker } from "@/components/TimeWindowPicker";
import { useTranslation } from "@/context/LocaleContext";
import { useSetup } from "@/context/SetupContext";
import { colors, spacing, typography } from "@/constants/theme";

export default function SetupWindowScreen() {
  const { t } = useTranslation();
  const { state, setWindowStart, setWindowDeadline } = useSetup();

  return (
    <Screen>
      <Text style={styles.title}>{t("setupWindowTitle")}</Text>
      <Text style={styles.subtitle}>{t("setupWindowSubtitle")}</Text>

      <TimeWindowPicker
        windowStart={state.windowStart}
        windowDeadline={state.windowDeadline}
        onChangeStart={setWindowStart}
        onChangeDeadline={setWindowDeadline}
      />

      <View style={styles.stack}>
        <Button label={t("continueButton")} onPress={() => router.push("/family/setup/review")} />
        <Button label={t("backButton")} variant="text" onPress={() => router.back()} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: {
    fontSize: typography.title,
    fontWeight: "800",
    color: colors.textPrimary,
  },
  subtitle: {
    fontSize: typography.body,
    color: colors.textSecondary,
  },
  stack: {
    gap: spacing.sm,
    marginTop: spacing.lg,
  },
});
