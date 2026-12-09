import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { api, formatDate, formatNaira } from '@/src/api/client';
import { useAuth } from '@/src/auth/auth-provider';
import {
  AvatarInitials,
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorMessage,
  Field,
  GradientProgressBar,
  HeroGradientCard,
  Screen,
} from '@/src/components/ui';
import type { ThemeColors } from '@/src/constants/theme';
import { confirmAction } from '@/src/lib/confirm';
import { useColors } from '@/src/theme/theme-provider';

export default function PayrollDetailsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { can } = useAuth();
  const colors = useColors();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [approvalRequired, setApprovalRequired] = useState(false);
  const [approvalCode, setApprovalCode] = useState('');
  const queryClient = useQueryClient();
  const payroll = useQuery({
    queryKey: ['payroll', id],
    queryFn: () => api.payroll(id),
    enabled: Boolean(id) && can('payroll.read'),
  });

  const action = useMutation({
    mutationFn: async (name: 'submit' | 'approve' | 'cancel' | 'retry') => {
      if (name === 'submit') return api.submitPayroll(id);
      if (name === 'approve') return api.approvePayroll(id, approvalCode || undefined);
      if (name === 'cancel') return api.cancelPayroll(id);
      return api.retryPayroll(id);
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['payroll', id] }),
        queryClient.invalidateQueries({ queryKey: ['payrolls'] }),
        queryClient.invalidateQueries({ queryKey: ['dashboard'] }),
      ]);
    },
  });

  if (!can('payroll.read')) {
    return (
      <Screen>
        <ErrorMessage message="You do not have permission to view payroll." />
      </Screen>
    );
  }

  const data = payroll.data;
  const progress =
    data?.status === 'COMPLETED'
      ? 1
      : data?.status === 'PROCESSING' || data?.status === 'SCHEDULED'
        ? 0.85
        : data?.status === 'PENDING_APPROVAL'
          ? 0.67
          : 0.33;

  return (
    <Screen>
      <ErrorMessage message={payroll.error instanceof Error ? payroll.error.message : null} />
      {data ? (
        <>
          <HeroGradientCard style={styles.hero}>
            <Badge
              label={data.status}
              tone={
                data.status === 'COMPLETED'
                  ? 'success'
                  : data.status === 'FAILED' || data.status === 'CANCELLED'
                    ? 'danger'
                    : 'warning'
              }
            />
            <Text style={styles.amount}>{formatNaira(data.totalAmount)}</Text>
            <GradientProgressBar progress={progress} />
            <Text style={styles.heroMeta}>
              {data.employeeCount} employees · scheduled {formatDate(data.scheduledDate)}
            </Text>
            {data.note ? <Text style={styles.note}>{data.note}</Text> : null}
            {data.failureReason ? <ErrorMessage message={data.failureReason} /> : null}
          </HeroGradientCard>

          <View style={styles.actions}>
            {data.status === 'DRAFT' && can('payroll.submit') ? (
              <Button loading={action.isPending} onPress={() => action.mutate('submit')} title="Submit for approval" />
            ) : null}
            {data.status === 'PENDING_APPROVAL' && can('payroll.approve') ? (
              approvalRequired ? (
                <>
                  <Field keyboardType="number-pad" label="Approval code" onChangeText={setApprovalCode} value={approvalCode} />
                  <Button
                    disabled={approvalCode.length !== 6}
                    loading={action.isPending}
                    onPress={() => action.mutate('approve')}
                    title="Confirm approval"
                  />
                </>
              ) : (
                <Button
                  loading={action.isPending}
                  onPress={async () => {
                    if (
                      !(await confirmAction({
                        title: 'Approve payroll?',
                        message: 'This schedules the payment run and reserves the funds from your wallet.',
                        confirmText: 'Approve',
                      }))
                    )
                      return;
                    const result = await api.approvalCode(id);
                    if (result.required) setApprovalRequired(true);
                    else action.mutate('approve');
                  }}
                  title="Approve & release payroll"
                />
              )
            ) : null}
            {data.status === 'FAILED' && can('payroll.retry') ? (
              <Button
                loading={action.isPending}
                onPress={async () => {
                  if (
                    await confirmAction({
                      title: 'Retry failed payments?',
                      message: 'The failed employee payments will be attempted again.',
                      confirmText: 'Retry',
                    })
                  )
                    action.mutate('retry');
                }}
                title="Retry failed payments"
              />
            ) : null}
            {['DRAFT', 'PENDING_APPROVAL', 'SCHEDULED'].includes(data.status) && can('payroll.cancel') ? (
              <Button
                loading={action.isPending}
                onPress={async () => {
                  if (
                    await confirmAction({
                      title: 'Cancel payroll?',
                      message: 'This cannot be undone.',
                      confirmText: 'Cancel payroll',
                      cancelText: 'Keep payroll',
                      destructive: true,
                    })
                  )
                    action.mutate('cancel');
                }}
                title="Cancel payroll"
                variant="danger"
              />
            ) : null}
          </View>
          <ErrorMessage message={action.error instanceof Error ? action.error.message : null} />

          <Text style={styles.sectionTitle}>Payment recipients</Text>
          {!data.payrollEmployees?.length ? (
            <EmptyState title="Recipient details unavailable" description="Pull to refresh after the draft has been created." />
          ) : (
            data.payrollEmployees.map((item) => (
              <Card key={item.id} style={styles.employee}>
                <AvatarInitials initials={`${item.employee.firstName[0] || ''}${item.employee.lastName[0] || ''}`} tone="mint" />
                <View style={styles.employeeCopy}>
                  <Text style={styles.employeeName}>
                    {item.employee.firstName} {item.employee.lastName}
                  </Text>
                  <Text style={styles.meta}>
                    {formatNaira(item.amount)} · {item.employee.bankName} ••••{item.employee.accountNumberLast4 || '••••'}
                  </Text>
                </View>
                <Badge
                  label={item.status}
                  tone={item.status === 'SUCCESS' ? 'success' : item.status === 'FAILED' ? 'danger' : 'warning'}
                />
              </Card>
            ))
          )}
        </>
      ) : null}
    </Screen>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    hero: { gap: 12 },
    amount: { color: '#FFFFFF', fontSize: 34, fontWeight: '900', letterSpacing: -1 },
    heroMeta: { color: colors.onDarkMuted, fontSize: 12, fontWeight: '600' },
    meta: { color: colors.muted, fontSize: 12 },
    note: { color: '#E2EEFF', fontSize: 13, lineHeight: 19, marginTop: 2 },
    actions: { gap: 10 },
    sectionTitle: { color: colors.ink, fontSize: 17, fontWeight: '800', letterSpacing: -0.3 },
    employee: { alignItems: 'center', flexDirection: 'row', gap: 12, padding: 14 },
    employeeCopy: { flex: 1, gap: 3 },
    employeeName: { color: colors.ink, fontSize: 14, fontWeight: '800' },
  });
}
