import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import 'react-native-reanimated';

import { AuthProvider, useAuth } from '@/src/auth/auth-provider';
import { LoadingScreen } from '@/src/components/loading-screen';
import { ThemeProvider, useTheme } from '@/src/theme/theme-provider';

function RootNavigator() {
  const { colors, isDark } = useTheme();
  const { isLoading } = useAuth();

  // Every screen depends on who is signed in, including one opened straight from a link.
  if (isLoading) return <LoadingScreen />;

  return (
    <>
      <StatusBar backgroundColor={colors.background} style={isDark ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          contentStyle: { backgroundColor: colors.background },
          headerShadowVisible: false,
          headerStyle: { backgroundColor: colors.background },
          headerTintColor: colors.navy,
          headerTitleStyle: { color: colors.navy, fontWeight: '800' },
        }}>
        <Stack.Screen name="index" options={{ headerShown: false }} />
        <Stack.Screen name="(auth)" options={{ headerShown: false }} />
        <Stack.Screen name="(app)" options={{ headerShown: false }} />
        <Stack.Screen name="employee/new" options={{ title: 'Add employee', presentation: 'modal' }} />
        <Stack.Screen name="payroll/new" options={{ title: 'Create payroll', presentation: 'modal' }} />
        <Stack.Screen name="payroll/[id]" options={{ title: 'Payroll details' }} />
        <Stack.Screen name="transactions" options={{ title: 'Transactions' }} />
        <Stack.Screen name="notifications" options={{ title: 'Notifications' }} />
        <Stack.Screen name="employee/[id]" options={{ title: 'Employee details' }} />
        <Stack.Screen name="transaction/[id]" options={{ title: 'Transaction details' }} />
        <Stack.Screen name="plan" options={{ title: 'Your plan' }} />
        <Stack.Screen name="settings" options={{ title: 'Settings' }} />
        <Stack.Screen name="approvals" options={{ title: 'Approvals' }} />
        <Stack.Screen name="team" options={{ title: 'Team' }} />
        <Stack.Screen name="audit" options={{ title: 'Activity' }} />
        <Stack.Screen name="support" options={{ title: 'Support' }} />
        <Stack.Screen name="support/[id]" options={{ title: 'Support ticket' }} />
      </Stack>
    </>
  );
}

export default function RootLayout() {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            retry: 1,
            staleTime: 30_000,
          },
        },
      }),
  );

  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <AuthProvider>
          <RootNavigator />
        </AuthProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}
