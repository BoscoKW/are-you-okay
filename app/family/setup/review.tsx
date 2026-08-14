import React, { useState } from "react";
import { Share, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import * as Linking from "expo-linking";

import { Screen } from "@/components/Screen";
import { Button } from "@/components/Button";
import { useTranslation } from "@/context/LocaleContext";
import { useSetup } from "@/context/SetupContext";
import { supabase } from "@/lib/supabase";
import { dateToTimeString, deriveOffsetsFromTimes, formatTimeLabel } from "@/lib/checkins";
import { colors, radii, spacing, typography } from "@/constants/theme";

type Phase = "review" | "sent";

interface CircleCreateResponse {
  circle_id: string;
  invite_id: string;
  invite_token: string;
  invite_expires_at: string;
}

/**
 * Final step of the family wizard. Calls the circle-create edge function
 * (supabase/functions/circle-create) rather than writing tables directly —
 * that function pre-provisions the elder's auth.users row via the Auth
 * Admin API (service-role only, which this client can never hold), then
 * atomically creates the circle, both circle_members rows, a DISABLED
 * checkin_rules row, and a fresh invites row. The circle stays inert until
 * the elder completes the consent screen at that invite's token — see
 * app/elder/consent/[token].tsx.
 */
export default function SetupReviewScreen() {
  const { t } = useTranslation();
  const { state, reset } = useSetup();
  const [phase, setPhase] = useState<Phase>("review");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [inviteLink, setInviteLink] = useState<string | null>(null);

  const windowStartLabel = formatTimeLabel(state.windowStart);
  const windowDeadlineLabel = formatTimeLabel(state.windowDeadline);

  const handleSendInvite = async () => {
    setBusy(true);
    setError(null);
    try {
      const { deadlineOffsetMin, reminderOffsetMin } = deriveOffsetsFromTimes(
        state.windowStart,
        state.windowDeadline
      );
      const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;

      const { data, error: invokeError } = await supabase.functions.invoke<CircleCreateResponse>(
        "circle-create",
        {
          body: {
            elder_display_name: state.elderName,
            elder_phone: state.elderPhone,
            window_start_local: dateToTimeString(state.windowStart),
            reminder_offset_min: reminderOffsetMin,
            deadline_offset_min: deadlineOffsetMin,
            timezone,
          },
        }
      );

      if (invokeError || !data) throw invokeError ?? new Error(t("errorGeneric"));

      const link = Linking.createURL(`/elder/consent/${data.invite_token}`);
      setInviteLink(link);
      setPhase("sent");
    } catch (err) {
      setError(err instanceof Error ? err.message : t("errorGeneric"));
    } finally {
      setBusy(false);
    }
  };

  const handleShareLink = () => {
    if (!inviteLink) return;
    Share.share({ message: inviteLink }).catch(() => {});
  };

  const handleDone = () => {
    reset();
    router.replace("/family/dashboard");
  };

  if (phase === "sent") {
    return (
      <Screen center>
        <View style={styles.sentBlock}>
          <Text style={styles.title}>{t("setupReviewSentTitle")}</Text>
          <Text style={styles.subtitle}>
            {t("setupReviewSentSubtitle", { elderName: state.elderName })}
          </Text>
          <View style={styles.stack}>
            <Button label={t("setupReviewShareButton")} onPress={handleShareLink} variant="secondary" />
            <Button label={t("setupReviewDoneButton")} onPress={handleDone} />
          </View>
        </View>
      </Screen>
    );
  }

  return (
    <Screen>
      <Text style={styles.title}>{t("setupReviewTitle")}</Text>
      <Text style={styles.subtitle}>{t("setupReviewSubtitle", { elderName: state.elderName })}</Text>

      <View style={styles.card}>
        <ReviewRow label={t("setupReviewElderLabel")} value={state.elderName} />
        <ReviewRow
          label={t("setupReviewWindowLabel")}
          value={t("setupReviewWindowValue", { start: windowStartLabel, deadline: windowDeadlineLabel })}
        />
      </View>

      {!!error && <Text style={styles.error}>{error}</Text>}

      <View style={styles.stack}>
        <Button label={t("setupReviewSendButton")} onPress={handleSendInvite} loading={busy} />
        <Button label={t("backButton")} variant="text" onPress={() => router.back()} disabled={busy} />
      </View>
    </Screen>
  );
}

function ReviewRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.row}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={styles.rowValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  title: {
    fontSize: typography.title,
    fontWeight: "800",
    color: colors.textPrimary,
    textAlign: "center",
  },
  subtitle: {
    fontSize: typography.body,
    color: colors.textSecondary,
    textAlign: "center",
  },
  card: {
    backgroundColor: colors.surfaceMuted,
    borderRadius: radii.md,
    padding: spacing.md,
    gap: spacing.md,
  },
  row: {
    gap: 2,
  },
  rowLabel: {
    fontSize: typography.small,
    color: colors.textSecondary,
    fontWeight: "600",
  },
  rowValue: {
    fontSize: typography.bodyLarge,
    color: colors.textPrimary,
    fontWeight: "700",
  },
  stack: {
    gap: spacing.sm,
    marginTop: spacing.md,
  },
  sentBlock: {
    gap: spacing.md,
    alignItems: "center",
  },
  error: {
    color: colors.danger,
    fontSize: typography.body,
    textAlign: "center",
  },
});
