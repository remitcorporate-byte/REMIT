import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useMemo } from 'react';
import { Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';

import { api, formatDate, formatNaira } from '@/src/api/client';
import { useAuth } from '@/src/auth/auth-provider';
import { Badge, Card, EmptyState, ErrorMessage, PageHeading, Screen, SkeletonCard } from '@/src/components/ui';
import type { ThemeColors } from '@/src/constants/theme';
import { getApprovalBlocker, labelFor } from '@/src/lib/labels';
import { useColors } from '@/src/theme/theme-provider';

export default function ApprovalsScreen() {
  const { user, can } = useAuth();
  const router = useRouter();
  const colors = useColors();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const dashboard = useQuery({
    queryKey: ['dashboard'],
    queryFn: api.dashboard,
    enabled: can('payroll.approve'),
  });
  const payrolls = useQuery({
    queryKey: ['payrolls'],
    queryFn: api.payrolls,
    enabled: can('payroll.approve'),
  });
  const team = useQuery({
    queryKey: ['team'],
    queryFn: api.team,
    enabled: can('team.read'),
  });

  if (!can('payroll.approve')) {
    return (
      <Screen>
        <EmptyState title="Approvals unavailable" description="Only Owners and Admins can review and approve payroll runs." />
      </Screen>
    );
  }

  const pendingRuns =
    dashboard.data?.pendingApprovalPayrolls?.length
      ? dashboard.data.pendingApprovalPayrolls
      : (payrolls.data || []).filter((run) => run.status === 'PENDING_APPROVAL');
  const historyRuns = (payrolls.data || []).filter((run) => run.status !== 'PENDING_APPROVAL' && run.status !== 'DRAFT');
  const available = dashboard.data?.availableBalance ?? 0;

  return (
    <Screen
      refreshControl={
        <RefreshControl
          colors={[colors.primary]}
          onRefresh={() => void Promise.all([dashboard.refetch(), payrolls.refetch()])}
          refreshing={dashboard.isRefetching || payrolls.isRefetching}
          tintColor={colors.primary}
        />
      }>
      <PageHeading description="Review submitted payroll runs before releasing wallet funds." title="Approvals" hideTitle />
      <ErrorMessage message={dashboard.error instanceof Error ? dashboard.error.message : null} />
      {dashboard.isLoading && payrolls.isLoading ? (
        <>
          <SkeletonCard lines={2} />
          <SkeletonCard lines={2} />
        </>
      ) : null}

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Waiting for decision ({pendingRuns.length})</Text>
        {pendingRuns.length ? (
          pendingRuns.map((run) => {
            const covered = available >= run.totalAmount;
            const blocker = getApprovalBlocker(run, user, team.data);
            return (
              <Pressable key={run.id} onPress={() => router.push(`/payroll/${run.id}`)} style={({ pressed }) => pressed && styles.pressed}>
                <Card style={styles.runCard}>
                  <View style={styles.runTop}>
                    <Text style={styles.amount}>{formatNaira(run.totalAmount)}</Text>
                    <Badge label={covered ? 'Wallet covers run' : `Shortfall ${formatNaira(run.totalAmount - available)}`} tone={covered ? 'success' : 'danger'} />
                  </View>
                  <Text style={styles.meta}>
                    {run.employeeCount} people · Payday {formatDate(run.scheduledDate)}
                  </Text>
                  {run.createdBy ? (
                    <Text style={styles.meta}>
                      Prepared by {run.createdBy.firstName} {run.createdBy.lastName}
                    </Text>
                  ) : null}
                  {blocker ? <Badge label={blocker} tone="neutral" /> : <Badge label="Tap to review" tone="warning" />}
                </Card>
              </Pressable>
            );
          })
        ) : (
          <EmptyState title="Nothing waiting for approval" description="Submitted payroll runs will appear here for your decision." />
        )}
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Decision history</Text>
        {historyRuns.length ? (
          historyRuns.slice(0, 8).map((run) => (
            <Pressable key={run.id} onPress={() => router.push(`/payroll/${run.id}`)} style={({ pressed }) => pressed && styles.pressed}>
              <Card style={styles.historyRow}>
                <View style={styles.copy}>
                  <Text style={styles.rowTitle}>{formatNaira(run.totalAmount)}</Text>
                  <Text style={styles.meta}>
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
          <EmptyState title="No past decisions yet" description="Approved and cancelled runs will appear here." />
        )}
      </View>
    </Screen>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    section: { gap: 10 },
    sectionTitle: { color: colors.ink, fontSize: 17, fontWeight: '800', letterSpacing: -0.3 },
    runCard: { gap: 8, padding: 16 },
    runTop: { alignItems: 'center', flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 8 },
    amount: { color: colors.ink, fontSize: 22, fontWeight: '900', letterSpacing: -0.5 },
    historyRow: { alignItems: 'center', flexDirection: 'row', gap: 12, padding: 14 },
    copy: { flex: 1, gap: 2 },
    rowTitle: { color: colors.ink, fontSize: 15, fontWeight: '800' },
    meta: { color: colors.muted, fontSize: 12 },
    pressed: { opacity: 0.72 },
  });
}
