import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { api, formatDate, formatNaira } from '@/src/api/client';
import { useAuth } from '@/src/auth/auth-provider';
import { DeductionFields, deductionPayload, PayBreakdown, type DeductionForm } from '@/src/components/pay-breakdown';
import { AvatarInitials, Badge, Button, Card, ErrorMessage, Field, Screen } from '@/src/components/ui';
import type { ThemeColors } from '@/src/constants/theme';
import { confirmAction } from '@/src/lib/confirm';
import { labelFor } from '@/src/lib/labels';
import { useColors } from '@/src/theme/theme-provider';

export default function EmployeeDetailsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user, can } = useAuth();
  const colors = useColors();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const queryClient = useQueryClient();
  const employee = useQuery({
    queryKey: ['employee', id],
    queryFn: () => api.employee(id),
    enabled: Boolean(user) && Boolean(id) && can('employee.read'),
  });
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState<Record<string, string>>({});
  const [deductions, setDeductions] = useState<DeductionForm | null>(null);
  const data = employee.data;

  const startEdit = () => {
    if (!data) return;
    setForm({
      firstName: data.firstName,
      lastName: data.lastName,
      email: data.email,
      phone: data.phone || '',
      department: data.department || '',
      position: data.position || '',
      salary: String(data.salary / 100),
      bankName: data.bankName,
      bankCode: data.bankCode,
      accountNumber: data.accountNumber,
      nextPaymentDate: data.nextPaymentDate ? data.nextPaymentDate.slice(0, 10) : '',
    });
    setDeductions({
      payeEnabled: data.payeEnabled,
      pensionEnabled: data.pensionEnabled,
      annualRent: data.annualRent ? String(data.annualRent / 100) : '',
      taxId: data.taxId || '',
      pensionProvider: data.pensionProvider || '',
      pensionPin: data.pensionPin || '',
    });
    setEditing(true);
  };
  const set = (key: string) => (value: string) => setForm((current) => ({ ...current, [key]: value }));
  const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email || '');

  const update = useMutation({
    mutationFn: () =>
      api.updateEmployee(id, {
        firstName: form.firstName,
        lastName: form.lastName,
        email: form.email.trim().toLowerCase(),
        phone: form.phone || null,
        department: form.department || null,
        position: form.position || null,
        salary: Math.round(Number(form.salary) * 100),
        bankName: form.bankName,
        bankCode: form.bankCode,
        accountNumber: form.accountNumber,
        paymentFrequency: data?.paymentFrequency,
        // Unchanged: keep the saved time of day, which this date-only field does not show.
        nextPaymentDate: form.nextPaymentDate && form.nextPaymentDate === data?.nextPaymentDate?.slice(0, 10) ? data.nextPaymentDate : form.nextPaymentDate ? new Date(form.nextPaymentDate + 'T00:00:00.000Z').toISOString() : undefined,
        ...(deductions && deductionPayload(deductions)),
      }),
    onSuccess: async () => {
      setEditing(false);
      await queryClient.invalidateQueries({ queryKey: ['employee', id] });
      await queryClient.invalidateQueries({ queryKey: ['employees'] });
    },
  });

  const toggle = useMutation({
    mutationFn: async () => {
      if (data?.isActive) {
        await api.deactivateEmployee(id);
        return data;
      }
      return api.reactivateEmployee(id);
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['employee', id] });
      await queryClient.invalidateQueries({ queryKey: ['employees'] });
    },
  });

  if (!can('employee.read')) return <Screen><ErrorMessage message="You do not have permission to view employees." /></Screen>;
  if (employee.isLoading) return <Screen><ActivityIndicator color={colors.primary} /></Screen>;
  if (!data) return <Screen><ErrorMessage message={employee.error instanceof Error ? employee.error.message : 'Employee not found'} /></Screen>;

  return (
    <Screen>
      <Card style={styles.hero}>
        <AvatarInitials initials={`${data.firstName[0] || ''}${data.lastName[0] || ''}`} size={54} tone="mint" />
        <View style={styles.copy}>
          <Text style={styles.name}>{data.firstName} {data.lastName}</Text>
          <Text style={styles.muted}>{data.email}</Text>
        </View>
        <Badge label={data.isActive ? 'Active' : 'Inactive'} tone={data.isActive ? 'success' : 'neutral'} />
      </Card>

      {editing ? (
        <Card style={styles.section}>
          <Text style={styles.sectionTitle}>Edit employee</Text>
          <View style={styles.row}>
            <View style={styles.half}><Field label="First name" value={form.firstName || ''} onChangeText={set('firstName')} /></View>
            <View style={styles.half}><Field label="Last name" value={form.lastName || ''} onChangeText={set('lastName')} /></View>
          </View>
          <Field label="Email" keyboardType="email-address" autoCapitalize="none" value={form.email || ''} onChangeText={set('email')} />
          <ErrorMessage message={form.email && !emailValid ? 'Enter a valid email address.' : null} />
          <View style={styles.row}>
            <View style={styles.half}><Field label="Department" value={form.department || ''} onChangeText={set('department')} /></View>
            <View style={styles.half}><Field label="Position" value={form.position || ''} onChangeText={set('position')} /></View>
          </View>
          <Field label="Salary before deductions (NGN)" keyboardType="numeric" value={form.salary || ''} onChangeText={set('salary')} />
          {deductions ? (
            <DeductionFields
              form={deductions}
              onChange={(patch) => setDeductions((current) => current && { ...current, ...patch })}
              paymentFrequency={data.paymentFrequency}
              salary={form.salary || ''}
              saved={data}
            />
          ) : null}
          <Field label="Bank name" value={form.bankName || ''} onChangeText={set('bankName')} />
          <Field label="Bank code" value={form.bankCode || ''} onChangeText={set('bankCode')} />
          <Field label="Account number" keyboardType="numeric" maxLength={10} value={form.accountNumber || ''} onChangeText={set('accountNumber')} />
          <Text style={styles.hint}>Changing bank details triggers server-side re-verification.</Text>
          <ErrorMessage message={update.error instanceof Error ? update.error.message : null} />
          <View style={styles.row}>
            <Button
              disabled={!form.firstName || !form.lastName || !emailValid || Number(form.salary) <= 0 || form.accountNumber?.length !== 10}
              loading={update.isPending}
              onPress={() => update.mutate()}
              title="Save changes"
            />
            <Button onPress={() => setEditing(false)} title="Cancel" variant="secondary" />
          </View>
        </Card>
      ) : (
        <Card style={styles.section}>
          <Text style={styles.sectionTitle}>Employment and payout</Text>
          <Info label="Department" styles={styles} value={data.department || 'Not set'} />
          <Info label="Position" styles={styles} value={data.position || 'Not set'} />
          <PayBreakdown pay={data.pay} />
          <Info label="Frequency" styles={styles} value={labelFor(data.paymentFrequency)} />
          <Info label="Next payment" styles={styles} value={formatDate(data.nextPaymentDate)} />
          <Info label="Bank" styles={styles} value={data.bankName} />
          <Info label="Account" styles={styles} value={'****' + (data.accountNumberLast4 || data.accountNumber?.slice(-4) || '****')} />
          {can('employee.manage') ? (
            <View style={styles.row}>
              <Button onPress={startEdit} title="Edit employee" />
              <Button
                onPress={async () => {
                  const ok = await confirmAction({
                    title: data.isActive ? 'Deactivate employee?' : 'Reactivate employee?',
                    message: data.isActive ? 'They will no longer be included in new payrolls.' : 'They can be included in future payrolls.',
                    confirmText: data.isActive ? 'Deactivate' : 'Reactivate',
                    destructive: data.isActive,
                  });
                  if (ok) toggle.mutate();
                }}
                title={data.isActive ? 'Deactivate' : 'Reactivate'}
                variant={data.isActive ? 'danger' : 'secondary'}
              />
            </View>
          ) : null}
        </Card>
      )}

      <Card style={styles.section}>
        <Text style={styles.sectionTitle}>Recent payments</Text>
        {data.transactions?.filter((item) => item.type === 'PAYROLL_DEBIT' || item.type === 'REFUND').length ? (
          data.transactions
            .filter((item) => item.type === 'PAYROLL_DEBIT' || item.type === 'REFUND')
            .map((item) => (
              <View key={item.id} style={styles.payment}>
                <Text style={styles.name}>{formatNaira(item.amount)}</Text>
                <Text style={styles.muted}>{formatDate(item.createdAt)} · {labelFor(item.status)}</Text>
              </View>
            ))
        ) : (
          <Text style={styles.muted}>No completed or attempted payments recorded yet.</Text>
        )}
      </Card>
    </Screen>
  );
}

function Info({ label, value, styles }: { label: string; value: string; styles: ReturnType<typeof createStyles> }) {
  return (
    <View style={styles.info}>
      <Text style={styles.muted}>{label}</Text>
      <Text style={styles.value}>{value}</Text>
    </View>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    hero: { alignItems: 'center', flexDirection: 'row', gap: 12 },
    copy: { flex: 1, gap: 3 },
    name: { color: colors.ink, fontSize: 16, fontWeight: '900' },
    muted: { color: colors.muted, fontSize: 13 },
    section: { gap: 12 },
    sectionTitle: { color: colors.ink, fontSize: 17, fontWeight: '800' },
    row: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
    half: { flex: 1, minWidth: 110 },
    info: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
    value: { color: colors.ink, flexShrink: 1, fontSize: 14, fontWeight: '800', textAlign: 'right' },
    hint: { color: colors.muted, fontSize: 12 },
    payment: { borderBottomColor: colors.lineSoft, borderBottomWidth: 1, paddingVertical: 8 },
  });
}
