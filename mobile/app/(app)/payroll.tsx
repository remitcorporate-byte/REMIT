import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useMemo } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';

import { api, formatDate, formatNaira } from '@/src/api/client';
import { useAuth } from '@/src/auth/auth-provider';
import { Badge, Card, EmptyState, ErrorMessage, PageHeading, Screen } from '@/src/components/ui';
import type { ThemeColors } from '@/src/constants/theme';
import { labelFor } from '@/src/lib/labels';
import { useColors } from '@/src/theme/theme-provider';
import type { PayrollStatus } from '@/src/types/api';

function tone(status: PayrollStatus) {
  if (status === 'COMPLETED') return 'success' as const;
  if (status === 'FAILED' || status === 'CANCELLED') return 'danger' as const;
  if (status === 'PENDING_APPROVAL' || status === 'PROCESSING' || status === 'SCHEDULED' || status === 'DRAFT') {
    return 'warning' as const;
  }
  return 'neutral' as const;
}

export default function PayrollScreen() {
  const { can } = useAuth();
  const colors = useColors();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const payrolls = useQuery({
    queryKey: ['payrolls'],
    queryFn: api.payrolls,
    enabled: can('payroll.read'),
  });

  if (!can('payroll.read')) {
    return (
      <Screen>
        <EmptyState title="No payroll access" description="Ask your workspace owner for payroll access." />
      </Screen>
    );
  }

  return (
    <Screen
      refreshControl={
        <RefreshControl
          colors={[colors.primary]}
          onRefresh={() => payrolls.refetch()}
          refreshing={payrolls.isRefetching}
          tintColor={colors.primary}
        />
      }>
      <View style={styles.header}>
        <PageHeading description="Monitor and inspect every company payroll run." title="Payroll" hideTitle />
        {can('payroll.create') ? (
          <Pressable
            accessibilityLabel="Prepare payroll"
            accessibilityRole="button"
            onPress={() => router.push('/payroll/new')}
            style={styles.add}>
            <MaterialIcons color={colors.onDark} name="add" size={20} />
            <Text style={styles.addText}>Prepare payroll</Text>
          </Pressable>
        ) : null}
      </View>
      <ErrorMessage message={payrolls.error instanceof Error ? payrolls.error.message : null} />
      {payrolls.isLoading ? (
        <ActivityIndicator color={colors.primary} />
      ) : payrolls.error ? null : !payrolls.data?.length ? (
        <EmptyState title="No payrolls yet" description="Prepared and completed payroll runs will appear here." />
      ) : (
        payrolls.data.map((payroll) => (
          <Pressable key={payroll.id} onPress={() => router.push(`/payroll/${payroll.id}`)} style={({ pressed }) => pressed && styles.pressed}>
            <Card style={styles.payroll}>
              <View style={styles.topline}>
                <Badge
                  label={
                    payroll.status === 'PENDING_APPROVAL' && !can('payroll.approve')
                      ? 'Waiting for approval'
                      : labelFor(payroll.status)
                  }
                  tone={tone(payroll.status)}
                />
                <MaterialIcons color={colors.muted} name="chevron-right" size={22} />
              </View>
              <Text style={styles.amount}>{formatNaira(payroll.totalAmount)}</Text>
              <Text style={styles.meta}>
                {payroll.employeeCount} {payroll.employeeCount === 1 ? 'person' : 'people'} · Payday{' '}
                {formatDate(payroll.scheduledDate)}
              </Text>
              {payroll.note ? <Text style={styles.note}>{payroll.note}</Text> : null}
            </Card>
          </Pressable>
        ))
      )}
    </Screen>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    header: { alignItems: 'flex-start', gap: 12 },
    add: {
      alignItems: 'center',
      backgroundColor: colors.primary,
      borderRadius: 12,
      flexDirection: 'row',
      gap: 6,
      minHeight: 46,
      justifyContent: 'center',
      paddingHorizontal: 16,
    },
    addText: { color: colors.onDark, fontSize: 13, fontWeight: '800' },
    payroll: { gap: 8 },
    topline: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between' },
    amount: { color: colors.ink, fontSize: 24, fontWeight: '900', letterSpacing: -0.5 },
    meta: { color: colors.muted, fontSize: 12, fontWeight: '600' },
    note: { color: colors.ink, fontSize: 12 },
    pressed: { opacity: 0.72 },
  });
}
