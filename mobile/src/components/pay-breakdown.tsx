import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, Switch, Text, View } from 'react-native';

import { api, formatNairaExact } from '@/src/api/client';
import { useAuth } from '@/src/auth/auth-provider';
import { Button, ErrorMessage, Field } from '@/src/components/ui';
import type { ThemeColors } from '@/src/constants/theme';
import { useColors } from '@/src/theme/theme-provider';
import type { Employee, PayAmounts } from '@/src/types/api';

export type DeductionForm = {
  payeEnabled: boolean;
  pensionEnabled: boolean;
  annualRent: string;
  taxId: string;
  pensionProvider: string;
  pensionPin: string;
};

const toKobo = (naira: string) => Math.round(Number(naira.replaceAll(',', '') || 0) * 100);

/** The deduction fields as the API expects them. */
export const deductionPayload = (form: DeductionForm) => ({
  payeEnabled: form.payeEnabled,
  pensionEnabled: form.pensionEnabled,
  annualRent: toKobo(form.annualRent),
  taxId: form.taxId.trim(),
  pensionProvider: form.pensionProvider.trim(),
  pensionPin: form.pensionPin.trim(),
});

export function PayBreakdown({ pay }: { pay: PayAmounts }) {
  const colors = useColors();
  const styles = useMemo(() => createStyles(colors), [colors]);
  return (
    <View style={styles.box}>
      <Line label="Salary before deductions" styles={styles} value={formatNairaExact(pay.gross)} />
      <Line label="PAYE tax" styles={styles} value={`− ${formatNairaExact(pay.paye)}`} />
      <Line label="Employee pension (8%)" styles={styles} value={`− ${formatNairaExact(pay.employeePension)}`} />
      <View style={styles.total}>
        <Text style={styles.totalLabel}>Take-home pay</Text>
        <Text style={styles.totalValue}>{formatNairaExact(pay.net)}</Text>
      </View>
      {pay.employerPension > 0 ? (
        <Line label="Company adds to pension (10%)" styles={styles} value={formatNairaExact(pay.employerPension)} />
      ) : null}
    </View>
  );
}

/** Tax and pension settings with a live take-home figure worked out by the server. */
export function DeductionFields({ form, onChange, salary, paymentFrequency, saved }: {
  form: DeductionForm;
  onChange: (patch: Partial<DeductionForm>) => void;
  salary: string;
  paymentFrequency: Employee['paymentFrequency'];
  saved?: Pick<Employee, 'payeEnabled' | 'pensionEnabled'>;
}) {
  const { user, can } = useAuth();
  const router = useRouter();
  const locked = user?.company?.hasPlus === false && !form.payeEnabled && !form.pensionEnabled;
  const colors = useColors();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const input = {
    salary: toKobo(salary),
    paymentFrequency,
    payeEnabled: form.payeEnabled,
    pensionEnabled: form.pensionEnabled,
    annualRent: toKobo(form.annualRent),
  };
  const key = JSON.stringify(input);
  const [settled, setSettled] = useState(key);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(key), 300);
    return () => clearTimeout(timer);
  }, [key]);
  const preview = useQuery({
    queryKey: ['pay-preview', settled],
    queryFn: () => api.payPreview(JSON.parse(settled)),
    enabled: (JSON.parse(settled) as typeof input).salary > 0,
  });
  const turningOn = saved && ((form.payeEnabled && !saved.payeEnabled) || (form.pensionEnabled && !saved.pensionEnabled));

  return (
    <>
      <Toggle hint="Worked out on the yearly salary" label="Take PAYE tax" locked={locked} onChange={(payeEnabled) => onChange({ payeEnabled })} styles={styles} value={form.payeEnabled} />
      <Toggle hint="8% from the employee, plus 10% paid by the company" label="Take pension" locked={locked} onChange={(pensionEnabled) => onChange({ pensionEnabled })} styles={styles} value={form.pensionEnabled} />
      {locked ? (
        <>
          <Text style={styles.label}>You need the Plus plan to use tax and pension.{can('company.manage') ? '' : ' Ask the company owner to get it.'}</Text>
          {can('company.manage') ? <Button onPress={() => router.push('/plan')} title="See plans" variant="secondary" /> : null}
        </>
      ) : null}
      {turningOn ? (
        <Text style={styles.warning}>This lowers what they receive. Check that the salary is the figure before deductions.</Text>
      ) : null}
      {form.payeEnabled ? (
        <>
          <Field keyboardType="numeric" label="Yearly rent, if they gave proof (NGN)" onChangeText={(annualRent) => onChange({ annualRent })} value={form.annualRent} />
          <Field autoCapitalize="characters" label="Tax ID" onChangeText={(taxId) => onChange({ taxId })} value={form.taxId} />
        </>
      ) : null}
      {form.pensionEnabled ? (
        <>
          <Field label="Pension provider" onChangeText={(pensionProvider) => onChange({ pensionProvider })} value={form.pensionProvider} />
          <Field autoCapitalize="characters" label="Pension number (RSA PIN)" onChangeText={(pensionPin) => onChange({ pensionPin })} value={form.pensionPin} />
        </>
      ) : null}
      {input.salary > 0 && preview.data ? <PayBreakdown pay={preview.data} /> : null}
      <ErrorMessage message={preview.error instanceof Error ? preview.error.message : null} />
    </>
  );
}

type Styles = ReturnType<typeof createStyles>;

function Toggle({ label, hint, value, locked, onChange, styles }: { label: string; hint: string; value: boolean; locked: boolean; onChange: (value: boolean) => void; styles: Styles }) {
  return (
    <View style={styles.toggle}>
      <View style={styles.toggleCopy}>
        <Text style={styles.toggleLabel}>{label}</Text>
        <Text style={styles.label}>{hint}</Text>
      </View>
      <Switch accessibilityLabel={label} disabled={locked} onValueChange={onChange} value={value} />
    </View>
  );
}

function Line({ label, value, styles }: { label: string; value: string; styles: Styles }) {
  return (
    <View style={styles.line}>
      <Text style={styles.label}>{label}</Text>
      <Text style={styles.value}>{value}</Text>
    </View>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    box: { backgroundColor: colors.surfaceWarm, borderColor: colors.line, borderRadius: 14, borderWidth: 1, gap: 9, padding: 14 },
    line: { flexDirection: 'row', gap: 12, justifyContent: 'space-between' },
    label: { color: colors.muted, flexShrink: 1, fontSize: 12, lineHeight: 17 },
    value: { color: colors.ink, fontSize: 13, fontVariant: ['tabular-nums'], fontWeight: '700' },
    total: { alignItems: 'center', borderColor: colors.line, borderTopWidth: 1, flexDirection: 'row', justifyContent: 'space-between', paddingTop: 9 },
    totalLabel: { color: colors.ink, fontSize: 14, fontWeight: '800' },
    totalValue: { color: colors.ink, fontSize: 18, fontVariant: ['tabular-nums'], fontWeight: '900' },
    toggle: { alignItems: 'center', flexDirection: 'row', gap: 12 },
    toggleCopy: { flex: 1, gap: 2 },
    toggleLabel: { color: colors.ink, fontSize: 14, fontWeight: '800' },
    warning: { color: colors.danger, fontSize: 12, fontWeight: '700', lineHeight: 18 },
  });
}
