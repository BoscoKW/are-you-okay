import React, { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Alert, Linking, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";

import { Screen } from "@/components/Screen";
import { Button } from "@/components/Button";
import { StatusBadge } from "@/components/StatusBadge";
import { HistoryStrip } from "@/components/HistoryStrip";
import { useTranslation } from "@/context/LocaleContext";
import { supabase } from "@/lib/supabase";
import { buildHistoryDays, computeDisplayStatus, formatTimeLabel, todayIsoDate } from "@/lib/checkins";
import { colors, radii, spacing, typography } from "@/constants/theme";
import type { CheckinCycle, CheckinRule, Circle, DisplayStatus } from "@/types/database";

type LoadState =
  | { kind: "loading" }
  | { kind: "no_circle" }
  | { kind: "waiting"; elderName: string }
  | { kind: "archived"; elderName: string }
  | {
      kind: "active";
      circle: Circle;
      elderName: string;
      elderPhone: string | null;
      rule: CheckinRule;
      cycles: CheckinCycle[];
      todayCycle: CheckinCycle | undefined;
    };

/**
 * The family contact's whole app after setup. Single circle, single elder,
 * per v1 scope. checkin_rules.enabled is the real "is this circle live yet"
 * flag — create_circle_with_elder() (0004_circle_create.sql) creates the
 * circle_members/checkin_rules rows immediately at "Send invite" time, but
 * enabled only flips true inside accept_invite() once the elder actually
 * consents.
 */
export default function FamilyDashboardScreen() {
  const { t } = useTranslation();
  const [state, setState] = useState<LoadState>({ kind: "loading" });
  const [refreshing, setRefreshing] = useState(false);
  const [resolving, setResolving] = useState(false);

  const load = useCallback(async () => {
    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData.session?.user.id;
    if (!userId) {
      setState({ kind: "no_circle" });
      return;
    }

    const { data: membership } = await supabase
      .from("circle_members")
      .select("circle_id")
      .eq("user_id", userId)
      .in("role", ["contact", "admin"])
      .order("id", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (!membership) {
      setState({ kind: "no_circle" });
      return;
    }

    const { data: circle } = await supabase
      .from("circles")
      .select("*")
      .eq("id", membership.circle_id)
      .maybeSingle();

    if (!circle) {
      setState({ kind: "no_circle" });
      return;
    }

    if (circle.archived_at) {
      setState({ kind: "archived", elderName: circle.name });
      return;
    }

    const { data: rule } = await supabase
      .from("checkin_rules")
      .select("*")
      .eq("circle_id", circle.id)
      .maybeSingle();

    if (!rule || !rule.enabled) {
      setState({ kind: "waiting", elderName: circle.name });
      return;
    }

    const { data: elderMember } = await supabase
      .from("circle_members")
      .select("*, users(*)")
      .eq("circle_id", circle.id)
      .eq("role", "elder")
      .maybeSingle();

    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 6);
    const { data: cycles } = await supabase
      .from("checkin_cycles")
      .select("*")
      .eq("circle_id", circle.id)
      .gte("cycle_date", sevenDaysAgo.toISOString().slice(0, 10))
      .order("cycle_date", { ascending: true });

    const cycleList = (cycles as CheckinCycle[]) ?? [];
    const todayCycle = cycleList.find((c) => c.cycle_date === todayIsoDate());

    setState({
      kind: "active",
      circle: circle as Circle,
      elderName: circle.name,
      elderPhone: (elderMember as { users?: { phone?: string | null } } | null)?.users?.phone ?? null,
      rule: rule as CheckinRule,
      cycles: cycleList,
      todayCycle,
    });
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const handleCall = (phone: string | null) => {
    if (!phone) return;
    Linking.openURL(`tel:${phone}`).catch(() => {});
  };

  const handleResolve = (cycleId: string, elderName: string) => {
    Alert.alert(t("dashboardResolveConfirmTitle"), t("dashboardResolveConfirmBody", { name: elderName }), [
      { text: t("cancelButton"), style: "cancel" },
      {
        text: t("dashboardResolveConfirmYes"),
        onPress: async () => {
          setResolving(true);
          try {
            await supabase.rpc("resolve_alert", { p_cycle_id: cycleId, p_method: "confirmed_phone" });
            await load();
          } finally {
            setResolving(false);
          }
        },
      },
    ]);
  };

  if (state.kind === "loading") {
    return (
      <Screen center>
        <ActivityIndicator size="large" color={colors.primary} />
      </Screen>
    );
  }

  if (state.kind === "no_circle") {
    return (
      <Screen center>
        <Text style={styles.title}>{t("dashboardNoCircleTitle")}</Text>
        <Text style={styles.subtitle}>{t("dashboardNoCircleBody")}</Text>
        <Button label={t("dashboardStartSetupButton")} onPress={() => router.push("/family/setup/account")} />
      </Screen>
    );
  }

  if (state.kind === "waiting") {
    return (
      <Screen center refreshing={refreshing} onRefresh={handleRefresh}>
        <Text style={styles.title}>{t("dashboardWaitingTitle", { elderName: state.elderName })}</Text>
        <Text style={styles.subtitle}>{t("dashboardWaitingBody")}</Text>
      </Screen>
    );
  }

  if (state.kind === "archived") {
    return (
      <Screen center>
        <Text style={styles.title}>{t("dashboardDeclinedTitle", { elderName: state.elderName })}</Text>
        <Text style={styles.subtitle}>{t("dashboardDeclinedBody")}</Text>
      </Screen>
    );
  }

  const { elderName, elderPhone, rule, cycles, todayCycle } = state;
  const displayStatus: DisplayStatus = computeDisplayStatus(todayCycle, rule);
  const historyDays = buildHistoryDays(cycles);
  const canResolve = (displayStatus === "overdue" || displayStatus === "unresolved") && !!todayCycle;

  const lastResolved = [...cycles].reverse().find((c) => c.resolved_at);

  return (
    <Screen refreshing={refreshing} onRefresh={handleRefresh}>
      <Text style={styles.title}>{t("dashboardTitle", { elderName })}</Text>

      <View style={styles.statusCard}>
        <StatusBadge status={displayStatus} />
        <Text style={styles.lastCheckIn}>
          {lastResolved?.resolved_at
            ? t("dashboardLastCheckIn", { time: formatTimeLabel(new Date(lastResolved.resolved_at)) })
            : t("dashboardLastCheckInNever")}
        </Text>

        {displayStatus === "checked_in" &&
          todayCycle?.resolution_method &&
          todayCycle.resolution_method !== "checkin" &&
          todayCycle.resolved_at && (
            <Text style={styles.resolvedNote}>
              {t("dashboardResolvedText", { time: formatTimeLabel(new Date(todayCycle.resolved_at)) })}
            </Text>
          )}
      </View>

      <View>
        <Text style={styles.sectionTitle}>{t("dashboardHistoryTitle")}</Text>
        <HistoryStrip days={historyDays} />
      </View>

      <View style={styles.actions}>
        <Button label={t("dashboardCallButton", { name: elderName })} onPress={() => handleCall(elderPhone)} disabled={!elderPhone} />
        {canResolve && todayCycle && (
          <Button
            label={t("dashboardResolveButton")}
            variant="secondary"
            loading={resolving}
            onPress={() => handleResolve(todayCycle.id, elderName)}
          />
        )}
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
    textAlign: "center",
  },
  statusCard: {
    backgroundColor: colors.surfaceMuted,
    borderRadius: radii.md,
    padding: spacing.md,
    gap: spacing.sm,
  },
  lastCheckIn: {
    fontSize: typography.body,
    color: colors.textSecondary,
  },
  resolvedNote: {
    fontSize: typography.small,
    color: colors.textSecondary,
    fontStyle: "italic",
  },
  sectionTitle: {
    fontSize: typography.label,
    fontWeight: "700",
    color: colors.textPrimary,
    marginBottom: spacing.sm,
  },
  actions: {
    gap: spacing.sm,
  },
});
