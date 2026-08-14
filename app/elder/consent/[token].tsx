import React, { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { Ionicons } from "@expo/vector-icons";

import { Screen } from "@/components/Screen";
import { Button } from "@/components/Button";
import { TextField } from "@/components/TextField";
import { LanguagePicker } from "@/components/LanguagePicker";
import { TimeWindowPicker } from "@/components/TimeWindowPicker";
import { useTranslation } from "@/context/LocaleContext";
import { usePhoneAuth } from "@/hooks/usePhoneAuth";
import { invokeEdgeFunctionGet, supabase } from "@/lib/supabase";
import { computeDeadlineDate, dateToTimeString, deriveOffsetsFromTimes, formatTimeLabel, timeStringToDate } from "@/lib/checkins";
import { registerAndSaveDevice } from "@/lib/notifications";
import { colors, radii, spacing, typography } from "@/constants/theme";
import type { CheckinRule, Invite } from "@/types/database";

type PendingAction = "accept" | "accept_change" | "decline";

type ViewState =
  | { kind: "loading" }
  | { kind: "not_found" }
  | { kind: "expired" }
  | { kind: "already_archived" }
  | { kind: "auth" }
  | { kind: "wrong_account" }
  | { kind: "summary" }
  | { kind: "change_time" }
  | { kind: "decline_confirm" }
  | { kind: "declined" }
  | { kind: "accepted" };

interface CircleDetails {
  circleId: string;
  contactName: string;
  rule: CheckinRule;
}

interface AcceptInviteResponse {
  circle_id: string;
  status: "accepted" | "declined" | "already_archived";
}

/**
 * The most important screen in the app. Opened via the invite link
 * (areyouokay://elder/consent/<token>). Nothing about the proposed circle
 * goes live until the elder completes ONE of the three choices here —
 * enforced server-side by accept_invite() (supabase/migrations/0003_functions.sql),
 * not just by this screen's UI.
 *
 * Data-access note (worth keeping in mind if you're re-reading this next to
 * the schema): create_circle_with_elder() (0004_circle_create.sql) adds the
 * elder as an ACTIVE circle_members row at circle-creation time — before
 * they've seen or accepted anything. That means once the elder authenticates
 * (phone OTP against the number their family member entered), normal RLS
 * already lets them read the circle, the contact's name, and the proposed
 * checkin_rules — checkin_rules.enabled just stays false until accept_invite
 * flips it. So the auth step below isn't a commitment, it's purely an
 * identity check that unlocks reading the real proposal before any of the
 * three choices are made.
 */
export default function ElderConsentScreen() {
  const { token } = useLocalSearchParams<{ token: string }>();
  const { t } = useTranslation();
  const auth = usePhoneAuth();

  const [view, setView] = useState<ViewState>({ kind: "loading" });
  const [invite, setInvite] = useState<Invite | null>(null);
  const [details, setDetails] = useState<CircleDetails | null>(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [authValidationError, setAuthValidationError] = useState<string | null>(null);

  const [editedStart, setEditedStart] = useState<Date>(() => new Date(new Date().setHours(8, 0, 0, 0)));
  const [editedDeadline, setEditedDeadline] = useState<Date>(() => new Date(new Date().setHours(12, 0, 0, 0)));

  // Step 1: unauthenticated preview — just enough to validate the link and prefill the phone field.
  useEffect(() => {
    let cancelled = false;

    async function loadPreview() {
      if (!token) {
        setView({ kind: "not_found" });
        return;
      }

      const { data, error } = await invokeEdgeFunctionGet<{ invite: Invite }>("invite-accept", {
        token: String(token),
      });

      if (cancelled) return;

      if (error || !data?.invite) {
        setView({ kind: "not_found" });
        return;
      }

      const inviteRow = data.invite;
      if (new Date(inviteRow.expires_at).getTime() < Date.now()) {
        setView({ kind: "expired" });
        return;
      }

      setInvite(inviteRow);
      auth.setPhone(inviteRow.invited_phone);

      const { data: sessionData } = await supabase.auth.getSession();
      if (!cancelled) {
        setView(sessionData.session ? { kind: "loading" } : { kind: "auth" });
        if (sessionData.session) await loadCircleDetails(inviteRow);
      }
    }

    loadPreview();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  // Step 2 (post-auth): now readable via normal RLS — see the file header comment.
  const loadCircleDetails = useCallback(async (inviteRow: Invite) => {
    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData.session?.user.id;
    if (!userId) {
      setView({ kind: "auth" });
      return;
    }

    const { data: membership } = await supabase
      .from("circle_members")
      .select("circle_id")
      .eq("user_id", userId)
      .eq("role", "elder")
      .eq("circle_id", inviteRow.circle_id)
      .maybeSingle();

    if (!membership) {
      setView({ kind: "wrong_account" });
      return;
    }

    const [{ data: contactMember }, { data: rule }] = await Promise.all([
      supabase
        .from("circle_members")
        .select("*, users(*)")
        .eq("circle_id", membership.circle_id)
        .eq("role", "contact")
        .maybeSingle(),
      supabase.from("checkin_rules").select("*").eq("circle_id", membership.circle_id).maybeSingle(),
    ]);

    if (!rule) {
      setView({ kind: "not_found" });
      return;
    }

    const ruleRow = rule as CheckinRule;
    setDetails({
      circleId: membership.circle_id,
      contactName: (contactMember as { users?: { display_name?: string } } | null)?.users?.display_name ?? "",
      rule: ruleRow,
    });
    setEditedStart(timeStringToDate(ruleRow.window_start_local));
    setEditedDeadline(computeDeadlineDate(ruleRow));
    setView({ kind: "summary" });
  }, []);

  const submitToBackend = useCallback(
    async (
      action: "accept" | "decline",
      overrides?: {
        window_start_local: string;
        reminder_offset_min: number;
        deadline_offset_min: number;
        timezone: string;
      }
    ) => {
      if (!invite) return;
      setBusy(true);
      setActionError(null);
      try {
        const { data, error } = await supabase.functions.invoke<AcceptInviteResponse>("invite-accept", {
          body: { token: invite.token, action, overrides },
        });
        if (error || !data) throw error ?? new Error(t("errorGeneric"));

        if (data.status === "already_archived") {
          setView({ kind: "already_archived" });
        } else if (data.status === "declined") {
          setView({ kind: "declined" });
        } else {
          registerAndSaveDevice().catch(() => {});
          setView({ kind: "accepted" });
        }
      } catch (err) {
        setActionError(err instanceof Error ? err.message : t("errorGeneric"));
      } finally {
        setBusy(false);
      }
    },
    [invite, t]
  );

  const performAction = useCallback(
    async (action: PendingAction) => {
      if (action === "decline") {
        await submitToBackend("decline");
        return;
      }
      if (action === "accept_change") {
        const { deadlineOffsetMin, reminderOffsetMin } = deriveOffsetsFromTimes(editedStart, editedDeadline);
        await submitToBackend("accept", {
          window_start_local: dateToTimeString(editedStart),
          reminder_offset_min: reminderOffsetMin,
          deadline_offset_min: deadlineOffsetMin,
          timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        });
        return;
      }
      await submitToBackend("accept");
    },
    [editedStart, editedDeadline, submitToBackend]
  );

  const handleSendAuthCode = async () => {
    if (!auth.phone.trim()) {
      setAuthValidationError(t("errorRequired"));
      return;
    }
    setAuthValidationError(null);
    await auth.sendCode();
  };

  const handleVerifyAuthCode = async () => {
    if (!auth.code.trim() || !invite) {
      setAuthValidationError(t("errorRequired"));
      return;
    }
    setAuthValidationError(null);
    const ok = await auth.verifyCode();
    if (ok) await loadCircleDetails(invite);
  };

  /**
   * Exit affordance for every dead-end state in this flow (not_found,
   * expired, already_archived, declined). With no header and
   * gestureEnabled: false on the elder stack (see app/elder/_layout.tsx),
   * a screen with no button on it is a real trap — there is no swipe-back
   * or system back button to fall back on.
   */
  const handleReturnToStart = useCallback(() => {
    router.replace("/");
  }, []);

  /** Lets someone who authenticated with the wrong number back out and retry, instead of being stuck staring at an error with no recovery path. */
  const handleTryAnotherNumber = useCallback(async () => {
    await supabase.auth.signOut().catch(() => {});
    auth.reset();
    auth.setPhone("");
    setView({ kind: "auth" });
  }, [auth]);

  if (view.kind === "loading") {
    return (
      <Screen center>
        <ActivityIndicator size="large" color={colors.primary} />
      </Screen>
    );
  }

  if (view.kind === "not_found") {
    return (
      <Screen center>
        <MessageBlock icon="alert-circle-outline" title={t("consentNotFoundTitle")} body={t("consentNotFoundBody")}>
          <Button label={t("consentReturnButton")} size="large" onPress={handleReturnToStart} />
        </MessageBlock>
      </Screen>
    );
  }

  if (view.kind === "expired") {
    return (
      <Screen center>
        <MessageBlock icon="time-outline" title={t("consentExpiredTitle")} body={t("consentExpiredBody")}>
          <Button label={t("consentReturnButton")} size="large" onPress={handleReturnToStart} />
        </MessageBlock>
      </Screen>
    );
  }

  if (view.kind === "already_archived") {
    return (
      <Screen center>
        <MessageBlock
          icon="close-circle-outline"
          title={t("consentAlreadyArchivedTitle")}
          body={t("consentAlreadyArchivedBody")}
        >
          <Button label={t("consentReturnButton")} size="large" onPress={handleReturnToStart} />
        </MessageBlock>
      </Screen>
    );
  }

  if (view.kind === "wrong_account") {
    return (
      <Screen center>
        <MessageBlock icon="alert-circle-outline" title={t("consentWrongAccountTitle")} body={t("consentWrongAccountBody")}>
          <View style={styles.stack}>
            <Button label={t("consentTryAnotherNumberButton")} size="large" onPress={handleTryAnotherNumber} />
            <Button label={t("consentReturnButton")} variant="secondary" onPress={handleReturnToStart} />
          </View>
        </MessageBlock>
      </Screen>
    );
  }

  if (view.kind === "declined") {
    return (
      <Screen center>
        <MessageBlock icon="close-circle-outline" title={t("consentDeclinedTitle")} body={t("consentDeclinedBody")}>
          <Button label={t("consentReturnButton")} size="large" onPress={handleReturnToStart} />
        </MessageBlock>
      </Screen>
    );
  }

  if (view.kind === "accepted") {
    return (
      <Screen center>
        <MessageBlock icon="checkmark-circle-outline" title={t("consentAcceptedTitle")} body={t("consentAcceptedBody")}>
          <Button
            label={t("consentAcceptedContinue")}
            size="large"
            onPress={() => router.replace("/elder/home")}
          />
        </MessageBlock>
      </Screen>
    );
  }

  if (view.kind === "auth") {
    const error = authValidationError ?? auth.error;
    return (
      <Screen>
        <View style={styles.languageRow}>
          <LanguagePicker compact />
        </View>
        <Text style={styles.title}>{t("consentAuthTitle")}</Text>
        <Text style={styles.body}>{t("consentAuthSubtitle")}</Text>

        {auth.step === "phone" ? (
          <TextField
            label={t("setupAccountPhoneLabel")}
            value={auth.phone}
            onChangeText={auth.setPhone}
            keyboardType="phone-pad"
            autoComplete="tel"
          />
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
            <Button label={t("setupAccountSendLinkButton")} size="large" loading={auth.busy} onPress={handleSendAuthCode} />
          ) : (
            <>
              <Button
                label={t("setupAccountVerifyButton")}
                size="large"
                loading={auth.busy}
                onPress={handleVerifyAuthCode}
              />
              <Button label={t("setupAccountResend")} variant="text" disabled={auth.busy} onPress={() => auth.sendCode()} />
            </>
          )}
        </View>
      </Screen>
    );
  }

  if (!invite || !details) return null;

  const deadlineLabel = formatTimeLabel(computeDeadlineDate(details.rule));

  if (view.kind === "decline_confirm") {
    return (
      <Screen center>
        <MessageBlock
          icon="help-circle-outline"
          title={t("consentDeclineConfirmTitle")}
          body={t("consentDeclineConfirmBody", { contactName: details.contactName })}
        >
          {!!actionError && <Text style={styles.error}>{actionError}</Text>}
          <View style={styles.stack}>
            <Button
              label={t("consentDeclineConfirmYes")}
              variant="danger"
              loading={busy}
              onPress={() => performAction("decline")}
            />
            <Button label={t("consentDeclineConfirmGoBack")} variant="secondary" onPress={() => setView({ kind: "summary" })} />
          </View>
        </MessageBlock>
      </Screen>
    );
  }

  if (view.kind === "change_time") {
    return (
      <Screen>
        <View style={styles.languageRow}>
          <LanguagePicker compact />
        </View>
        <Text style={styles.title}>{t("consentChangeTimeTitle")}</Text>
        <Text style={styles.subtitle}>{t("consentChangeTimeSubtitle")}</Text>

        <TimeWindowPicker
          windowStart={editedStart}
          windowDeadline={editedDeadline}
          onChangeStart={setEditedStart}
          onChangeDeadline={setEditedDeadline}
        />

        {!!actionError && <Text style={styles.error}>{actionError}</Text>}

        <View style={styles.stack}>
          <Button
            label={t("consentChangeTimeSaveButton")}
            size="large"
            loading={busy}
            onPress={() => performAction("accept_change")}
          />
          <Button label={t("backButton")} variant="secondary" onPress={() => setView({ kind: "summary" })} />
        </View>
      </Screen>
    );
  }

  // view.kind === "summary"
  return (
    <Screen>
      <View style={styles.languageRow}>
        <LanguagePicker compact />
      </View>

      <Text style={styles.title}>{t("consentTitle", { contactName: details.contactName })}</Text>
      <Text style={styles.body}>{t("consentBody", { contactName: details.contactName, deadline: deadlineLabel })}</Text>

      <View style={styles.infoCard}>
        <Text style={styles.infoTitle}>{t("consentWhatTheySee", { contactName: details.contactName })}</Text>
        <Text style={styles.infoBody}>{t("consentWhatTheySeeBody")}</Text>
      </View>

      {!!actionError && <Text style={styles.error}>{actionError}</Text>}

      <View style={styles.stack}>
        <Button label={t("consentAcceptButton")} size="large" loading={busy} onPress={() => performAction("accept")} />
        <Button
          label={t("consentAcceptChangeButton")}
          variant="secondary"
          onPress={() => setView({ kind: "change_time" })}
        />
        <Button label={t("consentDeclineButton")} variant="text" onPress={() => setView({ kind: "decline_confirm" })} />
      </View>
    </Screen>
  );
}

function MessageBlock({
  icon,
  title,
  body,
  children,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  body: string;
  children?: React.ReactNode;
}) {
  return (
    <View style={styles.messageBlock}>
      <Ionicons name={icon} size={48} color={colors.primary} />
      <Text style={styles.title}>{title}</Text>
      {!!body && <Text style={styles.body}>{body}</Text>}
      {children}
    </View>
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
    textAlign: "center",
  },
  subtitle: {
    fontSize: typography.body,
    color: colors.textSecondary,
    textAlign: "center",
  },
  body: {
    fontSize: typography.bodyLarge,
    color: colors.textPrimary,
    lineHeight: typography.bodyLarge * 1.4,
    textAlign: "center",
  },
  infoCard: {
    backgroundColor: colors.surfaceMuted,
    borderRadius: radii.md,
    padding: spacing.md,
    gap: spacing.xs,
  },
  infoTitle: {
    fontSize: typography.label,
    fontWeight: "700",
    color: colors.textPrimary,
  },
  infoBody: {
    fontSize: typography.body,
    color: colors.textSecondary,
    lineHeight: typography.body * 1.4,
  },
  stack: {
    gap: spacing.md,
    marginTop: spacing.md,
  },
  messageBlock: {
    alignItems: "center",
    gap: spacing.md,
  },
  error: {
    color: colors.danger,
    fontSize: typography.body,
    textAlign: "center",
  },
});
