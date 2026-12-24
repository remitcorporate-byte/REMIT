import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';

import { api, formatDate, formatNaira } from '@/src/api/client';
import { useAuth } from '@/src/auth/auth-provider';
import { Badge, Button, Card, EmptyState, ErrorMessage, Screen, SkeletonCard } from '@/src/components/ui';
import type { ThemeColors } from '@/src/constants/theme';
import { pollDeposit } from '@/src/lib/deposit-verification';
import { planAction, planName, PLANS, planSummary, termName } from '@/src/lib/plans';
import { useColors } from '@/src/theme/theme-provider';
import type { Plan } from '@/src/types/api';

const PLAN_KEY = ['plan'] as const;

export default function PlanScreen() {
  const { can, refreshUser } = useAuth();
  const router = useRouter();
  const queryClient = useQueryClient();
  const colors = useColors();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [months, setMonths] = useState(1);
  const [checking, setChecking] = useState(false);
  const [message, setMessage] = useState<{ text: string; good: boolean } | null>(null);
  const pendingReference = useRef<string | null>(null);
  const inFlight = useRef(false);

  const plan = useQuery({ queryKey: PLAN_KEY, queryFn: api.plan, enabled: can('company.manage') });
  const data = plan.data;
  const offer = data?.offers.find((item) => item.months === months);

  const checkPayment = useCallback(async () => {
    const reference = pendingReference.current;
    if (!reference || inFlight.current) return;
    inFlight.current = true;
    setChecking(true);
    try {
      const outcome = await pollDeposit(reference, api.verifyPlanPayment);
      if (outcome !== 'processing') pendingReference.current = null;
      setMessage({
        good: outcome === 'confirmed',
        text: outcome === 'confirmed'
          ? 'Payment received. Your plan is on.'
          : outcome === 'failed'
            ? 'This payment was not completed. Your plan has not changed.'
            : 'Paystack is still confirming this payment. Your plan will turn on by itself shortly.',
      });
      await Promise.all([queryClient.invalidateQueries({ queryKey: PLAN_KEY }), refreshUser()]);
    } finally {
      inFlight.current = false;
      setChecking(false);
    }
  }, [queryClient, refreshUser]);

  // Some banks open their own app, so check again whenever this one comes back.
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void checkPayment();
    });
    return () => subscription.remove();
  }, [checkPayment]);

  const pay = useMutation({
    mutationFn: api.payForPlan,
    onSuccess: async ({ authorizationUrl, reference }) => {
      setMessage(null);
      pendingReference.current = reference;
      try {
        await WebBrowser.openAuthSessionAsync(authorizationUrl, 'paymeo://plan');
      } finally {
        await checkPayment();
      }
    },
    // The price may have changed, so show the new one.
    onError: () => queryClient.invalidateQueries({ queryKey: PLAN_KEY }),
  });

  if (!can('company.manage')) {
    return (
      <Screen>
        <EmptyState description="Only the company owner can see and pay for the plan." title="Ask the company owner" />
      </Screen>
    );
  }

  const summary = data ? planSummary(data, formatDate) : null;
  const paying = (id: Plan) => pay.variables?.plan === id && (pay.isPending || checking);

  return (
    <Screen
      refreshControl={
        <RefreshControl colors={[colors.primary]} onRefresh={() => void Promise.all([plan.refetch(), refreshUser()])} refreshing={plan.isRefetching} tintColor={colors.primary} />
      }>
      <ErrorMessage message={plan.error instanceof Error ? plan.error.message : null} />
      {plan.isLoading ? (
        <>
          <SkeletonCard lines={1} />
          <SkeletonCard lines={5} />
        </>
      ) : null}
      {message ? <Text accessibilityLiveRegion="polite" style={[styles.message, message.good ? styles.good : styles.waiting]}>{message.text}</Text> : null}
      {summary ? (
        <Card style={[styles.summary, summary.warning && styles.summaryWarning]}>
          <Text style={styles.summaryTitle}>{summary.title}</Text>
          <Text style={styles.copy}>{summary.text}</Text>
        </Card>
      ) : null}

      {data && offer && data.status !== 'OPEN' ? (
        <View style={styles.block}>
          <Text style={styles.sectionTitle}>How long do you want to pay for?</Text>
          <View accessibilityRole="radiogroup" style={styles.terms}>
            {data.offers.map((item) => {
              const active = item.months === months;
              return (
                <Pressable
                  accessibilityRole="radio"
                  accessibilityState={{ checked: active }}
                  key={item.months}
                  onPress={() => setMonths(item.months)}
                  style={[styles.term, active && styles.termActive]}>
                  <Text style={[styles.termText, active && styles.termTextActive]}>{termName(item.months)}</Text>
                  {item.percent ? <Text style={styles.save}>Save {item.percent}%</Text> : null}
                </Pressable>
              );
            })}
          </View>
        </View>
      ) : null}

      {data
        ? PLANS.map((item) => {
            const current = data.plan === item.id && data.status !== 'UNPAID';
            const saving = offer && data.tier ? data.tier[item.id] * months - offer[item.id] : 0;
            const action = planAction(item.id, months, data, formatDate);
            return (
              <Card key={item.id} style={[styles.plan, current && styles.planCurrent]}>
                <View style={styles.planHeader}>
                  <Text style={styles.planName}>{item.name}</Text>
                  {current ? <Badge label="Your plan" tone="success" /> : null}
                </View>
                <Text style={styles.copy}>{item.summary}</Text>
                <View>
                  <Text style={styles.price}>{offer ? formatNaira(offer[item.id]) : 'Price agreed with you'}</Text>
                  {offer ? (
                    <Text style={styles.copy}>
                      {months === 1 ? 'a month' : `for ${termName(months)}`}, for your {data.employees} {data.employees === 1 ? 'employee' : 'employees'}
                    </Text>
                  ) : null}
                  {saving > 0 ? <Text style={styles.save}>You save {formatNaira(saving)}</Text> : null}
                </View>
                <View style={styles.features}>
                  {item.features.map((feature) => (
                    <Feature color={colors.success} icon="check" key={feature} styles={styles} text={feature} />
                  ))}
                </View>
                {item.soon ? (
                  <View style={styles.features}>
                    <Text style={styles.soon}>Coming soon</Text>
                    {item.soon.map((feature) => (
                      <Feature color={colors.muted} icon="schedule" key={feature} styles={styles} text={feature} />
                    ))}
                  </View>
                ) : null}
                {data.status === 'OPEN' ? null : offer ? (
                  <>
                    <ErrorMessage message={pay.variables?.plan === item.id && pay.error instanceof Error ? pay.error.message : null} />
                    {action.button ? (
                      <Button
                        disabled={pay.isPending || checking}
                        loading={paying(item.id)}
                        onPress={() => pay.mutate({ plan: item.id, months, amount: offer[item.id] })}
                        title={`${action.button} · ${formatNaira(offer[item.id])}`}
                        variant={item.id === 'PLUS' || current ? 'primary' : 'secondary'}
                      />
                    ) : null}
                    <Text style={styles.note}>{action.note}</Text>
                  </>
                ) : item.id === 'PLUS' ? (
                  <Button onPress={() => router.push('/support')} title="Talk to us about your price" />
                ) : null}
              </Card>
            );
          })
        : null}

      {data ? (
        <Card style={styles.block}>
          <Text style={styles.sectionTitle}>Prices by company size</Text>
          <Text style={styles.note}>We use the number of active employees you have on the day you pay. Paying for several months at once keeps that price until they end.</Text>
          <View style={styles.row}>
            <Text style={[styles.cell, styles.head]}>Employees</Text>
            <Text style={[styles.cell, styles.head, styles.amount]}>Starter</Text>
            <Text style={[styles.cell, styles.head, styles.amount]}>Plus</Text>
          </View>
          {data.tiers.map((tier) => {
            const yours = tier.from === data.tier?.from;
            return (
              <View key={tier.from} style={[styles.row, yours && styles.rowYours]}>
                <Text style={[styles.cell, yours && styles.bold]}>{tier.from} to {tier.to}</Text>
                <Text style={[styles.cell, styles.amount, yours && styles.bold]}>{formatNaira(tier.STARTER)}</Text>
                <Text style={[styles.cell, styles.amount, yours && styles.bold]}>{formatNaira(tier.PLUS)}</Text>
              </View>
            );
          })}
          <Text style={styles.note}>Prices are for one month. For more than 100 employees, we agree a price with you.</Text>
        </Card>
      ) : null}

      {data?.payments.length ? (
        <Card style={styles.block}>
          <Text style={styles.sectionTitle}>Plan payments</Text>
          {data.payments.map((payment) => (
            <View key={payment.id} style={styles.payment}>
              <View style={styles.paymentCopy}>
                <Text style={styles.bold}>{planName(payment.plan)}, {termName(payment.months)}</Text>
                <Text style={styles.note}>{formatDate(payment.periodStart)} to {formatDate(payment.periodEnd)}</Text>
              </View>
              <Text style={styles.bold}>{formatNaira(payment.amount)}</Text>
            </View>
          ))}
        </Card>
      ) : null}
    </Screen>
  );
}

function Feature({ icon, color, text, styles }: { icon: 'check' | 'schedule'; color: string; text: string; styles: ReturnType<typeof createStyles> }) {
  return (
    <View style={styles.feature}>
      <MaterialIcons color={color} name={icon} size={18} />
      <Text style={styles.featureText}>{text}</Text>
    </View>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    block: { gap: 12 },
    message: { borderRadius: 12, fontSize: 14, fontWeight: '700', lineHeight: 20, padding: 14 },
    good: { backgroundColor: colors.successSoft, color: colors.success },
    waiting: { backgroundColor: colors.warningSoft, color: colors.warning },
    summary: { backgroundColor: colors.primarySoft, borderColor: colors.primaryLine, gap: 5 },
    summaryWarning: { backgroundColor: colors.warningSoft, borderColor: colors.warningLine },
    summaryTitle: { color: colors.ink, fontSize: 16, fontWeight: '800' },
    copy: { color: colors.muted, fontSize: 14, lineHeight: 20 },
    note: { color: colors.muted, fontSize: 12, lineHeight: 18 },
    sectionTitle: { color: colors.ink, fontSize: 17, fontWeight: '800' },
    terms: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
    term: {
      backgroundColor: colors.surface,
      borderColor: colors.line,
      borderRadius: 12,
      borderWidth: 1.5,
      flexBasis: '45%',
      flexGrow: 1,
      gap: 2,
      justifyContent: 'center',
      minHeight: 60,
      paddingHorizontal: 14,
      paddingVertical: 10,
    },
    termActive: { backgroundColor: colors.primarySoft, borderColor: colors.primary },
    termText: { color: colors.ink, fontSize: 15, fontWeight: '800' },
    termTextActive: { color: colors.primary },
    save: { color: colors.success, fontSize: 13, fontWeight: '700' },
    plan: { gap: 14, padding: 20 },
    planCurrent: { borderColor: colors.primary, borderWidth: 1.5 },
    planHeader: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between' },
    planName: { color: colors.ink, fontSize: 20, fontWeight: '800' },
    price: { color: colors.ink, fontSize: 32, fontWeight: '900', letterSpacing: -0.9 },
    features: { gap: 9 },
    feature: { flexDirection: 'row', gap: 10 },
    featureText: { color: colors.ink, flex: 1, fontSize: 14, lineHeight: 20 },
    soon: { color: colors.ink, fontSize: 14, fontWeight: '800' },
    row: { borderRadius: 8, flexDirection: 'row', paddingHorizontal: 8, paddingVertical: 8 },
    rowYours: { backgroundColor: colors.primarySoft },
    cell: { color: colors.ink, flex: 1, fontSize: 14 },
    head: { color: colors.muted, fontSize: 12, fontWeight: '700' },
    amount: { textAlign: 'right' },
    bold: { color: colors.ink, fontSize: 14, fontWeight: '800' },
    payment: { alignItems: 'center', flexDirection: 'row', gap: 12, justifyContent: 'space-between' },
    paymentCopy: { flex: 1, gap: 2 },
  });
}
