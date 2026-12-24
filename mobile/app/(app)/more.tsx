import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { confirmAction } from '@/src/lib/confirm';

import { API_URL, api, NOTIFICATIONS_KEY } from '@/src/api/client';
import { useAuth } from '@/src/auth/auth-provider';
import { LegalLinks } from '@/src/components/legal-links';
import { Badge, Button, Card, ErrorMessage, PageHeading, Screen } from '@/src/components/ui';
import type { ThemeColors } from '@/src/constants/theme';
import { labelFor, roleLabel } from '@/src/lib/labels';
import { useTheme, type ThemeMode } from '@/src/theme/theme-provider';

const THEME_OPTIONS: { value: ThemeMode; label: string }[] = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
];

export default function MoreScreen() {
  const { user, logout, logoutAll, can } = useAuth();
  const router = useRouter();
  const { colors, mode, setMode } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const unread = useQuery({
    queryKey: [...NOTIFICATIONS_KEY, 'summary'],
    queryFn: () => api.notifications(1),
    enabled: can('notification.read'),
    select: (page) => page.unreadCount,
  });
  const status = useQuery({
    queryKey: ['system-status'],
    queryFn: api.systemStatus,
    enabled: can('system.read'),
  });

  return (
    <Screen>
      <PageHeading description="Your account, permissions and app connection." title="More" hideTitle />
      <Card style={styles.profile}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>{user?.firstName[0]}{user?.lastName[0]}</Text>
        </View>
        <View style={styles.profileCopy}>
          <Text style={styles.name}>{user?.firstName} {user?.lastName}</Text>
          <Text style={styles.email}>{user?.email}</Text>
          <Badge label={user ? roleLabel(user.role) : 'User'} />
        </View>
      </Card>

      <Card style={styles.permissions}>
        <View style={styles.sectionHeader}>
          <MaterialIcons color={colors.primary} name="contrast" size={22} />
          <Text style={styles.sectionTitle}>Appearance</Text>
        </View>
        <View style={styles.themeRow}>
          {THEME_OPTIONS.map((option) => {
            const active = mode === option.value;
            return (
              <Pressable
                key={option.value}
                accessibilityRole="button"
                onPress={() => setMode(option.value)}
                style={[styles.themeChip, active && styles.themeChipActive]}>
                <Text style={[styles.themeChipText, active && styles.themeChipTextActive]}>{option.label}</Text>
              </Pressable>
            );
          })}
        </View>
      </Card>

      <Card style={styles.menu}>
        {can('payroll.approve') ? (
          <MenuRow colors={colors} icon="fact-check" label="Approvals" onPress={() => router.push('/approvals' as never)} styles={styles} />
        ) : null}
        {can('notification.read') ? (
          <MenuRow
            badge={unread.data ? String(unread.data) : undefined}
            colors={colors}
            icon="notifications-none"
            label="Notifications"
            onPress={() => router.push('/notifications')}
            styles={styles}
          />
        ) : null}
        {can('transaction.read') ? (
          <MenuRow colors={colors} icon="receipt-long" label="Transactions" onPress={() => router.push('/transactions')} styles={styles} />
        ) : null}
        {can('team.read') ? (
          <MenuRow colors={colors} icon="groups" label="Team" onPress={() => router.push('/team' as never)} styles={styles} />
        ) : null}
        {can('audit.read') ? (
          <MenuRow colors={colors} icon="history" label="Activity" onPress={() => router.push('/audit' as never)} styles={styles} />
        ) : null}
        {can('company.manage') ? <MenuRow colors={colors} icon="workspace-premium" label="Plan" onPress={() => router.push('/plan')} styles={styles} /> : null}
        <MenuRow colors={colors} icon="settings" label="Settings" onPress={() => router.push('/settings' as never)} styles={styles} />
        {can('support.read') ? <MenuRow colors={colors} icon="support-agent" label="Support" onPress={() => router.push('/support' as never)} styles={styles} /> : null}
      </Card>

      <Card style={styles.permissions}>
        <View style={styles.sectionHeader}>
          <MaterialIcons color={colors.primary} name="verified-user" size={22} />
          <Text style={styles.sectionTitle}>Your access</Text>
        </View>
        <Text style={styles.copy}>{user?.permissions.length || 0} capabilities enabled for this account.</Text>
        <View style={styles.permissionList}>
          {user?.permissions.slice(0, 8).map((permission) => (
            <Text key={permission} style={styles.permission}>• {labelFor(permission)}</Text>
          ))}
        </View>
      </Card>

      {can('system.read') ? (
        <Card style={styles.permissions}>
          <View style={styles.sectionHeader}>
            <MaterialIcons color={colors.primary} name="dns" size={22} />
            <Text style={styles.sectionTitle}>System status</Text>
          </View>
          <ErrorMessage message={status.error instanceof Error ? status.error.message : null} />
          <StatusRow label="API" online={status.data?.apiConnected} styles={styles} />
          <StatusRow label="Database" online={status.data?.databaseConnected} styles={styles} />
          <StatusRow label={`Queue · ${status.data?.queueMode || 'checking'}`} online={status.data?.queueConnected} styles={styles} />
          <Text numberOfLines={1} style={styles.apiUrl}>{API_URL}</Text>
        </Card>
      ) : null}

      <Button onPress={() => void logout()} title="Sign out" variant="secondary" />
      <Button onPress={async () => { if (await confirmAction({ title: 'Sign out everywhere?', message: 'All active Paymeo sessions, including this one, will be signed out.', confirmText: 'Sign out', destructive: true })) void logoutAll(); }} title="Sign out of all devices" variant="secondary" />
      <LegalLinks />
      <Text style={styles.version}>Paymeo Mobile · Expo SDK 54</Text>
    </Screen>
  );
}

function MenuRow({
  icon,
  label,
  badge,
  onPress,
  colors,
  styles,
}: {
  icon: keyof typeof MaterialIcons.glyphMap;
  label: string;
  badge?: string;
  onPress: () => void;
  colors: ThemeColors;
  styles: ReturnType<typeof createStyles>;
}) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.menuRow, pressed && styles.menuPressed]}>
      <MaterialIcons color={colors.primary} name={icon} size={22} />
      <Text style={styles.menuLabel}>{label}</Text>
      {badge ? <Badge label={badge} tone="danger" /> : null}
      <MaterialIcons color={colors.muted} name="chevron-right" size={22} />
    </Pressable>
  );
}

function StatusRow({ label, online, styles }: { label: string; online?: boolean; styles: ReturnType<typeof createStyles> }) {
  return (
    <View style={styles.statusRow}>
      <Text style={styles.statusLabel}>{label}</Text>
      <Badge label={online ? 'Connected' : 'Unavailable'} tone={online ? 'success' : 'danger'} />
    </View>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    profile: { alignItems: 'center', flexDirection: 'row', gap: 14 },
    avatar: { alignItems: 'center', backgroundColor: colors.heroCard, borderRadius: 18, height: 58, justifyContent: 'center', width: 58 },
    avatarText: { color: colors.accent, fontSize: 18, fontWeight: '900' },
    profileCopy: { flex: 1, gap: 5 },
    name: { color: colors.ink, fontSize: 18, fontWeight: '900' },
    email: { color: colors.muted, fontSize: 13 },
    permissions: { gap: 12 },
    themeRow: { flexDirection: 'row', gap: 8 },
    themeChip: {
      alignItems: 'center',
      backgroundColor: colors.surfaceWarm,
      borderColor: colors.line,
      borderRadius: 8,
      borderWidth: 1,
      flex: 1,
      paddingVertical: 10,
    },
    themeChipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
    themeChipText: { color: colors.ink, fontSize: 13, fontWeight: '700' },
    themeChipTextActive: { color: colors.onDark },
    menu: { paddingVertical: 4 },
    menuRow: { alignItems: 'center', flexDirection: 'row', gap: 12, paddingVertical: 12 },
    menuPressed: { opacity: 0.6 },
    menuLabel: { color: colors.ink, flex: 1, fontSize: 15, fontWeight: '700' },
    sectionHeader: { alignItems: 'center', flexDirection: 'row', gap: 8 },
    sectionTitle: { color: colors.ink, fontSize: 17, fontWeight: '900' },
    copy: { color: colors.muted, fontSize: 13, lineHeight: 19 },
    permissionList: { gap: 5 },
    permission: { color: colors.ink, fontSize: 13, textTransform: 'capitalize' },
    statusRow: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between' },
    statusLabel: { color: colors.ink, fontSize: 14, fontWeight: '700' },
    apiUrl: { color: colors.muted, fontSize: 11, marginTop: 4 },
    version: { color: colors.muted, fontSize: 11, textAlign: 'center' },
  });
}
