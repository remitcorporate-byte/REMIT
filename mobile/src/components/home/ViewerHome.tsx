import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useMemo } from 'react';
import { Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';

import { api, formatDate, formatNaira } from '@/src/api/client';
import { useAuth } from '@/src/auth/auth-provider';
import {
  Badge,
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

export function ViewerHome() {
  const { can } = useAuth();
  const router = useRouter();
  const colors = useColors();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const dashboard = useQuery({
    queryKey: ['dashboard'],
    queryFn: api.dashboard,
    enabled: can('dashboard.read'),
  });
  const stats = useQuery({
    queryKey: ['stats'],
    queryFn: api.stats,
    enabled: can('dashboard.read'),
  });
  const payrolls = useQuery({
    queryKey: ['payrolls'],
    queryFn: api.payrolls,
    enabled: can('payroll.read'),
  });
  const transactions = useQuery({
    queryKey: ['transactions'],
    queryFn: api.transactions,
    enabled: can('transaction.read'),
  });

  const payrollRows = useMemo(() => payrolls.data || [], [payrolls.data]);
  const transactionRows = useMemo(
    () => transactions.data || dashboard.data?.recentTransactions || [],
    [transactions.data, dashboard.data?.recentTransactions],
  );
  const completedCount = useMemo(
    () => payrollRows.filter((run) => run.status === 'COMPLETED').length,
    [payrollRows],
  );

  const refreshing = dashboard.isRefetching || stats.isRefetching || payrolls.isRefetching || transactions.isRefetching;
  const onRefresh = async () => {
    await Promise.all([dashboard.refetch(), stats.refetch(), payrolls.refetch(), transactions.refetch()]);
  };

  return (
    <Screen
      refreshControl={
        <RefreshControl colors={[colors.primary]} onRefresh={() => void onRefresh()} refreshing={refreshing} tintColor={colors.primary} />
      }>
      <ErrorMessage message={dashboard.error instanceof Error ? dashboard.error.message : null} />
      {dashboard.isLoading && stats.isLoading ? (
        <>
          <SkeletonCard lines={2} />
          <SkeletonCard lines={2} />
        </>
      ) : null}

      {/* 1. Quiet period summary (NO wallet balance hero - Viewer lacks wallet.read) */}
      <Card style={styles.summaryCard}>
        <Text style={styles.eyebrow}>Period summary</Text>
        <Text style={styles.summarySub}>Read-only totals from recorded payroll runs and company transactions</Text>
        <View style={styles.grid}>
          <View style={styles.statBox}>
            <Text style={styles.statLabel}>Total payroll paid</Text>
            <Text style={styles.statValue}>{formatNaira(stats.data?.financials.totalPaidOut ?? 0)}</Text>
          </View>
          <View style={styles.statBox}>
            <Text style={styles.statLabel}>Total deposits</Text>
            <Text style={styles.statValue}>{formatNaira(stats.data?.financials.totalDeposited ?? 0)}</Text>
          </View>
          <View style={styles.statBox}>
            <Text style={styles.statLabel}>Completed runs</Text>
            <Text style={styles.statValue}>
              {completedCount} / {payrollRows.length}
            </Text>
          </View>
          <View style={styles.statBox}>
            <Text style={styles.statLabel}>Active people</Text>
            <Text style={styles.statValue}>{dashboard.data?.employeeCount ?? 0}</Text>
          </View>
        </View>
      </Card>

      {/* Read-only quick navigation */}
      <View style={styles.quickRow}>
        <QuickActionCircle icon="payments" label="History" onPress={() => router.push('/(app)/payroll')} />
        <QuickActionCircle icon="receipt-long" label="Transactions" onPress={() => router.push('/(app)/transactions' as never)} />
        {can('support.read') ? <QuickActionCircle icon="support-agent" label="Support" onPress={() => router.push('/support' as never)} /> : null}
      </View>

      {/* 2. Payroll history */}
      <View style={styles.section}>
        <View style={styles.sectionHeading}>
          <Text style={styles.sectionTitle}>Payroll history</Text>
          <Pressable accessibilityRole="button" onPress={() => router.push('/(app)/payroll')} style={styles.seeAllAction}>
            <Text style={styles.seeAll}>Full history</Text>
          </Pressable>
        </View>
        {payrollRows.length ? (
          payrollRows.slice(0, 6).map((run) => (
            <Pressable key={run.id} onPress={() => router.push(`/payroll/${run.id}`)} style={({ pressed }) => pressed && styles.pressed}>
              <Card style={styles.row}>
                <View style={styles.rowCopy}>
                  <Text style={styles.rowTitle}>{formatNaira(run.totalAmount)}</Text>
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
          <EmptyState title="No payroll history yet" description="Completed and historical runs will appear here." />
        )}
      </View>

      {/* 3. Transactions */}
      <View style={styles.section}>
        <View style={styles.sectionHeading}>
          <Text style={styles.sectionTitle}>Transactions</Text>
          <Pressable accessibilityRole="button" onPress={() => router.push('/(app)/transactions' as never)} style={styles.seeAllAction}>
            <Text style={styles.seeAll}>See all</Text>
          </Pressable>
        </View>
        {transactionRows.length ? (
          transactionRows.slice(0, 6).map((tx) => {
            const inflow = tx.type === 'DEPOSIT' || tx.type === 'REFUND';
            return (
              <Pressable key={tx.id} onPress={() => router.push(`/transaction/${tx.id}` as never)} style={({ pressed }) => pressed && styles.pressed}>
                <Card style={styles.row}>
                  <View style={[styles.rowIcon, { backgroundColor: inflow ? colors.successSoft : colors.primarySoft }]}>
                    <MaterialIcons color={inflow ? colors.success : colors.primary} name={inflow ? 'south-west' : 'north-east'} size={18} />
                  </View>
                  <View style={styles.rowCopy}>
                    <Text numberOfLines={1} style={styles.rowTitle}>
                      {tx.description || labelFor(tx.type)}
                    </Text>
                    <Text style={styles.rowMeta}>{formatDate(tx.createdAt)}</Text>
                  </View>
                  <Text style={[styles.amount, inflow && { color: colors.success }]}>
                    {inflow ? '+' : '-'}
                    {formatNaira(tx.amount)}
                  </Text>
                </Card>
              </Pressable>
            );
          })
        ) : (
          <EmptyState title="No transactions yet" description="Deposits and salary payouts will appear here." />
        )}
      </View>
    </Screen>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    summaryCard: { gap: 10, padding: 16 },
    eyebrow: { color: colors.primary, fontSize: 11, fontWeight: '800', letterSpacing: 0.6, textTransform: 'uppercase' },
    summarySub: { color: colors.muted, fontSize: 12, lineHeight: 18 },
    grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 4 },
    statBox: {
      backgroundColor: colors.surfaceWarm,
      borderColor: colors.line,
      borderRadius: 12,
      borderWidth: 1,
      flexBasis: '47%',
      flexGrow: 1,
      gap: 4,
      padding: 12,
    },
    statLabel: { color: colors.muted, fontSize: 11, fontWeight: '700' },
    statValue: { color: colors.ink, fontSize: 17, fontWeight: '900' },
    quickRow: { flexDirection: 'row', justifyContent: 'space-around', paddingVertical: 4 },
    section: { gap: 10 },
    sectionHeading: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
    sectionTitle: { color: colors.ink, fontSize: 17, fontWeight: '800', letterSpacing: -0.3 },
    seeAll: { color: colors.primary, fontSize: 13, fontWeight: '800' },
    seeAllAction: { justifyContent: 'center', minHeight: 36 },
    row: { alignItems: 'center', flexDirection: 'row', gap: 12, padding: 14 },
    rowIcon: { alignItems: 'center', borderRadius: 18, height: 36, justifyContent: 'center', width: 36 },
    rowCopy: { flex: 1, gap: 2 },
    rowTitle: { color: colors.ink, fontSize: 14, fontWeight: '800' },
    rowMeta: { color: colors.muted, fontSize: 12 },
    amount: { color: colors.ink, fontSize: 14, fontWeight: '900' },
    pressed: { opacity: 0.72 },
  });
}
