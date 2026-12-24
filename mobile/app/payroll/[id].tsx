import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { api, formatDate, formatNaira, formatNairaExact } from '@/src/api/client';
import { useAuth } from '@/src/auth/auth-provider';
import {
  AvatarInitials,
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorMessage,
  Field,
  HeroGradientCard,
  Screen,
} from '@/src/components/ui';
import type { ThemeColors } from '@/src/constants/theme';
import { confirmAction } from '@/src/lib/confirm';
import { getApprovalBlocker, labelFor } from '@/src/lib/labels';
import { useColors } from '@/src/theme/theme-provider';

export default function PayrollDetailsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user, can } = useAuth();
  const colors = useColors();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [approvalRequired, setApprovalRequired] = useState(false);
  const [approvalCode, setApprovalCode] = useState('');
  const [codeError, setCodeError] = useState<string | null>(null);
  const queryClient = useQueryClient();

  const payroll = useQuery({
    queryKey: ['payroll', id],
    queryFn: () => api.payroll(id),
    enabled: Boolean(id) && can('payroll.read'),
  });
  const team = useQuery({
    queryKey: ['team'],
    queryFn: api.team,
    enabled: Boolean(id) && can('team.read'),
  });
  const wallet = useQuery({
    queryKey: ['wallet'],
    queryFn: api.wallet,
    enabled: Boolean(id) && can('wallet.read'),
  });

  const action = useMutation({
    mutationFn: async (name: 'submit' | 'approve' | 'cancel' | 'retry') => {
      if (name === 'submit') return api.submitPayroll(id);
      if (name === 'approve') return api.approvePayroll(id, approvalCode.trim() || undefined);
      if (name === 'cancel') return api.cancelPayroll(id);
      return api.retryPayroll(id);
    },
    onSuccess: async () => {
      setApprovalRequired(false);
      setApprovalCode('');
      setCodeError(null);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['payroll', id] }),
        queryClient.invalidateQueries({ queryKey: ['payrolls'] }),
        queryClient.invalidateQueries({ queryKey: ['dashboard'] }),
        queryClient.invalidateQueries({ queryKey: ['wallet'] }),
      ]);
    },
  });

  const data = payroll.data;
  const approvalBlocker = useMemo(() => {
    if (!data || data.status !== 'PENDING_APPROVAL') return null;
    return getApprovalBlocker(data, user, team.data);
  }, [data, user, team.data]);

  if (!can('payroll.read')) {
    return (
      <Screen>
        <ErrorMessage message="You do not have permission to view payroll." />
      </Screen>
    );
  }

  const available = wallet.data?.availableBalance ?? null;
  const shortfall = data && available !== null ? Math.max(0, data.totalDebit - available) : 0;

  return (
    <Screen>
      <ErrorMessage message={payroll.error instanceof Error ? payroll.error.message : null} />
      {data ? (
        <>
          <HeroGradientCard style={styles.hero}>
            <Badge
              label={labelFor(data.status)}
              tone={
                data.status === 'COMPLETED'
                  ? 'success'
                  : data.status === 'FAILED' || data.status === 'CANCELLED'
                    ? 'danger'
                    : 'warning'
              }
            />
            <Text style={styles.amount}>{formatNaira(data.totalDebit)}</Text>
            {data.serviceFee > 0 ? (
              <Text style={styles.heroMeta}>
                {formatNaira(data.totalAmount)} take-home pay + {formatNaira(data.serviceFee)} fee
              </Text>
            ) : null}
            <Text style={styles.heroMeta}>
              {data.employeeCount} {data.employeeCount === 1 ? 'person' : 'people'} · Payday{' '}
              {formatDate(data.scheduledDate)}
            </Text>
            {data.createdBy ? (
              <Text style={styles.heroMeta}>
                Prepared by {data.createdBy.firstName} {data.createdBy.lastName}
              </Text>
            ) : null}
            {data.note ? <Text style={styles.note}>{data.note}</Text> : null}
            {data.failureReason ? <ErrorMessage message={data.failureReason} /> : null}
          </HeroGradientCard>

          {data.status === 'PENDING_APPROVAL' && available !== null ? (
            <Card style={styles.coverageCard}>
              <Text style={styles.coverageLabel}>Available wallet balance: {formatNaira(available)}</Text>
              <Badge
                label={shortfall === 0 ? 'Wallet covers this run' : `Shortfall of ${formatNaira(shortfall)}`}
                tone={shortfall === 0 ? 'success' : 'danger'}
              />
            </Card>
          ) : null}

          {data.deductions && data.deductions.paye + data.deductions.employeePension > 0 ? (
            <Card style={styles.noticeCard}>
              <Text style={styles.noticeTitle}>Tax and pension for this run</Text>
              <Text style={styles.meta}>PAYE: {formatNairaExact(data.deductions.paye)}, due by the 10th of next month.</Text>
              <Text style={styles.meta}>
                Pension: {formatNairaExact(data.deductions.employeePension + data.deductions.employerPension)}, due within 7 working days.
              </Text>
              <Text style={styles.meta}>Your company pays these directly. Download the schedules on the Paymeo website.</Text>
            </Card>
          ) : null}

          {approvalBlocker ? (
            <Card style={styles.noticeCard}>
              <Text style={styles.noticeTitle}>{approvalBlocker}</Text>
              <Text style={styles.meta}>
                You prepared this payroll run, so another authorized approver must release it.
              </Text>
            </Card>
          ) : null}

          {data.status === 'PENDING_APPROVAL' && !can('payroll.approve') ? (
            <Card style={styles.noticeCard}>
              <Text style={styles.noticeTitle}>Waiting for approval</Text>
              <Text style={styles.meta}>An Admin or Owner must review and approve this run before funds are reserved.</Text>
            </Card>
          ) : null}

          <View style={styles.actions}>
            {data.status === 'DRAFT' && can('payroll.submit') ? (
              <Button loading={action.isPending} onPress={() => action.mutate('submit')} title="Submit for approval" />
            ) : null}
            {data.status === 'PENDING_APPROVAL' && can('payroll.approve') && !approvalBlocker ? (
              approvalRequired ? (
                <>
                  <Field
                    keyboardType="number-pad"
                    label="6-digit approval code"
                    maxLength={6}
                    onChangeText={(val) => {
                      setApprovalCode(val);
                      setCodeError(null);
                    }}
                    value={approvalCode}
                  />
                  <ErrorMessage message={codeError} />
                  <Button
                    disabled={approvalCode.trim().length !== 6}
                    loading={action.isPending}
                    onPress={() => {
                      if (!/^\d{6}$/.test(approvalCode.trim())) {
                        setCodeError('Enter the 6-digit approval code sent to your email.');
                        return;
                      }
                      action.mutate('approve');
                    }}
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
                        message: 'This reserves wallet funds and schedules transfers for release.',
                        confirmText: 'Approve',
                      }))
                    )
                      return;
                    try {
                      setCodeError(null);
                      const result = await api.approvalCode(id);
                      if (result.required) setApprovalRequired(true);
                      else action.mutate('approve');
                    } catch (err) {
                      setCodeError(err instanceof Error ? err.message : 'Could not start payroll approval');
                    }
                  }}
                  title="Approve payroll"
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
                      message: 'The failed employee transfers will be attempted again.',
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
                      message: 'Reserved funds will be released. This cannot be undone.',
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
                    {formatNaira(item.amount)} · {item.employee.bankName} ****{item.employee.accountNumberLast4 || '****'}
                  </Text>
                </View>
                <Badge
                  label={labelFor(item.status)}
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
    hero: { gap: 10 },
    amount: { color: '#FFFFFF', fontSize: 34, fontWeight: '900', letterSpacing: -1 },
    heroMeta: { color: colors.onDarkMuted, fontSize: 12, fontWeight: '600' },
    meta: { color: colors.muted, fontSize: 12 },
    note: { color: '#E2EEFF', fontSize: 13, lineHeight: 19, marginTop: 2 },
    coverageCard: { alignItems: 'center', flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 8, padding: 14 },
    coverageLabel: { color: colors.ink, fontSize: 13, fontWeight: '700' },
    noticeCard: { gap: 4, padding: 14 },
    noticeTitle: { color: colors.ink, fontSize: 14, fontWeight: '800' },
    actions: { gap: 10 },
    sectionTitle: { color: colors.ink, fontSize: 17, fontWeight: '800', letterSpacing: -0.3 },
    employee: { alignItems: 'center', flexDirection: 'row', gap: 12, padding: 14 },
    employeeCopy: { flex: 1, gap: 3 },
    employeeName: { color: colors.ink, fontSize: 14, fontWeight: '800' },
  });
}
