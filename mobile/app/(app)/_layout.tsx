import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { Redirect, Tabs } from 'expo-router';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAuth } from '@/src/auth/auth-provider';
import { LoadingScreen } from '@/src/components/loading-screen';
import { NotificationBell } from '@/src/components/notification-bell';
import { useTheme } from '@/src/theme/theme-provider';

function HeaderActions({ showBell }: { showBell: boolean }) {
  const { colors, isDark, toggleTheme } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <Pressable
        accessibilityLabel={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
        accessibilityRole="button"
        hitSlop={10}
        onPress={toggleTheme}
        style={{ padding: 4, marginRight: showBell ? 0 : 14 }}>
        <MaterialIcons color={colors.ink} name={isDark ? 'light-mode' : 'dark-mode'} size={22} />
      </Pressable>
      {showBell ? <NotificationBell /> : null}
    </View>
  );
}

export default function AppLayout() {
  const { user, isLoading, can } = useAuth();
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();

  if (isLoading) return <LoadingScreen />;
  if (!user) return <Redirect href="/(auth)/login" />;

  return (
    <Tabs
      screenOptions={{
        sceneStyle: { backgroundColor: colors.background },
        headerStyle: { backgroundColor: colors.background },
        headerShadowVisible: false,
        headerTitleStyle: { color: colors.navy, fontWeight: '800' },
        headerRight: () => <HeaderActions showBell={can('notification.read')} />,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.muted,
        tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.line, height: 64 + insets.bottom, paddingBottom: 8 + insets.bottom, paddingTop: 6 },
        tabBarLabelStyle: { fontSize: 11, fontWeight: '700' },
      }}>
      <Tabs.Screen
        name="index"
        options={{
          title: 'Overview',
          tabBarIcon: ({ color, size }) => <MaterialIcons color={color} name="space-dashboard" size={size} />,
        }}
      />
      <Tabs.Screen
        name="employees"
        options={{
          href: can('employee.read') ? undefined : null,
          title: 'Employees',
          tabBarIcon: ({ color, size }) => <MaterialIcons color={color} name="groups" size={size} />,
        }}
      />
      <Tabs.Screen
        name="payroll"
        options={{
          href: can('payroll.read') ? undefined : null,
          title: 'Payroll',
          tabBarIcon: ({ color, size }) => <MaterialIcons color={color} name="payments" size={size} />,
        }}
      />
      <Tabs.Screen
        name="wallet"
        options={{
          href: can('wallet.read') ? undefined : null,
          title: 'Wallet',
          tabBarIcon: ({ color, size }) => <MaterialIcons color={color} name="account-balance-wallet" size={size} />,
        }}
      />
      <Tabs.Screen
        name="more"
        options={{
          title: 'More',
          tabBarIcon: ({ color, size }) => <MaterialIcons color={color} name="more-horiz" size={size} />,
        }}
      />
    </Tabs>
  );
}
