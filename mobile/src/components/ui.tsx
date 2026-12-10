import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { LinearGradient } from 'expo-linear-gradient';
import { PropsWithChildren, ReactNode, useMemo } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleProp,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  View,
  ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { radius, shadow, type ThemeColors } from '@/src/constants/theme';
import { hapticLight } from '@/src/lib/haptics';
import { labelFor } from '@/src/lib/labels';
import { useColors } from '@/src/theme/theme-provider';

export function Screen({ children, refreshControl }: PropsWithChildren<{ refreshControl?: ReactNode }>) {
  const insets = useSafeAreaInsets();
  const colors = useColors();
  return (
    <ScrollView
      contentContainerStyle={[baseStyles.screen, { paddingBottom: 28 + insets.bottom }]}
      contentInsetAdjustmentBehavior="automatic"
      keyboardShouldPersistTaps="handled"
      refreshControl={refreshControl as never}
      style={{ backgroundColor: colors.background }}>
      {children}
    </ScrollView>
  );
}

export function Card({ children, style }: PropsWithChildren<{ style?: StyleProp<ViewStyle> }>) {
  const colors = useColors();
  const styles = useMemo(() => createStyles(colors), [colors]);
  return <View style={[styles.card, style]}>{children}</View>;
}

/** Signature Paymeo diagonal Navy → Cobalt → Emerald-Teal hero card. */
export function HeroGradientCard({ children, style }: PropsWithChildren<{ style?: StyleProp<ViewStyle> }>) {
  return (
    <LinearGradient
      colors={['#0F2854', '#0A338B', '#096763']}
      end={{ x: 1, y: 1 }}
      locations={[0, 0.58, 1]}
      start={{ x: 0, y: 0 }}
      style={[baseStyles.heroGradient, style]}>
      {children}
    </LinearGradient>
  );
}

/** Signature Paymeo Cobalt → Emerald progress bar. */
export function GradientProgressBar({ progress }: { progress: number }) {
  const colors = useColors();
  const clamped = Math.max(0.06, Math.min(1, progress));
  return (
    <View style={[baseStyles.progressTrack, { backgroundColor: colors.lineSoft }]}>
      <LinearGradient
        colors={['#0461E5', '#1EE59F']}
        end={{ x: 1, y: 0 }}
        start={{ x: 0, y: 0 }}
        style={[baseStyles.progressFill, { width: `${Math.round(clamped * 100)}%` }]}
      />
    </View>
  );
}

/** Circular fintech quick-action icon button with label below. */
export function QuickActionCircle({
  icon,
  label,
  onPress,
}: {
  icon: keyof typeof MaterialIcons.glyphMap;
  label: string;
  onPress: () => void;
}) {
  const colors = useColors();
  const styles = useMemo(() => createStyles(colors), [colors]);
  return (
    <Pressable
      accessibilityLabel={label}
      accessibilityRole="button"
      onPress={() => {
        hapticLight();
        onPress();
      }}
      style={({ pressed }) => [styles.quickAction, pressed && styles.buttonPressed]}>
      <View style={styles.quickActionCircle}>
        <MaterialIcons color={colors.ink} name={icon} size={22} />
      </View>
      <Text numberOfLines={1} style={styles.quickActionLabel}>{label}</Text>
    </Pressable>
  );
}

/** Rounded-circle initials badge for employees and payroll recipients. */
export function AvatarInitials({
  initials,
  tone = 'mint',
  size = 44,
}: {
  initials: string;
  tone?: 'mint' | 'blue' | 'navy';
  size?: number;
}) {
  const colors = useColors();
  const bg = tone === 'navy' ? colors.heroCard : tone === 'blue' ? colors.primarySoft : colors.successSoft;
  const fg = tone === 'navy' ? colors.accent : tone === 'blue' ? colors.primary : colors.success;
  return (
    <View style={{ alignItems: 'center', backgroundColor: bg, borderRadius: size / 2, height: size, justifyContent: 'center', width: size }}>
      <Text style={{ color: fg, fontSize: Math.round(size * 0.34), fontWeight: '800', letterSpacing: 0.4 }}>{initials.toUpperCase()}</Text>
    </View>
  );
}

export function PageHeading({ eyebrow, title, description, hideTitle }: { eyebrow?: string; title: string; description?: string; hideTitle?: boolean }) {
  const colors = useColors();
  const styles = useMemo(() => createStyles(colors), [colors]);
  return (
    <View style={styles.heading}>
      {eyebrow ? <Text style={styles.eyebrow}>{eyebrow}</Text> : null}
      {!hideTitle ? <Text style={styles.title}>{title}</Text> : null}
      {description ? <Text style={styles.description}>{description}</Text> : null}
    </View>
  );
}

export function Field({ label, ...props }: TextInputProps & { label: string }) {
  const colors = useColors();
  const styles = useMemo(() => createStyles(colors), [colors]);
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        placeholderTextColor={colors.placeholder}
        style={[styles.input, props.multiline && styles.multiline]}
        {...props}
      />
    </View>
  );
}

export function Button({
  title,
  onPress,
  loading,
  disabled,
  variant = 'primary',
}: {
  title: string;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
  variant?: 'primary' | 'secondary' | 'danger';
}) {
  const colors = useColors();
  const styles = useMemo(() => createStyles(colors), [colors]);
  return (
    <Pressable
      disabled={disabled || loading}
      onPress={() => {
        hapticLight();
        onPress();
      }}
      style={({ pressed }) => [
        styles.button,
        variant === 'secondary' && styles.buttonSecondary,
        variant === 'danger' && styles.buttonDanger,
        (pressed || disabled || loading) && styles.buttonPressed,
      ]}>
      {loading ? (
        <ActivityIndicator color={variant === 'secondary' ? colors.navy : colors.onDark} />
      ) : (
        <Text style={[styles.buttonText, variant === 'secondary' && styles.buttonSecondaryText]}>{title}</Text>
      )}
    </Pressable>
  );
}

export function ErrorMessage({ message }: { message?: string | null }) {
  const colors = useColors();
  const styles = useMemo(() => createStyles(colors), [colors]);
  if (!message) return null;
  return <Text style={styles.error}>{message}</Text>;
}

export function EmptyState({ title, description }: { title: string; description: string }) {
  const colors = useColors();
  const styles = useMemo(() => createStyles(colors), [colors]);
  return (
    <Card style={styles.empty}>
      <Text style={styles.emptyTitle}>{title}</Text>
      <Text style={styles.description}>{description}</Text>
    </Card>
  );
}

/** Lightweight skeleton placeholder card for smoother fintech loading states. */
export function SkeletonCard({ lines = 2 }: { lines?: number }) {
  const colors = useColors();
  return (
    <Card style={{ gap: 10 }}>
      <View style={{ backgroundColor: colors.lineSoft, borderRadius: 6, height: 14, width: '42%' }} />
      {Array.from({ length: lines }).map((_, idx) => (
        <View
          key={idx}
          style={{ backgroundColor: colors.lineSoft, borderRadius: 6, height: 12, width: idx === lines - 1 ? '68%' : '92%' }}
        />
      ))}
    </Card>
  );
}

export function Badge({ label, tone = 'neutral' }: { label: string; tone?: 'neutral' | 'success' | 'warning' | 'danger' }) {
  const colors = useColors();
  const styles = useMemo(() => createStyles(colors), [colors]);
  return (
    <View
      style={[
        styles.badge,
        tone === 'success' && styles.badgeSuccess,
        tone === 'warning' && styles.badgeWarning,
        tone === 'danger' && styles.badgeDanger,
      ]}>
      <Text
        style={[
          styles.badgeText,
          tone === 'success' && styles.badgeTextSuccess,
          tone === 'warning' && styles.badgeTextWarning,
          tone === 'danger' && styles.badgeTextDanger,
        ]}>
        {labelFor(label)}
      </Text>
    </View>
  );
}

const baseStyles = StyleSheet.create({
  screen: { gap: 16, paddingHorizontal: 18, paddingTop: 14, paddingBottom: 44 },
  heroGradient: {
    borderRadius: 20,
    gap: 12,
    overflow: 'hidden',
    padding: 22,
    shadowColor: '#091D40',
    shadowOffset: { width: 0, height: 14 },
    shadowOpacity: 0.2,
    shadowRadius: 22,
    elevation: 5,
  },
  progressTrack: {
    borderRadius: 999,
    height: 7,
    overflow: 'hidden',
    width: '100%',
  },
  progressFill: {
    borderRadius: 999,
    height: '100%',
  },
});

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    card: {
      backgroundColor: colors.surface,
      borderColor: colors.line,
      borderRadius: 16,
      borderWidth: 1,
      padding: 16,
      ...shadow,
    },
    quickAction: { alignItems: 'center', flex: 1, gap: 7 },
    quickActionCircle: {
      alignItems: 'center',
      backgroundColor: colors.surface,
      borderColor: colors.line,
      borderRadius: 26,
      borderWidth: 1,
      height: 52,
      justifyContent: 'center',
      width: 52,
      ...shadow,
    },
    quickActionLabel: { color: colors.ink, fontSize: 12, fontWeight: '700', textAlign: 'center' },
    heading: { gap: 4, marginBottom: 2 },
    eyebrow: { color: colors.primary, fontSize: 11, fontWeight: '800', letterSpacing: 0.8, textTransform: 'uppercase' },
    title: { color: colors.navy, fontSize: 26, fontWeight: '800', letterSpacing: -0.8 },
    description: { color: colors.muted, fontSize: 14, lineHeight: 20 },
    field: { gap: 7 },
    label: { color: colors.label, fontSize: 13, fontWeight: '700' },
    input: {
      backgroundColor: colors.surfaceWarm,
      borderColor: colors.lineStrong,
      borderRadius: 12,
      borderWidth: 1,
      color: colors.ink,
      fontSize: 15,
      minHeight: 48,
      paddingHorizontal: 14,
    },
    multiline: { minHeight: 92, paddingTop: 14, textAlignVertical: 'top' },
    button: {
      alignItems: 'center',
      backgroundColor: colors.primary,
      borderRadius: 12,
      justifyContent: 'center',
      minHeight: 50,
      paddingHorizontal: 18,
      shadowColor: colors.primary,
      shadowOffset: { width: 0, height: 10 },
      shadowOpacity: 0.22,
      shadowRadius: 14,
      elevation: 3,
    },
    buttonSecondary: { backgroundColor: colors.surface, borderColor: colors.lineStrong, borderWidth: 1, elevation: 0, shadowOpacity: 0 },
    buttonDanger: { backgroundColor: '#DC2626', shadowColor: '#DC2626' },
    buttonPressed: { opacity: 0.72 },
    buttonText: { color: colors.onDark, fontSize: 15, fontWeight: '800' },
    buttonSecondaryText: { color: colors.label, fontWeight: '700' },
    error: {
      backgroundColor: colors.dangerSoft,
      borderRadius: radius.small,
      color: colors.danger,
      fontSize: 13,
      lineHeight: 19,
      padding: 12,
    },
    empty: { alignItems: 'center', gap: 6, paddingVertical: 28 },
    emptyTitle: { color: colors.navy, fontSize: 16, fontWeight: '800' },
    badge: { alignSelf: 'flex-start', backgroundColor: colors.lineSoft, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
    badgeSuccess: { backgroundColor: colors.successSoft, borderColor: colors.successLine, borderWidth: 1 },
    badgeWarning: { backgroundColor: colors.warningSoft, borderColor: colors.warningLine, borderWidth: 1 },
    badgeDanger: { backgroundColor: colors.dangerSoft },
    badgeText: { color: colors.muted, fontSize: 11, fontWeight: '800', textTransform: 'capitalize' },
    badgeTextSuccess: { color: colors.success },
    badgeTextWarning: { color: colors.warning },
    badgeTextDanger: { color: colors.danger },
  });
}
