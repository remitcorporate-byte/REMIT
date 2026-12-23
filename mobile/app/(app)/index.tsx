import { useRouter } from 'expo-router';
import { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useAuth } from '@/src/auth/auth-provider';
import { BrandMark } from '@/src/components/brand-mark';
import { AdminHome } from '@/src/components/home/AdminHome';
import { HrHome } from '@/src/components/home/HrHome';
import { OwnerHome } from '@/src/components/home/OwnerHome';
import { ViewerHome } from '@/src/components/home/ViewerHome';
import { Card, HeroGradientCard, QuickActionCircle, Screen } from '@/src/components/ui';
import type { ThemeColors } from '@/src/constants/theme';
import { useColors } from '@/src/theme/theme-provider';

export default function DashboardScreen() {
  const { user, can } = useAuth();
  const router = useRouter();
  const colors = useColors();
  const styles = useMemo(() => createStyles(colors), [colors]);

  if (user?.role === 'EMPLOYEE' || !can('dashboard.read')) {
    return (
      <Screen>
        <View style={styles.greetingBar}>
          <BrandMark size={34} />
          <View style={styles.greetingCopy}>
            <Text style={styles.greetingText}>Hi, {user?.firstName}</Text>
            {user?.companyName ? (
              <View style={styles.companyPill}>
                <Text numberOfLines={1} style={styles.companyPillText}>
                  {user.companyName}
                </Text>
              </View>
            ) : null}
          </View>
        </View>
        <HeroGradientCard>
          <Text style={styles.balanceLabel}>Employee portal</Text>
          <Text style={styles.balance}>
            {user?.firstName} {user?.lastName}
          </Text>
          <View style={styles.balancePill}>
            <Text style={styles.balancePillText}>{user?.email}</Text>
          </View>
        </HeroGradientCard>
        <View style={styles.quickRow}>
          <QuickActionCircle icon="notifications-none" label="Alerts" onPress={() => router.push('/notifications')} />
          <QuickActionCircle icon="settings" label="Security" onPress={() => router.push('/settings' as never)} />
          <QuickActionCircle icon="support-agent" label="Support" onPress={() => router.push('/support' as never)} />
        </View>
        <Card style={{ gap: 6 }}>
          <Text style={styles.sectionTitle}>Payout alerts and security</Text>
          <Text style={styles.rowMeta}>
            You will receive instant alerts in Notifications whenever your salary is scheduled or paid by{' '}
            {user?.companyName || 'your employer'}.
          </Text>
        </Card>
      </Screen>
    );
  }

  if (user?.role === 'OWNER') return <OwnerHome />;
  if (user?.role === 'ADMIN') return <AdminHome />;
  if (user?.role === 'HR') return <HrHome />;
  return <ViewerHome />;
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    greetingBar: { alignItems: 'center', flexDirection: 'row', gap: 12, marginBottom: 2 },
    greetingCopy: { flex: 1, gap: 4 },
    greetingText: { color: colors.ink, fontSize: 17, fontWeight: '800', letterSpacing: -0.3 },
    companyPill: {
      alignSelf: 'flex-start',
      backgroundColor: colors.surface,
      borderColor: colors.line,
      borderRadius: 999,
      borderWidth: 1,
      paddingHorizontal: 10,
      paddingVertical: 3,
    },
    companyPillText: { color: colors.muted, fontSize: 11, fontWeight: '700' },
    balanceLabel: { color: colors.onDarkMuted, fontSize: 13, fontWeight: '600' },
    balance: { color: '#FFFFFF', fontSize: 26, fontWeight: '900', letterSpacing: -0.8 },
    balancePill: {
      alignSelf: 'flex-start',
      backgroundColor: 'rgba(255,255,255,0.12)',
      borderColor: 'rgba(255,255,255,0.18)',
      borderRadius: 999,
      borderWidth: 1,
      paddingHorizontal: 12,
      paddingVertical: 5,
    },
    balancePillText: { color: '#DCE9FA', fontSize: 12, fontWeight: '600' },
    quickRow: { flexDirection: 'row', justifyContent: 'space-around', paddingVertical: 4 },
    sectionTitle: { color: colors.ink, fontSize: 17, fontWeight: '800' },
    rowMeta: { color: colors.muted, fontSize: 13, lineHeight: 19 },
  });
}
