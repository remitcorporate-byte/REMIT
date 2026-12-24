import { useRouter } from 'expo-router';
import { useMemo } from 'react';
import { StyleSheet, Text } from 'react-native';

import { formatDate } from '@/src/api/client';
import { useAuth } from '@/src/auth/auth-provider';
import { Button, Card } from '@/src/components/ui';
import type { ThemeColors } from '@/src/constants/theme';
import { useColors } from '@/src/theme/theme-provider';

/** Tells people the company's plan needs attention. Shows nothing while the plan is fine. */
export function PlanNotice() {
  const { user, can } = useAuth();
  const router = useRouter();
  const colors = useColors();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const { planStatus: status, planLocksOn } = user?.company ?? {};
  if (status !== 'UNPAID' && status !== 'GRACE' && status !== 'ENDED') return null;

  const isOwner = can('company.manage');
  const title = status === 'UNPAID' ? 'Choose a plan to start paying people' : 'Your plan has ended';
  const text = {
    UNPAID: 'You can set up your company and add employees first.',
    GRACE: `Renew by ${formatDate(planLocksOn)} to keep paying people.`,
    ENDED: 'You need to renew before you can prepare a payroll. Your records are safe.',
  }[status];
  return (
    <Card style={[styles.card, status !== 'UNPAID' && styles.warning]}>
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.text}>{text}{isOwner ? '' : ' Ask the company owner to do this.'}</Text>
      {isOwner ? <Button onPress={() => router.push('/plan')} title={status === 'UNPAID' ? 'See plans' : 'Renew your plan'} /> : null}
    </Card>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    card: { backgroundColor: colors.primarySoft, borderColor: colors.primaryLine, gap: 8 },
    warning: { backgroundColor: colors.warningSoft, borderColor: colors.warningLine },
    title: { color: colors.ink, fontSize: 16, fontWeight: '800' },
    text: { color: colors.label, fontSize: 14, lineHeight: 20, marginBottom: 4 },
  });
}
