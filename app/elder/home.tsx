import React, { useCallback, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Alert, Pressable, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";

import { Screen } from "@/components/Screen";
import { CheckInButton } from "@/components/CheckInButton";
import { useTranslation } from "@/context/LocaleContext";
import { supabase } from "@/lib/supabase";
import { computeDeadlineDate, formatTimeLabel, todayIsoDate } from "@/lib/checkins";
import { colors, spacing, typography } from "@/constants/theme";
import type { CheckinCycle, CheckinRule } from "@/types/database";

const UNDO_WINDOW_MS = 5 * 60 * 1000;
const INTL_LOCALE: Record<string, string> = { en: "en-US", yue: "zh-HK" };

interface ElderData {
  elderName: string;
  rule: CheckinRule;
}

type LoadState =
  | { kind: "loading" }
  | { kind: "not_set_up" }
  | { kind: "ready"; data: ElderData; cycle: CheckinCycle | undefined };

/**
 * The elder's entire app, day to day. Deliberately just this one screen: a
 * greeting, one button, and — only right after tapping it — a low-key undo
 * link. No tabs, no settings, no navigation chrome.
 *
 * Reads circle_members/checkin_rules/checkin_cycles directly (all
 * SELECT-only for clients per 0002_rls.sql) and writes exclusively through
 * the submit_checkin() RPC — there is no client-side INSERT/UPDATE path to
 * checkin_cycles, by design (the guarded compare-and-swap lives entirely in
 * that function).
 */
export default function ElderHomeScreen() {
  const { t, locale } = useTranslation();
  const [state, setState] = useState<LoadState>({ kind: "loading" });
  const [checkingIn, setCheckingIn] = useState(false);
  const [undoAvailable, setUndoAvailable] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData.session?.user.id;
    if (!userId) {
      setState({ kind: "not_set_up" });
      return;
    }

    const { data: membership } = await supabase
      .from("circle_members")
      .select("circle_id")
      .eq("user_id", userId)
      .eq("role", "elder")
      .eq("active", true)
      .limit(1)
      .maybeSingle();

    if (!membership) {
      setState({ kind: "not_set_up" });
      return;
    }

    const [{ data: userRow }, { data: rule }] = await Promise.all([
      supabase.from("users").select("display_name").eq("id", userId).maybeSingle(),
      supabase.from("checkin_rules").select("*").eq("circle_id", membership.circle_id).maybeSingle(),
    ]);

    if (!rule) {
      // Circle exists but has no enabled rule yet — shouldn't happen post-accept, but fail soft.
      setState({ kind: "not_set_up" });
      return;
    }

    const { data: cycle } = await supabase
      .from("checkin_cycles")
      .select("*")
      .eq("circle_id", membership.circle_id)
      .eq("cycle_date", todayIsoDate())
      .maybeSingle();

    setState({
      kind: "ready",
      data: { elderName: userRow?.display_name ?? "", rule: rule as CheckinRule },
      cycle: (cycle as CheckinCycle) ?? undefined,
    });
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (state.kind !== "not_set_up") return;
    router.replace("/elder");
  }, [state.kind]);

  const isCheckedIn =
    state.kind === "ready" && state.cycle?.status === "resolved" && state.cycle.resolution_method === "checkin";

  useEffect(() => {
    if (!isCheckedIn || state.kind !== "ready" || !state.cycle?.resolved_at) {
      setUndoAvailable(false);
      return;
    }
    const elapsed = Date.now() - new Date(state.cycle.resolved_at).getTime();
    const remaining = UNDO_WINDOW_MS - elapsed;
    if (remaining <= 0) {
      setUndoAvailable(false);
      return;
    }
    setUndoAvailable(true);
    const timeout = setTimeout(() => setUndoAvailable(false), remaining);
    return () => clearTimeout(timeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isCheckedIn, state.kind === "ready" ? state.cycle?.resolved_at : undefined]);

  const handleCheckIn = useCallback(async () => {
    setError(null);
    setCheckingIn(true);
    try {
      const { data, error: rpcError } = await supabase.rpc("submit_checkin", {
        p_client_submitted_at: new Date().toISOString(),
      });
      if (rpcError) throw rpcError;
      if (state.kind === "ready") {
        setState({ ...state, cycle: data as CheckinCycle });
      } else {
        await load();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : t("errorGeneric"));
    } finally {
      setCheckingIn(false);
    }
  }, [state, load, t]);

  /**
   * GAP flagged for the backend engineer (see final build report): there is
   * no undo_checkin() RPC yet, and checkin_cycles has no client UPDATE
   * policy — a check-in can currently only move forward. This calls the RPC
   * under the name/shape it should sensibly have (elder-only, cycle_id,
   * only within a few minutes of resolved_at, only for resolution_method =
   * 'checkin') so the client is ready the moment it exists; today it will
   * surface a clear "not found" error instead of silently pretending to
   * undo something the family contact would still see as checked in.
   */
  const performUndo = useCallback(async () => {
    if (state.kind !== "ready" || !state.cycle) return;
    setError(null);
    try {
      const { error: rpcError } = await supabase.rpc("undo_checkin", { p_cycle_id: state.cycle.id });
      if (rpcError) throw rpcError;
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("errorGeneric"));
    }
  }, [state, load, t]);

  const handleUndoPress = useCallback(() => {
    Alert.alert(t("homeUndoConfirmTitle"), undefined, [
      { text: t("homeUndoConfirmNo"), style: "cancel" },
      { text: t("homeUndoConfirmYes"), style: "destructive", onPress: performUndo },
    ]);
  }, [t, performUndo]);

  const greeting = useMemo(() => {
    if (state.kind !== "ready") return "";
    const hour = new Date().getHours();
    const key = hour < 12 ? "homeGreeting" : hour < 18 ? "homeGreetingAfternoon" : "homeGreetingEvening";
    return t(key, { name: state.data.elderName });
  }, [state, t]);

  const dateLabel = useMemo(() => {
    const intlLocale = INTL_LOCALE[locale] ?? "en-US";
    return new Intl.DateTimeFormat(intlLocale, { weekday: "long", month: "long", day: "numeric" }).format(
      new Date()
    );
  }, [locale]);

  if (state.kind === "loading" || state.kind === "not_set_up") {
    return (
      <Screen center scroll={false}>
        <ActivityIndicator size="large" color={colors.primary} />
      </Screen>
    );
  }

  const deadlineLabel = formatTimeLabel(computeDeadlineDate(state.data.rule));

  return (
    <Screen center>
      <View style={styles.header}>
        <Text style={styles.greeting} maxFontSizeMultiplier={1.8}>
          {greeting}
        </Text>
        <Text style={styles.date} maxFontSizeMultiplier={1.8}>
          {dateLabel}
        </Text>
      </View>

      <View style={styles.buttonArea}>
        {isCheckedIn ? (
          <View style={styles.confirmedBlock}>
            <Ionicons name="checkmark-circle" size={64} color={colors.statusCheckedIn} />
            <Text style={styles.confirmedText} maxFontSizeMultiplier={1.8}>
              {t("homeCheckedInText")}
            </Text>
            {undoAvailable && (
              <Pressable
                onPress={handleUndoPress}
                accessibilityRole="button"
                accessibilityLabel={t("homeUndoLink")}
                hitSlop={spacing.sm}
                style={styles.undoLink}
              >
                <Text style={styles.undoLinkText} maxFontSizeMultiplier={1.8}>
                  {t("homeUndoLink")}
                </Text>
              </Pressable>
            )}
          </View>
        ) : (
          <>
            <CheckInButton label={t("homeCheckInButton")} onPress={handleCheckIn} disabled={checkingIn} />
            <Text style={styles.deadlineText} maxFontSizeMultiplier={1.8}>
              {t("homeCheckInBeforeText", { deadline: deadlineLabel })}
            </Text>
          </>
        )}
      </View>

      {!!error && (
        <Text style={styles.error} maxFontSizeMultiplier={1.8}>
          {error}
        </Text>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: {
    alignItems: "center",
    gap: spacing.xs,
    marginBottom: spacing.xl,
  },
  greeting: {
    fontSize: typography.title,
    fontWeight: "800",
    color: colors.textPrimary,
    textAlign: "center",
  },
  date: {
    fontSize: typography.bodyLarge,
    color: colors.textSecondary,
    textAlign: "center",
  },
  buttonArea: {
    width: "100%",
    alignItems: "center",
    gap: spacing.md,
  },
  deadlineText: {
    fontSize: typography.body,
    color: colors.textSecondary,
    textAlign: "center",
  },
  confirmedBlock: {
    alignItems: "center",
    gap: spacing.md,
    paddingVertical: spacing.xl,
  },
  confirmedText: {
    fontSize: typography.title,
    fontWeight: "700",
    color: colors.statusCheckedIn,
    textAlign: "center",
  },
  undoLink: {
    minHeight: 44,
    minWidth: 44,
    alignItems: "center",
    justifyContent: "center",
    marginTop: spacing.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  undoLinkText: {
    fontSize: typography.body,
    color: colors.textSecondary,
    textDecorationLine: "underline",
    textAlign: "center",
  },
  error: {
    fontSize: typography.body,
    color: colors.danger,
    textAlign: "center",
    marginTop: spacing.md,
  },
});
