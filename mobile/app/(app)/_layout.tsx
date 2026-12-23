import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { Redirect, Tabs } from 'expo-router';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAuth } from '@/src/auth/auth-provider';
import { LoadingScreen } from '@/src/components/loading-screen';
import { NotificationBell } from '@/src/components/notification-bell';
import { useTheme } from '@/src/theme/theme-provider';
import type { TeamRole } from '@/src/types/api';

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

type RoleTabConfig = {
  homeTitle: string;
  homeTabLabel: string;
  homeIcon: keyof typeof MaterialIcons.glyphMap;
  employeesTitle: string;
  showEmployees: boolean;
  payrollTitle: string;
  payrollTabLabel: string;
  showPayroll: boolean;
  walletTitle: string;
  showWallet: boolean;
  showTransactions: boolean;
};

function tabConfigForRole(role: TeamRole): RoleTabConfig {
  switch (role) {
    case 'OWNER':
      return {
        homeTitle: 'Overview',
        homeTabLabel: 'Home',
        homeIcon: 'space-dashboard',
        employeesTitle: 'People',
        showEmployees: true,
        payrollTitle: 'Payroll',
        payrollTabLabel: 'Payroll',
        showPayroll: true,
        walletTitle: 'Money',
        showWallet: true,
        showTransactions: false,
      };
    case 'ADMIN':
      return {
        homeTitle: 'Approvals',
        homeTabLabel: 'Approvals',
        homeIcon: 'fact-check',
        employeesTitle: 'People',
        showEmployees: true,
        payrollTitle: 'Payroll',
        payrollTabLabel: 'Payroll',
        showPayroll: true,
        walletTitle: 'Wallet',
        showWallet: false,
        showTransactions: true,
      };
    case 'HR':
      return {
        homeTitle: 'People and pay',
        homeTabLabel: 'Home',
        homeIcon: 'work-outline',
        employeesTitle: 'Employees',
        showEmployees: true,
        payrollTitle: 'Payroll',
        payrollTabLabel: 'Payroll',
        showPayroll: true,
        walletTitle: 'Wallet',
        showWallet: true,
        showTransactions: false,
      };
    case 'VIEWER':
      return {
        homeTitle: 'Reports',
        homeTabLabel: 'Reports',
        homeIcon: 'summarize',
        employeesTitle: 'People',
        showEmployees: false,
        payrollTitle: 'Payroll history',
        payrollTabLabel: 'History',
        showPayroll: true,
        walletTitle: 'Wallet',
        showWallet: false,
        showTransactions: true,
      };
    default:
      return {
        homeTitle: 'Home',
        homeTabLabel: 'Home',
        homeIcon: 'home',
        employeesTitle: 'People',
        showEmployees: false,
        payrollTitle: 'Payroll',
        payrollTabLabel: 'Payroll',
        showPayroll: false,
        walletTitle: 'Wallet',
        showWallet: false,
        showTransactions: false,
      };
  }
}

export default function AppLayout() {
  const { user, isLoading, can } = useAuth();
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();

  if (isLoading) return <LoadingScreen />;
  if (!user) return <Redirect href="/(auth)/login" />;

  const cfg = tabConfigForRole(user.role);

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
        tabBarStyle: {
          backgroundColor: colors.surface,
          borderTopColor: colors.line,
          height: 70 + insets.bottom,
          paddingBottom: 8 + insets.bottom,
          paddingTop: 6,
        },
        tabBarItemStyle: { paddingHorizontal: 0 },
        tabBarLabelStyle: { fontSize: 10, lineHeight: 14, fontWeight: '700' },
      }}>
      <Tabs.Screen
        name="index"
        options={{
          title: cfg.homeTitle,
          tabBarLabel: cfg.homeTabLabel,
          tabBarIcon: ({ color, size }) => <MaterialIcons color={color} name={cfg.homeIcon} size={size} />,
        }}
      />
      <Tabs.Screen
        name="wallet"
        options={{
          href: cfg.showWallet && can('wallet.read') ? undefined : null,
          title: cfg.walletTitle,
          tabBarLabel: cfg.walletTitle,
          tabBarIcon: ({ color, size }) => <MaterialIcons color={color} name="account-balance-wallet" size={size} />,
        }}
      />
      <Tabs.Screen
        name="employees"
        options={{
          href: cfg.showEmployees && can('employee.read') ? undefined : null,
          title: cfg.employeesTitle,
          tabBarLabel: cfg.employeesTitle,
          tabBarIcon: ({ color, size }) => <MaterialIcons color={color} name="groups" size={size} />,
        }}
      />
      <Tabs.Screen
        name="payroll"
        options={{
          href: cfg.showPayroll && can('payroll.read') ? undefined : null,
          title: cfg.payrollTitle,
          tabBarLabel: cfg.payrollTabLabel,
          tabBarIcon: ({ color, size }) => <MaterialIcons color={color} name="payments" size={size} />,
        }}
      />
      <Tabs.Screen
        name="transactions"
        options={{
          href: cfg.showTransactions && can('transaction.read') ? undefined : null,
          title: 'Transactions',
          tabBarLabel: 'Transactions',
          tabBarIcon: ({ color, size }) => <MaterialIcons color={color} name="receipt-long" size={size} />,
        }}
      />
      <Tabs.Screen
        name="more"
        options={{
          title: 'More',
          tabBarLabel: 'More',
          tabBarIcon: ({ color, size }) => <MaterialIcons color={color} name="more-horiz" size={size} />,
        }}
      />
    </Tabs>
  );
}
