import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useMemo } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';

import { api, formatDate, formatNaira } from '@/src/api/client';
import { useAuth } from '@/src/auth/auth-provider';
import { BrandMark } from '@/src/components/brand-mark';
import {
  Badge,
  Card,
  EmptyState,
  ErrorMessage,
  GradientProgressBar,
  HeroGradientCard,
  PageHeading,
  QuickActionCircle,
  Screen,
  SkeletonCard,
} from '@/src/components/ui';
import type { ThemeColors } from '@/src/constants/theme';
import { labelFor } from '@/src/lib/labels';
import { useColors } from '@/src/theme/theme-provider';

export default function DashboardScreen() {
  const { user, can } = useAuth();
  const router = useRouter();
  const colors = useColors();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const dashboard = useQuery({
    queryKey: ['dashboard'],
    queryFn: api.dashboard,
    enabled: can('dashboard.read'),
  });

  if (user?.role === 'EMPLOYEE' || !can('dashboard.read')) {
    return (
      <Screen>
        <View style={styles.greetingBar}>
          <BrandMark size={34} />
          <View style={styles.greetingCopy}>
            <Text style={styles.greetingText}>Hi, {user?.firstName}</Text>
            {user?.companyName ? (
              <View style={styles.companyPill}>
                <Text numberOfLines={1} style={styles.companyPillText}>{user.companyName}</Text>
              </View>
            ) : null}
          </View>
        </View>
        <HeroGradientCard>
          <Text style={styles.balanceLabel}>Employee Portal</Text>
          <Text style={[styles.balance, { fontSize: 26 }]}>{user?.firstName} {user?.lastName}</Text>
          <View style={styles.balancePill}>
            <Text style={styles.balancePillText}>{user?.email}</Text>
          </View>
        </HeroGradientCard>
        <View style={styles.quickRow}>
          <QuickActionCircle icon="notifications-none" label="Alerts" onPress={() => router.push('/notifications')} />
          <QuickActionCircle icon="settings" label="Security" onPress={() => router.push('/settings' as never)} />
          <QuickActionCircle icon="support-agent" label="Support" onPress={() => router.push('/support' as never)} />
        </View>
        <Card style={{ gap: 6 }}>
          <Text style={styles.sectionTitle}>Payout alerts & security</Text>
          <Text style={styles.rowMeta}>
            You will receive instant alerts in Notifications whenever your salary is scheduled or disbursed by {user?.companyName || 'your employer'}.
          </Text>
        </Card>
      </Screen>
    );
  }

  const data = dashboard.data;
  const pendingApproval =
    data?.pendingApprovalPayrolls?.[0] || data?.upcomingPayrolls.find((payroll) => payroll.status === 'PENDING_APPROVAL');

  const greeting = (() => {
    const hour = new Date().getHours();
    if (hour < 12) return 'Good morning';
    if (hour < 17) return 'Good afternoon';
    return 'Good evening';
  })();

  return (
    <Screen
      refreshControl={
        <RefreshControl
          colors={[colors.primary]}
          onRefresh={() => dashboard.refetch()}
          refreshing={dashboard.isRefetching}
          tintColor={colors.primary}
        />
      }>
      {/* Compact Brand Greeting Header */}
      <View style={styles.greetingBar}>
        <BrandMark size={34} />
        <View style={styles.greetingCopy}>
          <Text style={styles.greetingText}>
            {greeting}, {user?.firstName}
          </Text>
          {user?.companyName ? (
            <View style={styles.companyPill}>
              <Text numberOfLines={1} style={styles.companyPillText}>
                {user.companyName}
              </Text>
            </View>
          ) : null}
        </View>
      </View>

      <ErrorMessage message={dashboard.error instanceof Error ? dashboard.error.message : null} />
      {dashboard.isLoading ? (
        <>
          <SkeletonCard lines={2} />
          <SkeletonCard lines={2} />
        </>
      ) : null}

      {/* Signature Diagonal Navy -> Cobalt -> Emerald Balance Hero */}
      <HeroGradientCard>
        <Text style={styles.balanceLabel}>Available balance</Text>
        <Text style={styles.balance}>{data ? formatNaira(data.availableBalance) : '—'}</Text>
        <View style={styles.balancePill}>
          <Text style={styles.balancePillText}>
            Total {data ? formatNaira(data.walletBalance) : '—'} · Reserved {data ? formatNaira(data.reservedBalance) : '—'}
          </Text>
        </View>
        <View style={styles.heroActions}>
          {can('wallet.fund') ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push('/(app)/wallet')}
              style={({ pressed }) => [styles.heroBtnPrimary, pressed && styles.pressed]}>
              <MaterialIcons color="#0F2854" name="add" size={18} />
              <Text style={styles.heroBtnPrimaryText}>Fund wallet</Text>
            </Pressable>
          ) : null}
          {can('payroll.create') ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push('/payroll/new')}
              style={({ pressed }) => [styles.heroBtnGhost, pressed && styles.pressed]}>
              <Text style={styles.heroBtnGhostText}>Run payroll</Text>
              <MaterialIcons color="#FFFFFF" name="arrow-forward" size={16} />
            </Pressable>
          ) : null}
        </View>
      </HeroGradientCard>

      {/* 2-Column Tinted KPI Cards with Icon Badges */}
      <View style={styles.stats}>
        <Pressable onPress={() => router.push('/(app)/employees')} style={({ pressed }) => [styles.statWrap, pressed && styles.pressed]}>
          <Card style={[styles.stat, styles.statMint]}>
            <View style={styles.statTop}>
              <Text style={styles.statValue}>{data?.employeeCount ?? '—'}</Text>
              <View style={[styles.statIcon, { backgroundColor: colors.successLine }]}>
                <MaterialIcons color={colors.success} name="groups" size={18} />
              </View>
            </View>
            <Text style={styles.statLabel}>Active employees</Text>
          </Card>
        </Pressable>
        <Pressable onPress={() => router.push('/(app)/payroll')} style={({ pressed }) => [styles.statWrap, pressed && styles.pressed]}>
          <Card style={[styles.stat, styles.statBlue]}>
            <View style={styles.statTop}>
              <Text style={styles.statValue}>{data ? data.upcomingPayrolls.length : '—'}</Text>
              <View style={[styles.statIcon, { backgroundColor: colors.primaryLine }]}>
                <MaterialIcons color={colors.primary} name="event-note" size={18} />
              </View>
            </View>
            <Text style={styles.statLabel}>Upcoming runs</Text>
          </Card>
        </Pressable>
      </View>

      {/* Compact 4-Icon Circular Quick Actions */}
      <View style={styles.quickRow}>
        {can('wallet.fund') ? <QuickActionCircle icon="add" label="Fund" onPress={() => router.push('/(app)/wallet')} /> : null}
        {can('payroll.create') ? <QuickActionCircle icon="payments" label="Pay Run" onPress={() => router.push('/payroll/new')} /> : null}
        {can('employee.manage') ? <QuickActionCircle icon="person-add-alt-1" label="Add Staff" onPress={() => router.push('/employee/new')} /> : null}
        {can('transaction.read') ? <QuickActionCircle icon="receipt-long" label="Receipts" onPress={() => router.push('/transactions')} /> : null}
      </View>

      {/* Pending Approval Highlight Card with Gradient Progress Bar */}
      {can('payroll.approve') && pendingApproval ? (
        <Pressable onPress={() => router.push(`/payroll/${pendingApproval.id}`)} style={({ pressed }) => pressed && styles.pressed}>
          <Card style={styles.approvalCard}>
            <View style={styles.approvalHeader}>
              <Text style={styles.approvalTitle}>Pending approval</Text>
              <View style={styles.reviewLink}>
                <Text style={styles.reviewText}>Review</Text>
                <MaterialIcons color={colors.primary} name="arrow-forward" size={15} />
              </View>
            </View>
            <GradientProgressBar progress={0.67} />
            <Text style={styles.approvalMeta}>
              {pendingApproval.employeeCount} employees · {formatNaira(pendingApproval.totalAmount)} · {formatDate(pendingApproval.scheduledDate)}
            </Text>
          </Card>
        </Pressable>
      ) : null}

      {/* Onboarding Progress Checklist */}
      {data && (data.employeeCount < 1 || data.walletBalance < 1 || data.payrollCount < 1) ? (
        <Card style={styles.progressCard}>
          <Text style={styles.sectionTitle}>Getting started</Text>
          <GradientProgressBar
            progress={((data.employeeCount > 0 ? 1 : 0) + (data.walletBalance > 0 ? 1 : 0) + (data.payrollCount > 0 ? 1 : 0)) / 3}
          />
          <Text style={styles.rowMeta}>
            {data.employeeCount > 0 ? '✓ Employees added' : '• Add employee'} ·{' '}
            {data.walletBalance > 0 ? '✓ Wallet funded' : '• Fund wallet'} ·{' '}
            {data.payrollCount > 0 ? '✓ First payroll' : '• Create payroll'}
          </Text>
        </Card>
      ) : null}

      {/* Upcoming Payrolls */}
      <View style={styles.section}>
        <View style={styles.sectionHeading}>
          <Text style={styles.sectionTitle}>Upcoming payrolls</Text>
          <Pressable accessibilityRole="button" onPress={() => router.push('/(app)/payroll')} style={styles.seeAllAction}>
            <Text style={styles.seeAll}>See all</Text>
          </Pressable>
        </View>
        {dashboard.isLoading ? null : !data?.upcomingPayrolls.length ? (
          <EmptyState title="Nothing scheduled" description="Create a payroll draft to get your next payment run moving." />
        ) : (
          data.upcomingPayrolls.slice(0, 3).map((payroll) => (
            <Pressable key={payroll.id} onPress={() => router.push(`/payroll/${payroll.id}`)} style={({ pressed }) => pressed && styles.pressed}>
              <Card style={styles.row}>
                <View style={[styles.rowIcon, { backgroundColor: colors.primarySoft }]}>
                  <MaterialIcons color={colors.primary} name="schedule" size={19} />
                </View>
                <View style={styles.rowCopy}>
                  <Text style={styles.rowTitle}>{formatNaira(payroll.totalAmount)}</Text>
                  <Text style={styles.rowMeta}>
                    {payroll.employeeCount} employees · {formatDate(payroll.scheduledDate)}
                  </Text>
                </View>
                <Badge label={labelFor(payroll.status)} tone={payroll.status === 'FAILED' ? 'danger' : payroll.status === 'COMPLETED' ? 'success' : 'warning'} />
              </Card>
            </Pressable>
          ))
        )}
      </View>

      {/* Recent Activity */}
      <View style={styles.section}>
        <View style={styles.sectionHeading}>
          <Text style={styles.sectionTitle}>Recent activity</Text>
          <Pressable accessibilityRole="button" onPress={() => router.push('/transactions')} style={styles.seeAllAction}>
            <Text style={styles.seeAll}>See all</Text>
          </Pressable>
        </View>
        {dashboard.isLoading ? null : !data?.recentTransactions.length ? (
          <EmptyState title="No transactions yet" description="Wallet and payroll activity will appear here." />
        ) : (
          data.recentTransactions.slice(0, 4).map((transaction) => {
            const inflow = transaction.type === 'DEPOSIT' || transaction.type === 'REFUND';
            return (
              <Pressable
                key={transaction.id}
                onPress={() => router.push(`/transaction/${transaction.id}` as never)}
                style={({ pressed }) => pressed && styles.pressed}>
                <Card style={styles.row}>
                  <View style={[styles.rowIcon, { backgroundColor: inflow ? colors.successSoft : colors.primarySoft }]}>
                    <MaterialIcons color={inflow ? colors.success : colors.primary} name={inflow ? 'south-west' : 'north-east'} size={18} />
                  </View>
                  <View style={styles.rowCopy}>
                    <Text numberOfLines={1} style={styles.rowTitle}>
                      {transaction.description || labelFor(transaction.type)}
                    </Text>
                    <Text style={styles.rowMeta}>{formatDate(transaction.createdAt)}</Text>
                  </View>
                  <Text style={[styles.amount, inflow && { color: colors.success }]}>
                    {inflow ? '+' : '−'}
                    {formatNaira(transaction.amount)}
                  </Text>
                </Card>
              </Pressable>
            );
          })
        )}
      </View>
    </Screen>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    greetingBar: { alignItems: 'center', flexDirection: 'row', gap: 12, marginBottom: 2 },
    greetingCopy: { flex: 1, gap: 4 },
    greetingText: { color: colors.ink, fontSize: 17, fontWeight: '800', letterSpacing: -0.3 },
    companyPill: {
      alignSelf: 'flex-start',
      backgroundColor: colors.surface,
      borderColor: colors.line,
      borderRadius: 999,
      borderWidth: 1,
      paddingHorizontal: 10,
      paddingVertical: 3,
    },
    companyPillText: { color: colors.muted, fontSize: 11, fontWeight: '700' },
    balanceLabel: { color: colors.onDarkMuted, fontSize: 13, fontWeight: '600' },
    balance: { color: '#FFFFFF', fontSize: 34, fontWeight: '900', letterSpacing: -1.1 },
    balancePill: {
      alignSelf: 'flex-start',
      backgroundColor: 'rgba(255,255,255,0.12)',
      borderColor: 'rgba(255,255,255,0.18)',
      borderRadius: 999,
      borderWidth: 1,
      paddingHorizontal: 12,
      paddingVertical: 5,
    },
    balancePillText: { color: '#DCE9FA', fontSize: 12, fontWeight: '600' },
    heroActions: { flexDirection: 'row', gap: 10, marginTop: 6 },
    heroBtnPrimary: {
      alignItems: 'center',
      backgroundColor: '#FFFFFF',
      borderRadius: 11,
      flex: 1,
      flexDirection: 'row',
      gap: 6,
      justifyContent: 'center',
      minHeight: 42,
      paddingHorizontal: 12,
    },
    heroBtnPrimaryText: { color: '#0F2854', fontSize: 13, fontWeight: '800' },
    heroBtnGhost: {
      alignItems: 'center',
      backgroundColor: 'rgba(255,255,255,0.14)',
      borderColor: 'rgba(255,255,255,0.28)',
      borderRadius: 11,
      borderWidth: 1,
      flex: 1,
      flexDirection: 'row',
      gap: 6,
      justifyContent: 'center',
      minHeight: 42,
      paddingHorizontal: 12,
    },
    heroBtnGhostText: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' },
    stats: { flexDirection: 'row', gap: 12 },
    statWrap: { flex: 1 },
    stat: { gap: 8, padding: 15 },
    statTop: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between' },
    statIcon: { alignItems: 'center', borderRadius: 10, height: 32, justifyContent: 'center', width: 32 },
    statMint: { backgroundColor: colors.successSoft, borderColor: colors.successLine },
    statBlue: { backgroundColor: colors.primarySoft, borderColor: colors.primaryLine },
    statValue: { color: colors.ink, fontSize: 26, fontWeight: '900', letterSpacing: -0.6 },
    statLabel: { color: colors.muted, fontSize: 12, fontWeight: '600' },
    quickRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4 },
    approvalCard: { gap: 11, padding: 16 },
    approvalHeader: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between' },
    approvalTitle: { color: colors.ink, fontSize: 15, fontWeight: '800' },
    reviewLink: { alignItems: 'center', flexDirection: 'row', gap: 4 },
    reviewText: { color: colors.primary, fontSize: 13, fontWeight: '800' },
    approvalMeta: { color: colors.muted, fontSize: 12, fontWeight: '600' },
    progressCard: { gap: 10 },
    section: { gap: 10 },
    sectionTitle: { color: colors.ink, fontSize: 17, fontWeight: '800', letterSpacing: -0.3 },
    row: { alignItems: 'center', flexDirection: 'row', gap: 12, padding: 14 },
    rowIcon: { alignItems: 'center', borderRadius: 20, height: 40, justifyContent: 'center', width: 40 },
    rowCopy: { flex: 1, gap: 3 },
    rowTitle: { color: colors.ink, fontSize: 14, fontWeight: '800' },
    rowMeta: { color: colors.muted, fontSize: 12 },
    amount: { color: colors.ink, fontSize: 14, fontWeight: '900' },
    loading: { alignItems: 'center', flexDirection: 'row', gap: 10 },
    sectionHeading: { alignItems: 'center', flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 8 },
    seeAll: { color: colors.primary, fontSize: 13, fontWeight: '800' },
    seeAllAction: { justifyContent: 'center', minHeight: 36 },
    pressed: { opacity: 0.72 },
  });
}
