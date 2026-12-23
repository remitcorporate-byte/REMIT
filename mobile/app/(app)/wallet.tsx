import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useFocusEffect, useRouter } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';

import { api, dayBucketLabel, formatNaira } from '@/src/api/client';
import { useAuth } from '@/src/auth/auth-provider';
import { TransactionRow } from '@/src/components/transaction-row';
import { Button, Card, EmptyState, ErrorMessage, Field, HeroGradientCard, Screen } from '@/src/components/ui';
import type { ThemeColors } from '@/src/constants/theme';
import { confirmAction } from '@/src/lib/confirm';
import { type DepositOutcome, pollDeposit } from '@/src/lib/deposit-verification';
import { useColors } from '@/src/theme/theme-provider';

const PRESET_AMOUNTS = [
  { label: '₦500k', value: '500000' },
  { label: '₦1M', value: '1000000' },
  { label: '₦5M', value: '5000000' },
];

export default function WalletScreen() {
  const { can } = useAuth();
  const router = useRouter();
  const queryClient = useQueryClient();
  const colors = useColors();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [amount, setAmount] = useState('');
  const [message, setMessage] = useState('');
  const [paymentOutcome, setPaymentOutcome] = useState<DepositOutcome | null>(null);
  const pendingReference = useRef<string | null>(null);
  const verification = useRef<Promise<void> | null>(null);

  const wallet = useQuery({ queryKey: ['wallet'], queryFn: api.wallet, enabled: can('wallet.read') });
  const transactions = useQuery({
    queryKey: ['transactions'],
    queryFn: api.transactions,
    enabled: can('transaction.read'),
  });

  const refresh = useCallback(async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['wallet'] }),
      queryClient.invalidateQueries({ queryKey: ['transactions'] }),
      queryClient.invalidateQueries({ queryKey: ['dashboard'] }),
      queryClient.invalidateQueries({ queryKey: ['notifications'] }),
    ]);
  }, [queryClient]);

  const verifyPending = useCallback(() => {
    if (!pendingReference.current || verification.current) return verification.current;
    const reference = pendingReference.current;
    const task = (async () => {
      try {
        const outcome = await pollDeposit(reference, api.verifyDeposit);
        setPaymentOutcome(outcome);
        setMessage(
          outcome === 'confirmed'
            ? 'Payment confirmed, wallet updated'
            : outcome === 'failed'
              ? 'Payment was not completed'
              : 'Payment is still processing, we will update your wallet shortly',
        );
        if (outcome !== 'processing' && pendingReference.current === reference) pendingReference.current = null;
      } finally {
        try {
          await refresh();
        } finally {
          verification.current = null;
        }
      }
    })();
    verification.current = task;
    return task;
  }, [refresh]);

  useFocusEffect(
    useCallback(() => {
      void refresh();
      void verifyPending();
    }, [refresh, verifyPending]),
  );

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        void refresh();
        void verifyPending();
      }
    });
    return () => subscription.remove();
  }, [refresh, verifyPending]);

  const deposit = useMutation({
    mutationFn: api.deposit,
    onSuccess: async ({ authorizationUrl, reference }) => {
      setAmount('');
      setMessage('');
      setPaymentOutcome(null);
      pendingReference.current = reference;
      try {
        await WebBrowser.openAuthSessionAsync(authorizationUrl, 'paymeo://wallet');
      } finally {
        await verifyPending();
      }
    },
  });

  if (!can('wallet.read')) {
    return (
      <Screen>
        <EmptyState title="No wallet access" description="Ask your administrator for wallet access." />
      </Screen>
    );
  }

  const amountInNaira = Number(amount.replaceAll(',', ''));

  return (
    <Screen
      refreshControl={
        <RefreshControl
          colors={[colors.primary]}
          onRefresh={async () => {
            await Promise.all([wallet.refetch(), transactions.refetch()]);
          }}
          refreshing={wallet.isRefetching || transactions.isRefetching}
          tintColor={colors.primary}
        />
      }>
      {/* Signature Virtual Treasury Card */}
      <HeroGradientCard style={styles.heroCard}>
        <Text style={styles.balanceLabel}>Available to spend</Text>
        <Text style={styles.balance}>{wallet.data ? formatNaira(wallet.data.availableBalance) : 'Loading...'}</Text>
        <View style={styles.balanceRow}>
          <View style={styles.metaPill}>
            <Text style={styles.metaLabel}>Balance</Text>
            <Text style={styles.metaValue}>{wallet.data ? formatNaira(wallet.data.balance) : '₦0'}</Text>
          </View>
          <View style={styles.metaPill}>
            <Text style={styles.metaLabel}>Reserved</Text>
            <Text style={styles.metaValue}>{wallet.data ? formatNaira(wallet.data.reservedBalance) : '₦0'}</Text>
          </View>
        </View>
      </HeroGradientCard>

      <ErrorMessage message={wallet.error instanceof Error ? wallet.error.message : null} />

      {/* Quick Fund Card with 1-Tap Preset Chips */}
      {can('wallet.fund') ? (
        <Card style={styles.fund}>
          <Text style={styles.sectionTitle}>Quick fund</Text>
          <View style={styles.presets}>
            {PRESET_AMOUNTS.map((preset) => {
              const active = amount.replaceAll(',', '') === preset.value;
              return (
                <Pressable
                  key={preset.value}
                  accessibilityRole="button"
                  onPress={() => setAmount(preset.value)}
                  style={[styles.presetChip, active && styles.presetChipActive]}>
                  <Text style={[styles.presetText, active && styles.presetTextActive]}>{preset.label}</Text>
                </Pressable>
              );
            })}
          </View>
          <Field
            keyboardType="numeric"
            label="Custom amount (NGN)"
            onChangeText={setAmount}
            placeholder="e.g. 500,000"
            value={amount}
          />
          <ErrorMessage message={deposit.error instanceof Error ? deposit.error.message : null} />
          {message ? (
            <Text
              style={[
                styles.paymentMessage,
                paymentOutcome === 'confirmed' ? styles.confirmed : paymentOutcome === 'failed' ? styles.failed : styles.processing,
              ]}>
              {message}
            </Text>
          ) : null}
          <Button
            disabled={!Number.isFinite(amountInNaira) || amountInNaira <= 0}
            loading={deposit.isPending}
            onPress={async () => {
              const kobo = Math.round(amountInNaira * 100);
              if (
                await confirmAction({
                  title: 'Confirm wallet funding',
                  message: `Continue to payment for ${formatNaira(kobo)}?`,
                  confirmText: 'Continue',
                })
              ) {
                deposit.mutate(kobo);
              }
            }}
            title="Fund via Paystack →"
          />
        </Card>
      ) : null}

      {/* Recent Wallet Ledger */}
      {can('transaction.read') ? (
        <View style={styles.transactions}>
          <View style={styles.sectionRow}>
            <Text style={styles.sectionTitle}>Recent activity</Text>
            <Pressable accessibilityRole="link" onPress={() => router.push('/transactions')} style={styles.linkAction}>
              <Text style={styles.link}>See all</Text>
            </Pressable>
          </View>
          {!transactions.data?.length ? (
            <EmptyState title="No wallet activity" description="Deposits and payroll debits will appear here." />
          ) : (
            (['Today', 'Yesterday', 'Earlier'] as const).map((bucket) => {
              const rows = transactions.data.slice(0, 8).filter((t) => dayBucketLabel(t.createdAt) === bucket);
              if (!rows.length) return null;
              return (
                <View key={bucket} style={{ gap: 8 }}>
                  <Text style={styles.bucketLabel}>{bucket}</Text>
                  {rows.map((transaction) => (
                    <TransactionRow key={transaction.id} transaction={transaction} />
                  ))}
                </View>
              );
            })
          )}
        </View>
      ) : null}
    </Screen>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    heroCard: { padding: 24 },
    balanceLabel: { color: colors.onDarkMuted, fontSize: 13, fontWeight: '600' },
    balance: { color: '#FFFFFF', fontSize: 34, fontWeight: '900', letterSpacing: -1.1 },
    balanceRow: { flexDirection: 'row', gap: 10, marginTop: 8 },
    metaPill: {
      backgroundColor: 'rgba(255,255,255,0.12)',
      borderColor: 'rgba(255,255,255,0.18)',
      borderRadius: 12,
      borderWidth: 1,
      flex: 1,
      gap: 2,
      paddingHorizontal: 12,
      paddingVertical: 8,
    },
    metaLabel: { color: colors.onDarkFaint, fontSize: 11, fontWeight: '600' },
    metaValue: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' },
    fund: { gap: 14 },
    presets: { flexDirection: 'row', gap: 8 },
    presetChip: {
      alignItems: 'center',
      backgroundColor: colors.surfaceWarm,
      borderColor: colors.line,
      borderRadius: 999,
      borderWidth: 1,
      flex: 1,
      paddingVertical: 10,
    },
    presetChipActive: { backgroundColor: colors.primarySoft, borderColor: colors.primary },
    presetText: { color: colors.ink, fontSize: 13, fontWeight: '800' },
    presetTextActive: { color: colors.primary },
    sectionTitle: { color: colors.ink, fontSize: 17, fontWeight: '800', letterSpacing: -0.3 },
    bucketLabel: { color: colors.muted, fontSize: 12, fontWeight: '800', letterSpacing: 0.4, marginTop: 4, textTransform: 'uppercase' },
    transactions: { gap: 10 },
    sectionRow: { alignItems: 'center', flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 8 },
    linkAction: { justifyContent: 'center', minHeight: 36 },
    link: { color: colors.primary, fontSize: 13, fontWeight: '800' },
    paymentMessage: { fontSize: 13, fontWeight: '600', lineHeight: 20 },
    confirmed: { color: colors.success },
    failed: { color: colors.danger },
    processing: { color: colors.warning },
  });
}
