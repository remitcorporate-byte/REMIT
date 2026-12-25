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
import type { Employee, PayrollStatus } from '@/src/types/api';

const PIPELINE_STAGES: { status: PayrollStatus; title: string }[] = [
  { status: 'DRAFT', title: 'Draft' },
  { status: 'PENDING_APPROVAL', title: 'Awaiting approval' },
  { status: 'SCHEDULED', title: 'Scheduled' },
  { status: 'PROCESSING', title: 'Processing' },
  { status: 'FAILED', title: 'Failed' },
];

export function HrHome() {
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
  const employees = useQuery({
    queryKey: ['employees', ''],
    queryFn: () => api.employees('', false),
    enabled: can('employee.read'),
  });

  const allPayrolls = useMemo(() => payrolls.data || [], [payrolls.data]);
  const allEmployees = useMemo(() => employees.data || [], [employees.data]);
  const available = dashboard.data?.availableBalance ?? 0;

  const nextPaydayRun = useMemo(() => {
    const upcoming = (dashboard.data?.upcomingPayrolls || [])
      .slice()
      .sort((a, b) => new Date(a.scheduledDate).getTime() - new Date(b.scheduledDate).getTime());
    if (upcoming[0]) return upcoming[0];
    return (
      allPayrolls
        .filter((run) => ['DRAFT', 'PENDING_APPROVAL', 'SCHEDULED', 'PROCESSING'].includes(run.status))
        .sort((a, b) => new Date(a.scheduledDate).getTime() - new Date(b.scheduledDate).getTime())[0] || null
    );
  }, [dashboard.data?.upcomingPayrolls, allPayrolls]);

  const shortfall = nextPaydayRun ? Math.max(0, nextPaydayRun.totalDebit - available) : 0;

  const pipeline = useMemo(
    () =>
      PIPELINE_STAGES.map((stage) => ({
        ...stage,
        runs: allPayrolls
          .filter((run) => run.status === stage.status)
          .sort((a, b) => new Date(a.scheduledDate).getTime() - new Date(b.scheduledDate).getTime()),
      })),
    [allPayrolls],
  );

  const employeeIssues = useMemo(() => {
    const items: { employee: Employee; issues: string[] }[] = [];
    for (const emp of allEmployees) {
      const issues: string[] = [];
      if (!emp.department?.trim()) issues.push('Missing department');
      if (!emp.position?.trim()) issues.push('Missing position');
      if (!emp.bankCode?.trim() || !emp.accountNumber?.trim() || !emp.accountName?.trim()) {
        issues.push('Missing bank details');
      }
      if (issues.length) items.push({ employee: emp, issues });
    }
    return items;
  }, [allEmployees]);

  const failedRuns = useMemo(() => allPayrolls.filter((run) => run.status === 'FAILED'), [allPayrolls]);

  const joinersThisMonth = useMemo(() => {
    const now = new Date();
    return allEmployees.filter((emp) => {
      if (!emp.createdAt) return false;
      const d = new Date(emp.createdAt);
      return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
    }).length;
  }, [allEmployees]);

  const byDepartment = useMemo(() => {
    const map = new Map<string, number>();
    for (const emp of allEmployees) {
      const dept = emp.department?.trim() || 'Unassigned';
      map.set(dept, (map.get(dept) || 0) + 1);
    }
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1]);
  }, [allEmployees]);

  const refreshing = dashboard.isRefetching || payrolls.isRefetching || employees.isRefetching;
  const onRefresh = async () => {
    await Promise.all([dashboard.refetch(), payrolls.refetch(), employees.refetch()]);
  };

  return (
    <Screen
      refreshControl={
        <RefreshControl colors={[colors.primary]} onRefresh={() => void onRefresh()} refreshing={refreshing} tintColor={colors.primary} />
      }>
      <PlanNotice />
      <ErrorMessage message={dashboard.error instanceof Error ? dashboard.error.message : null} />
      {dashboard.isLoading || payrolls.isLoading ? (
        <>
          <SkeletonCard lines={3} />
          <SkeletonCard lines={2} />
        </>
      ) : null}

      {/* 1. Dense "Next payday" strip */}
      <Card style={styles.paydayCard}>
        <View style={styles.paydayHeader}>
          <View>
            <Text style={styles.eyebrow}>Next payday</Text>
            <Text style={styles.paydayDate}>
              {nextPaydayRun ? formatDate(nextPaydayRun.scheduledDate) : 'Not scheduled'}
            </Text>
          </View>
          {nextPaydayRun ? (
            <Badge
              label={shortfall > 0 ? `Shortfall ${formatNaira(shortfall)}` : 'Wallet covers run'}
              tone={shortfall > 0 ? 'danger' : 'success'}
            />
          ) : (
            <Badge label="No active run" tone="neutral" />
          )}
        </View>

        <View style={styles.metricStrip}>
          <View style={styles.metricBox}>
            <Text style={styles.metricLabel}>People</Text>
            <Text adjustsFontSizeToFit minimumFontScale={0.7} numberOfLines={1} style={styles.metricVal}>{nextPaydayRun ? nextPaydayRun.employeeCount : allEmployees.length}</Text>
          </View>
          <View style={styles.metricBox}>
            <Text style={styles.metricLabel}>Run total</Text>
            <Text adjustsFontSizeToFit minimumFontScale={0.7} numberOfLines={1} style={styles.metricVal}>{nextPaydayRun ? formatNaira(nextPaydayRun.totalDebit) : '₦0'}</Text>
          </View>
          <View style={styles.metricBox}>
            <Text style={styles.metricLabel}>Available</Text>
            <Text adjustsFontSizeToFit minimumFontScale={0.7} numberOfLines={1} style={styles.metricVal}>{formatNaira(available)}</Text>
          </View>
        </View>

        <View style={styles.ctaRow}>
          {can('payroll.create') ? (
            <View style={styles.ctaHalf}>
              <Button onPress={() => router.push('/payroll/new')} title="Prepare payroll" />
            </View>
          ) : null}
          {can('wallet.fund') ? (
            <View style={styles.ctaHalf}>
              <Button onPress={() => router.push('/(app)/wallet')} title="Fund wallet" variant="secondary" />
            </View>
          ) : null}
        </View>
      </Card>

      {/* HR Quick actions */}
      <View style={styles.quickRow}>
        {can('payroll.create') ? <QuickActionCircle icon="payments" label="Prepare" onPress={() => router.push('/payroll/new')} /> : null}
        {can('wallet.fund') ? <QuickActionCircle icon="add" label="Fund" onPress={() => router.push('/(app)/wallet')} /> : null}
        {can('employee.manage') ? <QuickActionCircle icon="person-add-alt-1" label="Add staff" onPress={() => router.push('/employee/new')} /> : null}
        {can('transaction.read') ? <QuickActionCircle icon="receipt-long" label="Transactions" onPress={() => router.push('/transactions')} /> : null}
      </View>

      {/* 2. Payroll pipeline by stage (HR NEVER sees Approve) */}
      <View style={styles.section}>
        <View style={styles.sectionHeading}>
          <Text style={styles.sectionTitle}>Payroll pipeline</Text>
          <Pressable accessibilityRole="button" onPress={() => router.push('/(app)/payroll')} style={styles.seeAllAction}>
            <Text style={styles.seeAll}>All runs</Text>
          </Pressable>
        </View>
        {pipeline.map((stage) => (
          <Card key={stage.status} style={styles.stageCard}>
            <View style={styles.stageHeader}>
              <Text style={styles.stageTitle}>{stage.title}</Text>
              <Badge label={String(stage.runs.length)} tone={stage.runs.length ? (stage.status === 'FAILED' ? 'danger' : 'warning') : 'neutral'} />
            </View>
            {stage.runs.length ? (
              stage.runs.slice(0, 3).map((run) => (
                <Pressable key={run.id} onPress={() => router.push(`/payroll/${run.id}`)} style={({ pressed }) => [styles.stageRow, pressed && styles.pressed]}>
                  <View style={styles.rowCopy}>
                    <Text style={styles.rowTitle}>{formatNaira(run.totalDebit)}</Text>
                    <Text style={styles.rowMeta}>
                      {run.employeeCount} people · {formatDate(run.scheduledDate)}
                    </Text>
                  </View>
                  <Badge
                    label={
                      run.status === 'PENDING_APPROVAL'
                        ? 'Waiting for approval'
                        : run.status === 'DRAFT'
                          ? 'Submit'
                          : run.status === 'FAILED'
                            ? 'Retry'
                            : labelFor(run.status)
                    }
                    tone={run.status === 'FAILED' ? 'danger' : 'warning'}
                  />
                </Pressable>
              ))
            ) : (
              <Text style={styles.rowMeta}>No runs in {stage.title.toLowerCase()}.</Text>
            )}
          </Card>
        ))}
      </View>

      {/* 3. Needs fixing */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Needs fixing ({failedRuns.length + employeeIssues.length})</Text>
        {failedRuns.length === 0 && employeeIssues.length === 0 ? (
          <EmptyState title="Everything looks complete" description="No failed transfers and no incomplete employee profiles." />
        ) : (
          <Card style={styles.listCard}>
            {failedRuns.slice(0, 3).map((run) => (
              <Pressable key={run.id} onPress={() => router.push(`/payroll/${run.id}`)} style={({ pressed }) => [styles.issueRow, pressed && styles.pressed]}>
                <MaterialIcons color={colors.danger} name="error-outline" size={18} />
                <View style={styles.rowCopy}>
                  <Text style={styles.rowTitle}>Failed run: {formatNaira(run.totalDebit)}</Text>
                  <Text style={styles.rowMeta}>{run.failureReason || formatDate(run.scheduledDate)}</Text>
                </View>
                <Badge label="Open" tone="danger" />
              </Pressable>
            ))}
            {employeeIssues.slice(0, 5).map(({ employee, issues }) => (
              <Pressable key={employee.id} onPress={() => router.push(`/employee/${employee.id}` as never)} style={({ pressed }) => [styles.issueRow, pressed && styles.pressed]}>
                <MaterialIcons color={colors.warning} name="warning-amber" size={18} />
                <View style={styles.rowCopy}>
                  <Text style={styles.rowTitle}>
                    {employee.firstName} {employee.lastName}
                  </Text>
                  <Text style={styles.rowMeta}>{issues.join(' · ')}</Text>
                </View>
                <Badge label="Fix" tone="warning" />
              </Pressable>
            ))}
          </Card>
        )}
      </View>

      {/* 4. People summary */}
      <View style={styles.section}>
        <View style={styles.sectionHeading}>
          <Text style={styles.sectionTitle}>People</Text>
          {can('employee.manage') ? (
            <Pressable accessibilityRole="button" onPress={() => router.push('/employee/new')} style={styles.seeAllAction}>
              <Text style={styles.seeAll}>Add employee</Text>
            </Pressable>
          ) : null}
        </View>
        <Card style={styles.listCard}>
          <View style={styles.peopleTop}>
            <View style={styles.metricBox}>
              <Text style={styles.metricLabel}>Headcount</Text>
              <Text adjustsFontSizeToFit minimumFontScale={0.7} numberOfLines={1} style={styles.metricVal}>{allEmployees.length || dashboard.data?.employeeCount || 0}</Text>
            </View>
            <View style={styles.metricBox}>
              <Text style={styles.metricLabel}>Joiners this month</Text>
              <Text adjustsFontSizeToFit minimumFontScale={0.7} numberOfLines={1} style={styles.metricVal}>{joinersThisMonth}</Text>
            </View>
          </View>
          {byDepartment.slice(0, 5).map(([dept, count]) => (
            <View key={dept} style={styles.deptRow}>
              <Text style={styles.rowTitle}>{dept}</Text>
              <Text style={styles.rowMeta}>
                {count} {count === 1 ? 'person' : 'people'}
              </Text>
            </View>
          ))}
        </Card>
      </View>
    </Screen>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    paydayCard: { gap: 12, padding: 16 },
    paydayHeader: { alignItems: 'flex-start', flexDirection: 'row', justifyContent: 'space-between', gap: 10 },
    eyebrow: { color: colors.muted, fontSize: 11, fontWeight: '800', letterSpacing: 0.6, textTransform: 'uppercase' },
    paydayDate: { color: colors.ink, fontSize: 20, fontWeight: '900', letterSpacing: -0.4, marginTop: 2 },
    metricStrip: { flexDirection: 'row', gap: 8 },
    metricBox: {
      backgroundColor: colors.surfaceWarm,
      borderColor: colors.line,
      borderRadius: 10,
      borderWidth: 1,
      flexBasis: 'auto',
      flexGrow: 1,
      flexShrink: 1,
      gap: 2,
      padding: 9,
    },
    metricLabel: { color: colors.muted, fontSize: 11, fontWeight: '700' },
    metricVal: { color: colors.ink, fontSize: 14, fontWeight: '900' },
    ctaRow: { flexDirection: 'row', gap: 10 },
    ctaHalf: { flex: 1 },
    quickRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 2 },
    section: { gap: 10 },
    sectionHeading: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
    sectionTitle: { color: colors.ink, fontSize: 17, fontWeight: '800', letterSpacing: -0.3 },
    seeAll: { color: colors.primary, fontSize: 13, fontWeight: '800' },
    seeAllAction: { justifyContent: 'center', minHeight: 36 },
    stageCard: { gap: 10, padding: 14 },
    stageHeader: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between' },
    stageTitle: { color: colors.ink, fontSize: 13, fontWeight: '800', letterSpacing: 0.4, textTransform: 'uppercase' },
    stageRow: {
      alignItems: 'center',
      borderTopColor: colors.lineSoft,
      borderTopWidth: 1,
      flexDirection: 'row',
      gap: 10,
      paddingTop: 10,
    },
    listCard: { gap: 12, padding: 14 },
    issueRow: { alignItems: 'center', flexDirection: 'row', gap: 10 },
    peopleTop: { flexDirection: 'row', gap: 10 },
    deptRow: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between' },
    rowCopy: { flex: 1, gap: 2 },
    rowTitle: { color: colors.ink, fontSize: 14, fontWeight: '800' },
    rowMeta: { color: colors.muted, fontSize: 12 },
    pressed: { opacity: 0.72 },
  });
}
