import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';

import { api } from '@/src/api/client';
import { useAuth } from '@/src/auth/auth-provider';
import { AvatarInitials, Badge, Button, Card, EmptyState, ErrorMessage, Field, PageHeading, Screen, SkeletonCard } from '@/src/components/ui';
import type { ThemeColors } from '@/src/constants/theme';
import { confirmAction } from '@/src/lib/confirm';
import { hapticLight, hapticSuccess } from '@/src/lib/haptics';
import { labelFor, roleLabel } from '@/src/lib/labels';
import { useColors } from '@/src/theme/theme-provider';

const ROLES: Array<'ADMIN' | 'FINANCE' | 'VIEWER'> = ['ADMIN', 'FINANCE', 'VIEWER'];

export default function TeamScreen() {
  const { user, can } = useAuth();
  const colors = useColors();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [notice, setNotice] = useState('');
  const [form, setForm] = useState({ firstName: '', lastName: '', email: '', role: 'FINANCE' as 'ADMIN' | 'FINANCE' | 'VIEWER' });

  const team = useQuery({ queryKey: ['team'], queryFn: api.team, enabled: can('team.read') });

  const invite = useMutation({
    mutationFn: () => api.inviteTeamMember({ ...form, email: form.email.trim().toLowerCase() }),
    onSuccess: async (res) => {
      hapticSuccess();
      setOpen(false);
      setForm({ firstName: '', lastName: '', email: '', role: 'FINANCE' });
      setNotice(res.temporaryPassword ? `Invited! Temporary password: ${res.temporaryPassword}` : 'Team member invited.');
      await queryClient.invalidateQueries({ queryKey: ['team'] });
    },
  });

  const deactivate = useMutation({
    mutationFn: (id: string) => api.deactivateTeamMember(id),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['team'] });
    },
  });

  if (!can('team.read')) {
    return (
      <Screen>
        <EmptyState title="Team directory unavailable" description="Ask your workspace owner for team access." />
      </Screen>
    );
  }

  return (
    <Screen
      refreshControl={
        <RefreshControl colors={[colors.primary]} onRefresh={() => team.refetch()} refreshing={team.isRefetching} tintColor={colors.primary} />
      }>
      <PageHeading description="Workspace operators and their role permissions." title="Team & access" hideTitle />
      {notice ? (
        <Card style={styles.notice}>
          <Text selectable style={styles.noticeText}>{notice}</Text>
        </Card>
      ) : null}

      {can('team.manage') ? (
        <Button onPress={() => setOpen((v) => !v)} title={open ? 'Cancel invite' : 'Invite team member'} variant={open ? 'secondary' : 'primary'} />
      ) : null}

      {open && can('team.manage') ? (
        <Card style={styles.section}>
          <Text style={styles.sectionTitle}>New operator</Text>
          <View style={styles.row}>
            <View style={styles.half}><Field label="First name" onChangeText={(firstName) => setForm({ ...form, firstName })} value={form.firstName} /></View>
            <View style={styles.half}><Field label="Last name" onChangeText={(lastName) => setForm({ ...form, lastName })} value={form.lastName} /></View>
          </View>
          <Field autoCapitalize="none" keyboardType="email-address" label="Work email" onChangeText={(email) => setForm({ ...form, email })} value={form.email} />
          <Text style={styles.label}>Role</Text>
          <View style={styles.roleRow}>
            {ROLES.map((role) => {
              const active = form.role === role;
              return (
                <Pressable
                  key={role}
                  onPress={() => {
                    hapticLight();
                    setForm({ ...form, role });
                  }}
                  style={[styles.roleChip, active && styles.roleChipActive]}>
                  <Text style={[styles.roleText, active && styles.roleTextActive]}>{roleLabel(role)}</Text>
                </Pressable>
              );
            })}
          </View>
          <ErrorMessage message={invite.error instanceof Error ? invite.error.message : null} />
          <Button
            disabled={!form.firstName || !form.lastName || !form.email.includes('@')}
            loading={invite.isPending}
            onPress={() => invite.mutate()}
            title="Send invite"
          />
        </Card>
      ) : null}

      <ErrorMessage message={team.error instanceof Error ? team.error.message : null} />
      {team.isLoading ? (
        <>
          <SkeletonCard />
          <SkeletonCard />
        </>
      ) : !team.data?.length ? (
        <EmptyState title="No team members" description="Invite Finance, Admin, or Viewer operators." />
      ) : (
        team.data.map((member) => (
          <Card key={member.id} style={styles.memberCard}>
            <AvatarInitials initials={`${member.firstName[0] || ''}${member.lastName[0] || ''}`} tone="blue" />
            <View style={styles.memberCopy}>
              <Text style={styles.memberName}>{member.firstName} {member.lastName}</Text>
              <Text style={styles.muted}>{member.email}</Text>
              <View style={styles.badges}>
                <Badge label={labelFor(member.role)} tone="neutral" />
                <Badge label={member.isActive ? 'Active' : 'Inactive'} tone={member.isActive ? 'success' : 'danger'} />
              </View>
            </View>
            {can('team.manage') && member.id !== user?.id && member.isActive && member.role !== 'OWNER' ? (
              <Pressable
                onPress={async () => {
                  const ok = await confirmAction({
                    title: 'Deactivate member?',
                    message: `${member.firstName} ${member.lastName} will immediately lose workspace access.`,
                    confirmText: 'Deactivate',
                    destructive: true,
                  });
                  if (ok) deactivate.mutate(member.id);
                }}>
                <Text style={styles.remove}>Remove</Text>
              </Pressable>
            ) : null}
          </Card>
        ))
      )}
    </Screen>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    section: { gap: 12 },
    sectionTitle: { color: colors.ink, fontSize: 17, fontWeight: '800' },
    label: { color: colors.label, fontSize: 13, fontWeight: '700' },
    row: { flexDirection: 'row', gap: 10 },
    half: { flex: 1 },
    roleRow: { flexDirection: 'row', gap: 8 },
    roleChip: { alignItems: 'center', backgroundColor: colors.surfaceWarm, borderColor: colors.line, borderRadius: 999, borderWidth: 1, flex: 1, paddingVertical: 9 },
    roleChipActive: { backgroundColor: colors.primarySoft, borderColor: colors.primary },
    roleText: { color: colors.muted, fontSize: 12, fontWeight: '700' },
    roleTextActive: { color: colors.primary },
    notice: { backgroundColor: colors.successSoft, borderColor: colors.successLine },
    noticeText: { color: colors.success, fontSize: 13, fontWeight: '700' },
    memberCard: { alignItems: 'center', flexDirection: 'row', gap: 12, padding: 14 },
    memberCopy: { flex: 1, gap: 4 },
    memberName: { color: colors.ink, fontSize: 15, fontWeight: '800' },
    muted: { color: colors.muted, fontSize: 12 },
    badges: { flexDirection: 'row', gap: 6, marginTop: 2 },
    remove: { color: colors.danger, fontSize: 12, fontWeight: '800' },
  });
}
