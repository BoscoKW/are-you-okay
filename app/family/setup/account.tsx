import React, { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";

import { Screen } from "@/components/Screen";
import { Button } from "@/components/Button";
import { TextField } from "@/components/TextField";
import { LanguagePicker } from "@/components/LanguagePicker";
import { useTranslation } from "@/context/LocaleContext";
import { useSetup } from "@/context/SetupContext";
import { usePhoneAuth } from "@/hooks/usePhoneAuth";
import { registerAndSaveDevice } from "@/lib/notifications";
import { colors, spacing, typography } from "@/constants/theme";

/**
 * Step 1 of the family wizard: create an account, no password. Phone OTP
 * (signInWithOtp -> verifyOtp) matches supabase/migrations/0001_init.sql's
 * handle_new_auth_user trigger, which mirrors the new auth.users row into
 * public.users — display_name comes along for free since sendCode() stamps
 * it into the signup's user_metadata.
 */
export default function FamilyAccountScreen() {
  const { t } = useTranslation();
  const { state, setContactName } = useSetup();
  const auth = usePhoneAuth();
  const [name, setName] = useState(state.contactName);
  const [validationError, setValidationError] = useState<string | null>(null);

  const handleSendCode = async () => {
    if (!name.trim() || !auth.phone.trim()) {
      setValidationError(t("errorRequired"));
      return;
    }
    setValidationError(null);
    setContactName(name.trim());
    await auth.sendCode(name.trim());
  };

  const handleVerifyCode = async () => {
    if (!auth.code.trim()) {
      setValidationError(t("errorRequired"));
      return;
    }
    setValidationError(null);
    const ok = await auth.verifyCode();
    if (ok) {
      registerAndSaveDevice().catch(() => {});
      router.push("/family/setup/elder-info");
    }
  };

  const error = validationError ?? auth.error;

  return (
    <Screen>
      <View style={styles.languageRow}>
        <LanguagePicker compact />
      </View>

      <Text style={styles.title}>{t("setupAccountTitle")}</Text>
      <Text style={styles.subtitle}>
        {auth.step === "phone" ? t("setupAccountSubtitle") : t("setupAccountCheckMessage")}
      </Text>

      {auth.step === "phone" ? (
        <View style={styles.stack}>
          <TextField
            label={t("setupAccountNameLabel")}
            placeholder={t("setupAccountNamePlaceholder")}
            value={name}
            onChangeText={setName}
            autoComplete="name"
          />
          <TextField
            label={t("setupAccountPhoneLabel")}
            placeholder={t("setupAccountPhonePlaceholder")}
            value={auth.phone}
            onChangeText={auth.setPhone}
            keyboardType="phone-pad"
            textContentType="telephoneNumber"
            autoComplete="tel"
          />
        </View>
      ) : (
        <TextField
          label={t("setupAccountCodeLabel")}
          placeholder={t("setupAccountCodePlaceholder")}
          value={auth.code}
          onChangeText={auth.setCode}
          keyboardType="number-pad"
        />
      )}

      {!!error && <Text style={styles.error}>{error}</Text>}

      <View style={styles.stack}>
        {auth.step === "phone" ? (
          <Button label={t("setupAccountSendLinkButton")} onPress={handleSendCode} loading={auth.busy} />
        ) : (
          <>
            <Button label={t("setupAccountVerifyButton")} onPress={handleVerifyCode} loading={auth.busy} />
            <Button
              label={t("setupAccountResend")}
              variant="text"
              onPress={() => auth.sendCode(name.trim())}
              disabled={auth.busy}
            />
          </>
        )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  languageRow: {
    alignItems: "flex-end",
  },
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
