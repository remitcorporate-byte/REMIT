import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { RefreshControl, StyleSheet, Text, View } from 'react-native';

import { api, formatDateTime } from '@/src/api/client';
import { useAuth } from '@/src/auth/auth-provider';
import { Card, EmptyState, ErrorMessage, PageHeading, Screen, SkeletonCard } from '@/src/components/ui';
import type { ThemeColors } from '@/src/constants/theme';
import { auditActionLabel, auditSentence } from '@/src/lib/labels';
import { useColors } from '@/src/theme/theme-provider';

export default function AuditLogScreen() {
  const { can } = useAuth();
  const colors = useColors();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const audit = useQuery({ queryKey: ['audit-log'], queryFn: api.auditLog, enabled: can('audit.read') });

  if (!can('audit.read')) {
    return (
      <Screen>
        <EmptyState title="Activity log unavailable" description="Only Owners and Admins can view company activity records." />
      </Screen>
    );
  }

  return (
    <Screen
      refreshControl={
        <RefreshControl colors={[colors.primary]} onRefresh={() => audit.refetch()} refreshing={audit.isRefetching} tintColor={colors.primary} />
      }>
      <PageHeading description="Plain-language record of approvals, team changes, and sign-in events." title="Activity" hideTitle />
      <ErrorMessage message={audit.error instanceof Error ? audit.error.message : null} />
      {audit.isLoading ? (
        <>
          <SkeletonCard />
          <SkeletonCard />
          <SkeletonCard />
        </>
      ) : !audit.data?.length ? (
        <EmptyState title="No activity yet" description="Approvals, access changes, and payroll events will appear here." />
      ) : (
        audit.data.map((entry) => (
          <Card key={entry.id} style={styles.row}>
            <View style={styles.icon}>
              <MaterialIcons color={colors.primary} name="history" size={18} />
            </View>
            <View style={styles.copy}>
              <Text style={styles.action}>{auditSentence(entry)}</Text>
              <Text style={styles.meta}>{auditActionLabel(entry.action)}</Text>
              <Text style={styles.time}>{formatDateTime(entry.createdAt)}</Text>
            </View>
          </Card>
        ))
      )}
    </Screen>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    row: { alignItems: 'flex-start', flexDirection: 'row', gap: 12, padding: 14 },
    icon: { alignItems: 'center', backgroundColor: colors.primarySoft, borderRadius: 18, height: 36, justifyContent: 'center', width: 36 },
    copy: { flex: 1, gap: 3 },
    action: { color: colors.ink, fontSize: 14, fontWeight: '800', lineHeight: 19 },
    meta: { color: colors.muted, fontSize: 12 },
    time: { color: colors.muted, fontSize: 11 },
  });
}
