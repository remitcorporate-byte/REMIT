import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useMemo } from 'react';
import { Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';

import { api, formatDate, formatNaira } from '@/src/api/client';
import { useAuth } from '@/src/auth/auth-provider';
import { BrandMark } from '@/src/components/brand-mark';
import { PlanNotice } from '@/src/components/plan-notice';
import {
  AvatarInitials,
  Badge,
  Card,
  EmptyState,
  ErrorMessage,
  HeroGradientCard,
  QuickActionCircle,
  Screen,
  SkeletonCard,
} from '@/src/components/ui';
import type { ThemeColors } from '@/src/constants/theme';
import { auditSentence, labelFor } from '@/src/lib/labels';
import { useColors } from '@/src/theme/theme-provider';

const SENSITIVE_ACTIONS = new Set([
  'PAYROLL_APPROVED',
  'PAYROLL_CANCELLED',
  'PAYROLL_RETRY_REQUESTED',
  'TEAM_MEMBER_INVITED',
  'TEAM_MEMBER_ROLE_UPDATED',
  'TEAM_MEMBER_DEACTIVATED',
  'EMPLOYEE_DEACTIVATED',
  'PASSWORD_CHANGED',
  'LOGOUT_ALL',
  'REFRESH_REUSE_DETECTED',
  'LOGIN_FAILURE',
]);

export function OwnerHome() {
  const { user, can } = useAuth();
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
  const team = useQuery({
    queryKey: ['team'],
    queryFn: api.team,
    enabled: can('team.read'),
  });
  const audit = useQuery({
    queryKey: ['audit-log'],
    queryFn: api.auditLog,
    enabled: can('audit.read'),
  });

  const data = dashboard.data;
  const pendingRuns = data?.pendingApprovalPayrolls || [];
  const pendingTotal = pendingRuns.reduce((sum, run) => sum + run.totalDebit, 0);
  const nextScheduled = useMemo(
    () =>
      (data?.upcomingPayrolls || [])
        .slice()
        .sort((a, b) => new Date(a.scheduledDate).getTime() - new Date(b.scheduledDate).getTime())[0] || null,
    [data?.upcomingPayrolls],
  );

  const members = team.data || [];
  const activeMembers = members.filter((member) => member.isActive);
  const hasActiveAdmin = activeMembers.some((member) => member.role === 'ADMIN');

  const departments = useMemo(() => {
    const dist = stats.data?.employees.departmentDistribution;
    if (!dist) return [];
    return Object.entries(dist)
      .map(([name, info]) => ({ name, count: info.count, payroll: info.payroll }))
      .sort((a, b) => b.payroll - a.payroll);
  }, [stats.data?.employees.departmentDistribution]);

  const sensitiveActivity = useMemo(() => {
    const all = audit.data || [];
    const prioritized = all.filter((item) => SENSITIVE_ACTIONS.has(item.action));
    return (prioritized.length ? prioritized : all).slice(0, 5);
  }, [audit.data]);

  const refreshing = dashboard.isRefetching || stats.isRefetching || team.isRefetching || audit.isRefetching;
  const onRefresh = async () => {
    await Promise.all([dashboard.refetch(), stats.refetch(), team.refetch(), audit.refetch()]);
  };

  return (
    <Screen
      refreshControl={
        <RefreshControl colors={[colors.primary]} onRefresh={() => void onRefresh()} refreshing={refreshing} tintColor={colors.primary} />
      }>
      <View style={styles.greetingBar}>
        <BrandMark size={34} />
        <View style={styles.greetingCopy}>
          <Text style={styles.greetingText}>Company overview</Text>
          {user?.companyName ? (
            <View style={styles.companyPill}>
              <Text numberOfLines={1} style={styles.companyPillText}>
                {user.companyName}
              </Text>
            </View>
          ) : null}
        </View>
      </View>

      <PlanNotice />
      <ErrorMessage message={dashboard.error instanceof Error ? dashboard.error.message : null} />
      {dashboard.isLoading ? (
        <>
          <SkeletonCard lines={2} />
          <SkeletonCard lines={2} />
        </>
      ) : null}

      {/* 1. Money position hero (Owner has wallet.read) */}
      {can('wallet.read') ? (
        <HeroGradientCard>
          <Text style={styles.balanceLabel}>Available balance</Text>
          <Text style={styles.balance}>
            {data && data.availableBalance !== null ? formatNaira(data.availableBalance) : 'Loading...'}
          </Text>
          <View style={styles.balancePill}>
            <Text style={styles.balancePillText}>
              Reserved {data && data.reservedBalance !== null ? formatNaira(data.reservedBalance) : '₦0'} · Total{' '}
              {data && data.walletBalance !== null ? formatNaira(data.walletBalance) : '₦0'}
            </Text>
          </View>
          <View style={styles.nextPaydayRow}>
            <MaterialIcons color="#DCE9FA" name="event" size={15} />
            <Text style={styles.nextPaydayText}>
              {nextScheduled
                ? `Next payday ${formatDate(nextScheduled.scheduledDate)} (${formatNaira(nextScheduled.totalDebit)})`
                : 'No upcoming payday scheduled'}
            </Text>
          </View>
        </HeroGradientCard>
      ) : null}

      {/* 2. Compact approvals row */}
      {can('payroll.approve') ? (
        <Pressable onPress={() => router.push('/approvals' as never)} style={({ pressed }) => pressed && styles.pressed}>
          <Card style={styles.approvalStrip}>
            <View style={[styles.stripIcon, { backgroundColor: pendingRuns.length ? colors.warningSoft : colors.successSoft }]}>
              <MaterialIcons
                color={pendingRuns.length ? colors.warning : colors.success}
                name={pendingRuns.length ? 'schedule' : 'check-circle-outline'}
                size={19}
              />
            </View>
            <View style={styles.stripCopy}>
              <Text style={styles.stripTitle}>
                {pendingRuns.length
                  ? `${pendingRuns.length} ${pendingRuns.length === 1 ? 'run' : 'runs'} waiting (${formatNaira(pendingTotal)})`
                  : 'No runs waiting for approval'}
              </Text>
              <Text style={styles.rowMeta}>
                {!team.isLoading && !hasActiveAdmin
                  ? 'No active Admin, so the owner approves'
                  : 'Tap to open Approvals'}
              </Text>
            </View>
            <MaterialIcons color={colors.muted} name="chevron-right" size={22} />
          </Card>
        </Pressable>
      ) : null}

      {/* 3. Owner quick actions */}
      <View style={styles.quickRow}>
        {can('wallet.read') ? <QuickActionCircle icon="account-balance-wallet" label="Money" onPress={() => router.push('/(app)/wallet')} /> : null}
        {can('payroll.approve') ? <QuickActionCircle icon="fact-check" label="Approvals" onPress={() => router.push('/approvals' as never)} /> : null}
        {can('team.manage') ? <QuickActionCircle icon="person-add-alt-1" label="Invite" onPress={() => router.push('/team' as never)} /> : null}
        {can('audit.read') ? <QuickActionCircle icon="history" label="Activity" onPress={() => router.push('/audit' as never)} /> : null}
      </View>

      {/* 4. Payroll cost by department & people count */}
      <View style={styles.section}>
        <View style={styles.sectionHeading}>
          <Text style={styles.sectionTitle}>People and department cost</Text>
          <Pressable accessibilityRole="button" onPress={() => router.push('/(app)/employees')} style={styles.seeAllAction}>
            <Text style={styles.seeAll}>People ({data?.employeeCount ?? 0})</Text>
          </Pressable>
        </View>
        {departments.length ? (
          <Card style={styles.listCard}>
            {departments.slice(0, 5).map((dept) => (
              <View key={dept.name} style={styles.deptRow}>
                <View style={styles.deptCopy}>
                  <Text style={styles.rowTitle}>{dept.name}</Text>
                  <Text style={styles.rowMeta}>
                    {dept.count} {dept.count === 1 ? 'person' : 'people'}
                  </Text>
                </View>
                <Text style={styles.amount}>{formatNaira(dept.payroll)}</Text>
              </View>
            ))}
          </Card>
        ) : (
          <EmptyState title="No department breakdown yet" description="Add active employees to see monthly payroll cost by department." />
        )}
      </View>

      {/* 5. Who has access */}
      {can('team.read') ? (
        <View style={styles.section}>
          <View style={styles.sectionHeading}>
            <Text style={styles.sectionTitle}>Who has access</Text>
            <Pressable accessibilityRole="button" onPress={() => router.push('/team' as never)} style={styles.seeAllAction}>
              <Text style={styles.seeAll}>Invite teammate</Text>
            </Pressable>
          </View>
          {members.length ? (
            members.slice(0, 4).map((member) => (
              <Pressable key={member.id} onPress={() => router.push('/team' as never)} style={({ pressed }) => pressed && styles.pressed}>
                <Card style={styles.row}>
                  <AvatarInitials initials={`${member.firstName[0] || ''}${member.lastName[0] || ''}`} size={38} tone="blue" />
                  <View style={styles.rowCopy}>
                    <Text style={styles.rowTitle}>
                      {member.firstName} {member.lastName}
                    </Text>
                    <Text style={styles.rowMeta}>{member.email}</Text>
                  </View>
                  <Badge label={labelFor(member.role)} tone={member.isActive ? 'neutral' : 'danger'} />
                </Card>
              </Pressable>
            ))
          ) : (
            <EmptyState title="Only you so far" description="Invite an Admin, HR, or Viewer teammate when ready." />
          )}
        </View>
      ) : null}

      {/* 6. Recent sensitive actions */}
      {can('audit.read') ? (
        <View style={styles.section}>
          <View style={styles.sectionHeading}>
            <Text style={styles.sectionTitle}>Recent sensitive actions</Text>
            <Pressable accessibilityRole="button" onPress={() => router.push('/audit' as never)} style={styles.seeAllAction}>
              <Text style={styles.seeAll}>Full log</Text>
            </Pressable>
          </View>
          {sensitiveActivity.length ? (
            <Card style={styles.listCard}>
              {sensitiveActivity.map((entry) => (
                <View key={entry.id} style={styles.activityRow}>
                  <MaterialIcons color={colors.primary} name="shield" size={16} style={{ marginTop: 2 }} />
                  <View style={styles.rowCopy}>
                    <Text style={styles.activityText}>{auditSentence(entry)}</Text>
                    <Text style={styles.rowMeta}>{formatDate(entry.createdAt)}</Text>
                  </View>
                </View>
              ))}
            </Card>
          ) : (
            <EmptyState title="No recent sensitive actions" description="Approvals, access changes, and sign-in events appear here." />
          )}
        </View>
      ) : null}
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
    nextPaydayRow: { alignItems: 'center', flexDirection: 'row', gap: 6, marginTop: 2 },
    nextPaydayText: { color: '#DCE9FA', fontSize: 12, fontWeight: '700' },
    approvalStrip: { alignItems: 'center', flexDirection: 'row', gap: 12, padding: 14 },
    stripIcon: { alignItems: 'center', borderRadius: 18, height: 36, justifyContent: 'center', width: 36 },
    stripCopy: { flex: 1, gap: 2 },
    stripTitle: { color: colors.ink, fontSize: 14, fontWeight: '800' },
    quickRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4 },
    section: { gap: 10 },
    sectionHeading: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
    sectionTitle: { color: colors.ink, fontSize: 17, fontWeight: '800', letterSpacing: -0.3 },
    seeAll: { color: colors.primary, fontSize: 13, fontWeight: '800' },
    seeAllAction: { justifyContent: 'center', minHeight: 36 },
    listCard: { gap: 12, padding: 14 },
    deptRow: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
    deptCopy: { flex: 1, gap: 2 },
    row: { alignItems: 'center', flexDirection: 'row', gap: 12, padding: 14 },
    rowCopy: { flex: 1, gap: 2 },
    rowTitle: { color: colors.ink, fontSize: 14, fontWeight: '800' },
    rowMeta: { color: colors.muted, fontSize: 12 },
    amount: { color: colors.ink, fontSize: 14, fontWeight: '900' },
    activityRow: { alignItems: 'flex-start', flexDirection: 'row', gap: 10 },
    activityText: { color: colors.ink, fontSize: 13, fontWeight: '600', lineHeight: 18 },
    pressed: { opacity: 0.72 },
  });
}
