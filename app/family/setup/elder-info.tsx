import React, { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";

import { Screen } from "@/components/Screen";
import { Button } from "@/components/Button";
import { TextField } from "@/components/TextField";
import { useTranslation } from "@/context/LocaleContext";
import { useSetup } from "@/context/SetupContext";
import { colors, spacing, typography } from "@/constants/theme";

export default function ElderInfoScreen() {
  const { t } = useTranslation();
  const { state, setElderInfo } = useSetup();
  const [name, setName] = useState(state.elderName);
  const [phone, setPhone] = useState(state.elderPhone);
  const [error, setError] = useState<string | null>(null);

  const handleContinue = () => {
    if (!name.trim() || !phone.trim()) {
      setError(t("errorRequired"));
      return;
    }
    setElderInfo(name.trim(), phone.trim());
    router.push("/family/setup/window");
  };

  return (
    <Screen>
      <Text style={styles.title}>{t("setupElderInfoTitle")}</Text>
      <Text style={styles.subtitle}>{t("setupElderInfoSubtitle")}</Text>

      <TextField
        label={t("setupElderInfoNameLabel")}
        placeholder={t("setupElderInfoNamePlaceholder")}
        value={name}
        onChangeText={setName}
        autoComplete="name"
      />
      <TextField
        label={t("setupElderInfoPhoneLabel")}
        placeholder={t("setupElderInfoPhonePlaceholder")}
        value={phone}
        onChangeText={setPhone}
        keyboardType="phone-pad"
        autoComplete="tel"
      />

      {!!error && <Text style={styles.error}>{error}</Text>}

      <View style={styles.stack}>
        <Button label={t("continueButton")} onPress={handleContinue} />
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
    marginTop: spacing.md,
  },
  error: {
    color: colors.danger,
    fontSize: typography.body,
  },
});
