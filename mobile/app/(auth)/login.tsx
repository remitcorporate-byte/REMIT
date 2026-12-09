import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { Link } from 'expo-router';
import { useMemo, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAuth } from '@/src/auth/auth-provider';
import { BrandLockup } from '@/src/components/brand-mark';
import { Button, ErrorMessage, Field } from '@/src/components/ui';
import type { ThemeColors } from '@/src/constants/theme';
import { useTheme } from '@/src/theme/theme-provider';

export default function LoginScreen() {
  const { login } = useAuth();
  const { colors, isDark, toggleTheme } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleLogin() {
    setError('');
    setLoading(true);
    try {
      await login(email, password);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Sign in failed.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.container}>
        <View style={styles.brandRow}>
          <BrandLockup size={28} />
          <Pressable
            accessibilityLabel={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            accessibilityRole="button"
            onPress={toggleTheme}
            style={styles.themeBtn}>
            <MaterialIcons color={colors.ink} name={isDark ? 'light-mode' : 'dark-mode'} size={20} />
          </Pressable>
        </View>

        <View style={styles.copy}>
          <Text style={styles.eyebrow}>Payroll, without the friction</Text>
          <Text style={styles.title}>Welcome back.</Text>
          <Text style={styles.subtitle}>Sign in to manage your team, payroll and company wallet from anywhere.</Text>
        </View>

        <View style={styles.form}>
          <Field
            autoCapitalize="none"
            autoComplete="email"
            keyboardType="email-address"
            label="Work email"
            onChangeText={setEmail}
            placeholder="you@company.com"
            value={email}
          />
          <Field
            autoCapitalize="none"
            autoComplete="password"
            label="Password"
            onChangeText={setPassword}
            placeholder="Enter your password"
            secureTextEntry
            value={password}
          />
          <ErrorMessage message={error} />
          <Button disabled={!email || !password} loading={loading} onPress={handleLogin} title="Sign in" />
          <Link href="/(auth)/forgot-password" style={styles.link}>Forgot password?</Link>
        </View>

        <Text style={styles.footer}>
          New to Paymeo? <Link href="/(auth)/register" style={styles.link}>Create your company account</Link>
        </Text>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    safe: { backgroundColor: colors.ivory, flex: 1 },
    container: { flex: 1, justifyContent: 'center', padding: 24 },
    brandRow: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between', marginBottom: 42 },
    themeBtn: {
      alignItems: 'center',
      backgroundColor: colors.surface,
      borderColor: colors.line,
      borderRadius: 10,
      borderWidth: 1,
      height: 40,
      justifyContent: 'center',
      width: 40,
    },
    copy: { gap: 8, marginBottom: 28 },
    eyebrow: { color: colors.primary, fontSize: 12, fontWeight: '800', letterSpacing: 1, textTransform: 'uppercase' },
    title: { color: colors.navy, fontSize: 38, fontWeight: '800', letterSpacing: -1.4 },
    subtitle: { color: colors.muted, fontSize: 16, lineHeight: 24 },
    form: { gap: 16 },
    footer: { color: colors.muted, fontSize: 14, marginTop: 24, textAlign: 'center' },
    link: { color: colors.primary, fontWeight: '800' },
  });
}
