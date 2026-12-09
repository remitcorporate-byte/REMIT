import { Image, StyleSheet, Text, View } from 'react-native';

import { useColors } from '@/src/theme/theme-provider';

const BRAND_MARK = require('@/assets/images/splash-icon.png');

/**
 * The Paymeo mark: stylized blue & emerald P emblem matching web `/paymeo-mark.svg`.
 */
export function BrandMark({ size = 32 }: { size?: number; tone?: 'dark' | 'light' }) {
  return (
    <Image
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      resizeMode="contain"
      source={BRAND_MARK}
      style={{ width: size, height: size }}
    />
  );
}

/** Mark + PAYMEO wordmark, as on the web header and footer. */
export function BrandLockup({ size = 28, tone = 'dark' }: { size?: number; tone?: 'dark' | 'light' }) {
  const colors = useColors();
  return (
    <View accessibilityLabel="Paymeo" accessibilityRole="image" style={styles.lockup}>
      <BrandMark size={Math.round(size * 1.25)} tone={tone} />
      <Text style={[styles.wordmark, { fontSize: size * 0.9, color: tone === 'light' ? colors.onDark : colors.navy }]}>PAYMEO</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  lockup: { alignItems: 'center', flexDirection: 'row', gap: 10, justifyContent: 'center' },
  wordmark: { fontWeight: '900', letterSpacing: 1.6 },
});
