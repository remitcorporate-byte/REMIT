import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { useMemo } from 'react';
import { ActivityIndicator, StyleSheet, Text } from 'react-native';

import { api, formatDateTime, formatNaira } from '@/src/api/client';
import { useAuth } from '@/src/auth/auth-provider';
import { transactionTone } from '@/src/components/transaction-row';
import { Badge, Card, ErrorMessage, HeroGradientCard, Screen } from '@/src/components/ui';
import type { ThemeColors } from '@/src/constants/theme';
import { labelFor } from '@/src/lib/labels';
import { useColors } from '@/src/theme/theme-provider';

export default function TransactionDetailsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user, can } = useAuth();
  const colors = useColors();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const query = useQuery({ queryKey: ['transaction', id], queryFn: () => api.transaction(id), enabled: Boolean(user) && Boolean(id) && can('transaction.read') });

  if (!can('transaction.read')) return <Screen><ErrorMessage message="You do not have permission to view transactions." /></Screen>;
  if (query.isLoading) return <Screen><ActivityIndicator color={colors.primary} /></Screen>;
  const data = query.data;
  if (!data) return <Screen><ErrorMessage message={query.error instanceof Error ? query.error.message : 'Transaction not found'} /></Screen>;

  return (
    <Screen>
      <HeroGradientCard style={styles.hero}>
        <Badge label={labelFor(data.status)} tone={transactionTone(data.status)} />
        <Text style={styles.amount}>{formatNaira(data.amount)}</Text>
        <Text style={styles.type}>{labelFor(data.type)}</Text>
      </HeroGradientCard>
      <Card style={styles.section}>
        <Info label="Date and time" styles={styles} value={formatDateTime(data.createdAt)} />
        {data.type === 'PAYROLL_DEBIT' || data.type === 'REFUND' ? (
          <Info label="Employee" styles={styles} value={data.employee ? `${data.employee.firstName} ${data.employee.lastName}` : 'Not linked'} />
        ) : (
          <Info label="Source" styles={styles} value={data.type === 'DEPOSIT' ? 'Wallet funding' : 'Company wallet'} />
        )}
        <Info label="Description" styles={styles} value={data.description || 'No description'} />
        <Text style={styles.label}>Paystack reference</Text>
        <Text selectable style={styles.reference}>{data.paystackReference || 'Not available'}</Text>
      </Card>
    </Screen>
  );
}

function Info({ label, value, styles }: { label: string; value: string; styles: ReturnType<typeof createStyles> }) {
  return (
    <Card style={styles.info}>
      <Text style={styles.label}>{label}</Text>
      <Text style={styles.value}>{value}</Text>
    </Card>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    hero: { alignItems: 'center', gap: 8 },
    amount: { color: '#FFFFFF', fontSize: 34, fontWeight: '900', letterSpacing: -1 },
    type: { color: colors.onDarkMuted, fontSize: 13, fontWeight: '600', textTransform: 'capitalize' },
    section: { gap: 10 },
    info: { flexDirection: 'row', justifyContent: 'space-between', padding: 12 },
    label: { color: colors.muted, fontSize: 13 },
    value: { color: colors.ink, flex: 1, fontSize: 14, fontWeight: '800', textAlign: 'right' },
    reference: { color: colors.ink, fontSize: 14, fontWeight: '800' },
  });
}
