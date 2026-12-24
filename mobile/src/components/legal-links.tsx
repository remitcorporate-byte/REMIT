import * as WebBrowser from 'expo-web-browser';
import { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import type { ThemeColors } from '@/src/constants/theme';
import { useColors } from '@/src/theme/theme-provider';

const open = (page: 'privacy' | 'terms') => void WebBrowser.openBrowserAsync(`https://paymeo.app/${page}`);

/** Shown before someone creates a workspace. */
export function LegalAgreement() {
  const colors = useColors();
  const styles = useMemo(() => createStyles(colors), [colors]);
  return (
    <Text style={styles.agreement}>
      By creating an account, you agree to the{' '}
      <Text accessibilityRole="link" onPress={() => open('terms')} style={styles.link}>terms of use</Text> for your company. Our{' '}
      <Text accessibilityRole="link" onPress={() => open('privacy')} style={styles.link}>privacy policy</Text> explains how we handle personal data.
    </Text>
  );
}

export function LegalLinks() {
  const colors = useColors();
  const styles = useMemo(() => createStyles(colors), [colors]);
  return (
    <View style={styles.row}>
      <Text accessibilityRole="link" onPress={() => open('privacy')} style={[styles.link, styles.rowLink]}>Privacy policy</Text>
      <Text accessibilityRole="link" onPress={() => open('terms')} style={[styles.link, styles.rowLink]}>Terms of use</Text>
    </View>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    agreement: { color: colors.muted, fontSize: 13, lineHeight: 20 },
    link: { color: colors.primary, fontWeight: '700' },
    row: { flexDirection: 'row', gap: 12, justifyContent: 'center' },
    rowLink: { fontSize: 14, paddingHorizontal: 8, paddingVertical: 13 },
  });
}
