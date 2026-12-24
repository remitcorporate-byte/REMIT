import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useMemo } from 'react';
import { Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';

import { api, formatDate, formatNaira } from '@/src/api/client';
import { useAuth } from '@/src/auth/auth-provider';
import { PlanNotice } from '@/src/components/plan-notice';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorMessage,
  QuickActionCircle,
  Screen,
  SkeletonCard,
} from '@/src/components/ui';
import type { ThemeColors } from '@/src/constants/theme';
import { labelFor } from '@/src/lib/labels';
import { useColors } from '@/src/theme/theme-provider';
import type { Payroll } from '@/src/types/api';

function compareToLastCompleted(runAmount: number, lastCompleted: Payroll | null): string {
  if (!lastCompleted) return 'First payroll run to compare';
  const diff = runAmount - lastCompleted.totalDebit;
  if (diff === 0) return 'Same total as last completed run';
  const sign = diff > 0 ? '+' : '-';
  const pct =
    lastCompleted.totalDebit > 0
      ? ` (${sign}${Math.abs((diff / lastCompleted.totalDebit) * 100).toFixed(1).replace(/\.0$/, '')}%)`
      : '';
  return `${sign}${formatNaira(Math.abs(diff))}${pct} vs last completed run`;
}

export function AdminHome() {
  const { can } = useAuth();
  const router = useRouter();
  const colors = useColors();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const dashboard = useQuery({
    queryKey: ['dashboard'],
    queryFn: api.dashboard,
    enabled: can('dashboard.read'),
  });
  const payrolls = useQuery({
    queryKey: ['payrolls'],
    queryFn: api.payrolls,
    enabled: can('payroll.read'),
  });

  const allPayrolls = useMemo(() => payrolls.data || [], [payrolls.data]);
  const available = dashboard.data?.availableBalance ?? 0;

  const pendingRuns = useMemo(() => {
    const fromDashboard = dashboard.data?.pendingApprovalPayrolls || [];
    if (fromDashboard.length) return fromDashboard;
    return allPayrolls
      .filter((run) => run.status === 'PENDING_APPROVAL')
      .sort((a, b) => new Date(a.scheduledDate).getTime() - new Date(b.scheduledDate).getTime());
  }, [dashboard.data?.pendingApprovalPayrolls, allPayrolls]);

  const primaryRun = pendingRuns[0] || null;
  const queuedRuns = pendingRuns.slice(1);

  const lastCompleted = useMemo(() => {
    return (
      allPayrolls
        .filter((run) => run.status === 'COMPLETED')
        .sort(
          (a, b) =>
            new Date(b.processedDate || b.scheduledDate).getTime() -
            new Date(a.processedDate || a.scheduledDate).getTime(),
        )[0] || null
    );
  }, [allPayrolls]);

  const nextPayday = useMemo(() => {
    const upcoming = (dashboard.data?.upcomingPayrolls || [])
      .slice()
      .sort((a, b) => new Date(a.scheduledDate).getTime() - new Date(b.scheduledDate).getTime());
    return upcoming[0] || null;
  }, [dashboard.data?.upcomingPayrolls]);

  const recentlyDecided = useMemo(() => {
    return allPayrolls
      .filter((run) => ['SCHEDULED', 'PROCESSING', 'COMPLETED', 'FAILED', 'CANCELLED'].includes(run.status))
      .sort((a, b) => {
        const aTime = new Date(a.approvedAt || a.cancelledAt || a.processedDate || a.scheduledDate).getTime();
        const bTime = new Date(b.approvedAt || b.cancelledAt || b.processedDate || b.scheduledDate).getTime();
        return bTime - aTime;
      })
      .slice(0, 5);
  }, [allPayrolls]);

  const failedRuns = useMemo(() => allPayrolls.filter((run) => run.status === 'FAILED').slice(0, 4), [allPayrolls]);

  const refreshing = dashboard.isRefetching || payrolls.isRefetching;
  const onRefresh = async () => {
    await Promise.all([dashboard.refetch(), payrolls.refetch()]);
  };

  const primaryCovered = primaryRun ? available >= primaryRun.totalDebit : true;
  const primaryShortfall = primaryRun ? Math.max(0, primaryRun.totalDebit - available) : 0;
  const primaryPreparer = primaryRun?.createdBy
    ? `${primaryRun.createdBy.firstName} ${primaryRun.createdBy.lastName}`
    : 'HR team';

  return (
    <Screen
      refreshControl={
        <RefreshControl colors={[colors.primary]} onRefresh={() => void onRefresh()} refreshing={refreshing} tintColor={colors.primary} />
      }>
      <PlanNotice />
      <ErrorMessage message={dashboard.error instanceof Error ? dashboard.error.message : null} />
      {dashboard.isLoading && payrolls.isLoading ? (
        <>
          <SkeletonCard lines={3} />
          <SkeletonCard lines={2} />
        </>
      ) : null}

      {/* 1. Primary decision panel OR calm empty state */}
      {primaryRun ? (
        <Card style={styles.decisionCard}>
          <View style={styles.decisionHeader}>
            <Text style={styles.decisionEyebrow}>Waiting for your decision</Text>
            <Badge label={`${pendingRuns.length} pending`} tone="warning" />
          </View>
          <Text style={styles.decisionAmount}>{formatNaira(primaryRun.totalDebit)}</Text>
          <Text style={styles.decisionSub}>
            {primaryRun.employeeCount} {primaryRun.employeeCount === 1 ? 'person' : 'people'} · Payday{' '}
            {formatDate(primaryRun.scheduledDate)}
          </Text>
          <Text style={styles.rowMeta}>Prepared by {primaryPreparer}</Text>
          <View style={styles.decisionMetaGrid}>
            <View style={styles.metaChip}>
              <Text style={styles.metaChipLabel}>Wallet coverage</Text>
              <Badge
                label={primaryCovered ? 'Wallet covers run' : `Shortfall ${formatNaira(primaryShortfall)}`}
                tone={primaryCovered ? 'success' : 'danger'}
              />
            </View>
            <View style={styles.metaChip}>
              <Text style={styles.metaChipLabel}>Variance</Text>
              <Text style={styles.metaChipValue}>{compareToLastCompleted(primaryRun.totalDebit, lastCompleted)}</Text>
            </View>
          </View>
          <Button onPress={() => router.push(`/payroll/${primaryRun.id}`)} title="Review run" />
        </Card>
      ) : (
        <Card style={styles.calmCard}>
          <View style={[styles.calmIcon, { backgroundColor: colors.successSoft }]}>
            <MaterialIcons color={colors.success} name="check-circle-outline" size={26} />
          </View>
          <Text style={styles.calmTitle}>Nothing needs you today</Text>
          <Text style={styles.rowMeta}>No payroll runs are waiting for approval right now.</Text>
          <View style={styles.nextPill}>
            <MaterialIcons color={colors.primary} name="event" size={16} />
            <Text style={styles.nextPillText}>
              {nextPayday
                ? `Next payday: ${formatDate(nextPayday.scheduledDate)} (${formatNaira(nextPayday.totalDebit)})`
                : 'Next payday: None scheduled yet'}
            </Text>
          </View>
        </Card>
      )}

      {/* 2. Queued waiting runs */}
      {queuedRuns.length > 0 ? (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>More runs waiting ({queuedRuns.length})</Text>
          {queuedRuns.map((run) => {
            const covered = available >= run.totalDebit;
            return (
              <Pressable key={run.id} onPress={() => router.push(`/payroll/${run.id}`)} style={({ pressed }) => pressed && styles.pressed}>
                <Card style={styles.row}>
                  <View style={styles.rowCopy}>
                    <Text style={styles.rowTitle}>{formatNaira(run.totalDebit)}</Text>
                    <Text style={styles.rowMeta}>
                      {run.employeeCount} people · {formatDate(run.scheduledDate)}
                    </Text>
                    <Text style={styles.rowMeta}>
                      {covered ? 'Wallet covers run' : `Shortfall ${formatNaira(run.totalDebit - available)}`}
                    </Text>
                  </View>
                  <Badge label="Review" tone="warning" />
                </Card>
              </Pressable>
            );
          })}
        </View>
      ) : null}

      {/* 3. Admin quick actions (no Prepare, no Fund, no Add Staff, no Team) */}
      <View style={styles.quickRow}>
        <QuickActionCircle icon="fact-check" label="Approvals" onPress={() => router.push('/approvals' as never)} />
        <QuickActionCircle icon="payments" label="Payroll" onPress={() => router.push('/(app)/payroll')} />
        <QuickActionCircle icon="groups" label="People" onPress={() => router.push('/(app)/employees')} />
        {can('audit.read') ? <QuickActionCircle icon="history" label="Activity" onPress={() => router.push('/audit' as never)} /> : null}
      </View>

      {/* 4. Failed transfers */}
      {failedRuns.length > 0 ? (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Failed transfers</Text>
          {failedRuns.map((run) => (
            <Pressable key={run.id} onPress={() => router.push(`/payroll/${run.id}`)} style={({ pressed }) => pressed && styles.pressed}>
              <Card style={[styles.row, { borderColor: colors.danger }]}>
                <View style={[styles.rowIcon, { backgroundColor: colors.dangerSoft }]}>
                  <MaterialIcons color={colors.danger} name="error-outline" size={20} />
                </View>
                <View style={styles.rowCopy}>
                  <Text style={styles.rowTitle}>{formatNaira(run.totalDebit)}</Text>
                  <Text style={styles.rowMeta}>
                    {formatDate(run.scheduledDate)} · {run.failureReason || 'Transfer failure'}
                  </Text>
                </View>
                <Badge label="Failed" tone="danger" />
              </Card>
            </Pressable>
          ))}
        </View>
      ) : null}

      {/* 5. Recently decided runs */}
      <View style={styles.section}>
        <View style={styles.sectionHeading}>
          <Text style={styles.sectionTitle}>Recently decided runs</Text>
          <Pressable accessibilityRole="button" onPress={() => router.push('/(app)/payroll')} style={styles.seeAllAction}>
            <Text style={styles.seeAll}>All runs</Text>
          </Pressable>
        </View>
        {recentlyDecided.length ? (
          recentlyDecided.map((run) => (
            <Pressable key={run.id} onPress={() => router.push(`/payroll/${run.id}`)} style={({ pressed }) => pressed && styles.pressed}>
              <Card style={styles.row}>
                <View style={styles.rowCopy}>
                  <Text style={styles.rowTitle}>{formatNaira(run.totalDebit)}</Text>
                  <Text style={styles.rowMeta}>
                    {run.employeeCount} people · {formatDate(run.scheduledDate)}
                  </Text>
                </View>
                <Badge
                  label={labelFor(run.status)}
                  tone={run.status === 'COMPLETED' ? 'success' : run.status === 'FAILED' || run.status === 'CANCELLED' ? 'danger' : 'warning'}
                />
              </Card>
            </Pressable>
          ))
        ) : (
          <EmptyState title="No decided runs yet" description="Approved and cancelled runs will appear here." />
        )}
      </View>
    </Screen>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    decisionCard: { borderColor: colors.primary, borderWidth: 1.5, gap: 10, padding: 18 },
    decisionHeader: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
    decisionEyebrow: { color: colors.primary, fontSize: 12, fontWeight: '800', letterSpacing: 0.6, textTransform: 'uppercase' },
    decisionAmount: { color: colors.ink, fontSize: 34, fontWeight: '900', letterSpacing: -1 },
    decisionSub: { color: colors.ink, fontSize: 14, fontWeight: '700' },
    decisionMetaGrid: { gap: 10, marginVertical: 4 },
    metaChip: {
      backgroundColor: colors.surfaceWarm,
      borderColor: colors.line,
      borderRadius: 12,
      borderWidth: 1,
      gap: 6,
      padding: 12,
    },
    metaChipLabel: { color: colors.muted, fontSize: 11, fontWeight: '800', letterSpacing: 0.4, textTransform: 'uppercase' },
    metaChipValue: { color: colors.ink, fontSize: 13, fontWeight: '700' },
    calmCard: { alignItems: 'flex-start', gap: 8, padding: 20 },
    calmIcon: { alignItems: 'center', borderRadius: 24, height: 48, justifyContent: 'center', width: 48 },
    calmTitle: { color: colors.ink, fontSize: 20, fontWeight: '900', letterSpacing: -0.4 },
    nextPill: {
      alignItems: 'center',
      backgroundColor: colors.surfaceWarm,
      borderColor: colors.line,
      borderRadius: 10,
      borderWidth: 1,
      flexDirection: 'row',
      gap: 6,
      marginTop: 4,
      paddingHorizontal: 12,
      paddingVertical: 8,
    },
    nextPillText: { color: colors.ink, flexShrink: 1, fontSize: 12, fontWeight: '700' },
    quickRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4 },
    section: { gap: 10 },
    sectionHeading: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
    sectionTitle: { color: colors.ink, fontSize: 17, fontWeight: '800', letterSpacing: -0.3 },
    seeAll: { color: colors.primary, fontSize: 13, fontWeight: '800' },
    seeAllAction: { justifyContent: 'center', minHeight: 36 },
    row: { alignItems: 'center', flexDirection: 'row', gap: 12, padding: 14 },
    rowIcon: { alignItems: 'center', borderRadius: 18, height: 36, justifyContent: 'center', width: 36 },
    rowCopy: { flex: 1, gap: 3 },
    rowTitle: { color: colors.ink, fontSize: 15, fontWeight: '800' },
    rowMeta: { color: colors.muted, fontSize: 12 },
    pressed: { opacity: 0.72 },
  });
}
