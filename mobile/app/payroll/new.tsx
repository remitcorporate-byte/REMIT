import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { api, formatNaira } from '@/src/api/client';
import { useAuth } from '@/src/auth/auth-provider';
import { DatePickerField } from '@/src/components/date-picker';
import { PlanNotice } from '@/src/components/plan-notice';
import { Button, Card, EmptyState, ErrorMessage, Field, HeroGradientCard, Screen } from '@/src/components/ui';
import type { ThemeColors } from '@/src/constants/theme';
import { useColors } from '@/src/theme/theme-provider';

export default function NewPayrollScreen() {
  const { user, can } = useAuth();
  const colors = useColors();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const queryClient = useQueryClient();
  const [scheduledDate, setScheduledDate] = useState('');
  const [note, setNote] = useState('');
  const [selected, setSelected] = useState<string[]>([]);
  const employees = useQuery({ queryKey: ['employees', ''], queryFn: () => api.employees(), enabled: can('payroll.create') });

  const create = useMutation({
    mutationFn: () => api.createPayroll({ scheduledDate, employeeIds: selected, note: note.trim() || undefined }),
    onSuccess: async (payroll) => {
      await queryClient.invalidateQueries({ queryKey: ['payrolls'] });
      router.replace(`/payroll/${payroll.id}`);
    },
  });

  if (!can('payroll.create')) {
    return (
      <Screen>
        <ErrorMessage message="You do not have permission to create payroll." />
      </Screen>
    );
  }

  if (user?.company?.planStatus === 'UNPAID' || user?.company?.planStatus === 'ENDED') {
    return (
      <Screen>
        <PlanNotice />
      </Screen>
    );
  }

  const activeEmployees = employees.data?.filter((employee) => employee.isActive) || [];
  const chosen = activeEmployees.filter((employee) => selected.includes(employee.id));
  const fee = chosen.reduce((sum, employee) => sum + employee.pay.serviceFee, 0);
  const total = chosen.reduce((sum, employee) => sum + employee.pay.net, 0) + fee;
  const parsedDate = scheduledDate ? new Date(scheduledDate) : null;
  const dateInvalid = Boolean(scheduledDate && (!parsedDate || Number.isNaN(parsedDate.getTime())));
  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);
  const dateInPast = Boolean(parsedDate && new Date(parsedDate.getFullYear(), parsedDate.getMonth(), parsedDate.getDate()) < startOfToday);

  function toggle(id: string) {
    setSelected((current) => (current.includes(id) ? current.filter((employeeId) => employeeId !== id) : [...current, id]));
  }

  return (
    <Screen>
      <Text style={styles.intro}>Select employees, schedule the run, then submit the draft for approval.</Text>
      <HeroGradientCard style={styles.summary}>
        <Text style={styles.summaryLabel}>Total from wallet</Text>
        <Text style={styles.summaryAmount}>{formatNaira(total)}</Text>
        <Text style={styles.summaryMeta}>
          {selected.length} {selected.length === 1 ? 'employee' : 'employees'} selected{fee ? ` · includes ${formatNaira(fee)} fee` : ''}
        </Text>
      </HeroGradientCard>
      <DatePickerField label="Scheduled payday" onChange={setScheduledDate} value={scheduledDate} />
      {dateInvalid || dateInPast ? <ErrorMessage message={dateInvalid ? 'Enter a valid date.' : 'Choose today or a future date.'} /> : null}
      <Field label="Note (optional)" multiline onChangeText={setNote} placeholder="August monthly payroll" value={note} />
      <View style={styles.employeeHeader}>
        <Text style={styles.sectionTitle}>Employees</Text>
        <Pressable onPress={() => setSelected(selected.length === activeEmployees.length ? [] : activeEmployees.map((employee) => employee.id))}>
          <Text style={styles.selectAll}>{selected.length === activeEmployees.length ? 'Clear all' : 'Select all'}</Text>
        </Pressable>
      </View>
      {!activeEmployees.length ? (
        <EmptyState title="No active employees" description="Add an active employee before creating payroll." />
      ) : (
        activeEmployees.map((employee) => {
          const isSelected = selected.includes(employee.id);
          return (
            <Pressable key={employee.id} onPress={() => toggle(employee.id)}>
              <Card style={[styles.employee, isSelected && styles.employeeSelected]}>
                <View style={[styles.checkbox, isSelected && styles.checkboxSelected]}>
                  <Text style={styles.check}>{isSelected ? '✓' : ''}</Text>
                </View>
                <View style={styles.employeeCopy}>
                  <Text style={styles.employeeName}>
                    {employee.firstName} {employee.lastName}
                  </Text>
                  <Text style={styles.employeeMeta}>{employee.department || employee.email}</Text>
                </View>
                <Text style={styles.salary}>{formatNaira(employee.pay.net)}</Text>
              </Card>
            </Pressable>
          );
        })
      )}
      <ErrorMessage message={create.error instanceof Error ? create.error.message : null} />
      <Button
        disabled={!scheduledDate || dateInvalid || dateInPast || !selected.length}
        loading={create.isPending}
        onPress={() => create.mutate()}
        title="Create payroll draft"
      />
    </Screen>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    intro: { color: colors.muted, fontSize: 14, lineHeight: 21 },
    summary: { gap: 6 },
    summaryLabel: { color: colors.onDarkMuted, fontSize: 12, fontWeight: '700' },
    summaryAmount: { color: '#FFFFFF', fontSize: 32, fontWeight: '900', letterSpacing: -0.9 },
    summaryMeta: { color: colors.accent, fontSize: 12, fontWeight: '800' },
    employeeHeader: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between' },
    sectionTitle: { color: colors.ink, fontSize: 17, fontWeight: '800' },
    selectAll: { color: colors.primary, fontSize: 13, fontWeight: '800' },
    employee: { alignItems: 'center', flexDirection: 'row', gap: 12, padding: 14 },
    employeeSelected: { backgroundColor: colors.primarySoft, borderColor: colors.primary },
    checkbox: { alignItems: 'center', borderColor: colors.lineStrong, borderRadius: 8, borderWidth: 2, height: 24, justifyContent: 'center', width: 24 },
    checkboxSelected: { backgroundColor: colors.primary, borderColor: colors.primary },
    check: { color: '#FFFFFF', fontSize: 14, fontWeight: '900' },
    employeeCopy: { flex: 1, gap: 3 },
    employeeName: { color: colors.ink, fontSize: 14, fontWeight: '800' },
    employeeMeta: { color: colors.muted, fontSize: 11 },
    salary: { color: colors.ink, fontSize: 13, fontWeight: '900' },
  });
}
