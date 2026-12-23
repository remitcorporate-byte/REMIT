import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';

import { api, formatDateTime } from '@/src/api/client';
import { useAuth } from '@/src/auth/auth-provider';
import {
  AvatarInitials,
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorMessage,
  Field,
  PageHeading,
  Screen,
  SkeletonCard,
} from '@/src/components/ui';
import type { ThemeColors } from '@/src/constants/theme';
import { confirmAction } from '@/src/lib/confirm';
import { hapticLight, hapticSuccess } from '@/src/lib/haptics';
import { assignableRolesFor, canManageTargetMember, labelFor, roleLabel } from '@/src/lib/labels';
import { useColors } from '@/src/theme/theme-provider';
import type { AssignableTeamRole } from '@/src/types/api';

export default function TeamScreen() {
  const { user, can } = useAuth();
  const colors = useColors();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const queryClient = useQueryClient();
  const assignable = useMemo(() => assignableRolesFor(user?.role), [user?.role]);

  const [open, setOpen] = useState(false);
  const [notice, setNotice] = useState('');
  const [form, setForm] = useState<{
    firstName: string;
    lastName: string;
    email: string;
    role: AssignableTeamRole;
  }>({
    firstName: '',
    lastName: '',
    email: '',
    role: assignable[0] || 'ADMIN',
  });

  const team = useQuery({ queryKey: ['team'], queryFn: api.team, enabled: can('team.read') });

  const invite = useMutation({
    mutationFn: () => api.inviteTeamMember({ ...form, email: form.email.trim().toLowerCase() }),
    onSuccess: async (res) => {
      hapticSuccess();
      setOpen(false);
      setForm({ firstName: '', lastName: '', email: '', role: assignable[0] || 'ADMIN' });
      setNotice(
        res.temporaryPassword
          ? `Invited ${res.firstName}. Temporary password: ${res.temporaryPassword}`
          : `${res.firstName} invited.`,
      );
      await queryClient.invalidateQueries({ queryKey: ['team'] });
    },
  });

  const updateRole = useMutation({
    mutationFn: ({ id, role }: { id: string; role: AssignableTeamRole }) => api.updateTeamMemberRole(id, role),
    onSuccess: async (updated) => {
      hapticSuccess();
      setNotice(`${updated.firstName} ${updated.lastName} is now ${labelFor(updated.role)}.`);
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
        <EmptyState title="Team directory unavailable" description="Only the company owner can view and manage team access." />
      </Screen>
    );
  }

  return (
    <Screen
      refreshControl={
        <RefreshControl colors={[colors.primary]} onRefresh={() => team.refetch()} refreshing={team.isRefetching} tintColor={colors.primary} />
      }>
      <PageHeading description="Manage who can approve payroll, prepare runs, or view reports." title="Team" hideTitle />
      {notice ? (
        <Card style={styles.notice}>
          <Text selectable style={styles.noticeText}>
            {notice}
          </Text>
        </Card>
      ) : null}

      {can('team.manage') && assignable.length > 0 ? (
        <Button onPress={() => setOpen((v) => !v)} title={open ? 'Cancel invite' : 'Invite teammate'} variant={open ? 'secondary' : 'primary'} />
      ) : null}

      {open && can('team.manage') && assignable.length > 0 ? (
        <Card style={styles.section}>
          <Text style={styles.sectionTitle}>Invite teammate</Text>
          <View style={styles.row}>
            <View style={styles.half}>
              <Field label="First name" onChangeText={(firstName) => setForm({ ...form, firstName })} value={form.firstName} />
            </View>
            <View style={styles.half}>
              <Field label="Last name" onChangeText={(lastName) => setForm({ ...form, lastName })} value={form.lastName} />
            </View>
          </View>
          <Field
            autoCapitalize="none"
            keyboardType="email-address"
            label="Work email"
            onChangeText={(email) => setForm({ ...form, email })}
            value={form.email}
          />
          <Text style={styles.label}>Role</Text>
          <View style={styles.roleRow}>
            {assignable.map((role) => {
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
            disabled={!form.firstName.trim() || !form.lastName.trim() || !form.email.includes('@')}
            loading={invite.isPending}
            onPress={() => invite.mutate()}
            title="Send invite"
          />
        </Card>
      ) : null}

      <ErrorMessage
        message={
          (team.error instanceof Error && team.error.message) ||
          (updateRole.error instanceof Error && updateRole.error.message) ||
          (deactivate.error instanceof Error && deactivate.error.message) ||
          null
        }
      />

      {team.isLoading ? (
        <>
          <SkeletonCard />
          <SkeletonCard />
        </>
      ) : !team.data?.length ? (
        <EmptyState title="No teammates yet" description="Invite Admin, HR, or Viewer teammates." />
      ) : (
        team.data.map((member) => {
          const editable = can('team.manage') && canManageTargetMember(user, member) && member.isActive;
          return (
            <Card key={member.id} style={styles.memberCardWrap}>
              <View style={styles.memberTop}>
                <AvatarInitials initials={`${member.firstName[0] || ''}${member.lastName[0] || ''}`} tone="blue" />
                <View style={styles.memberCopy}>
                  <Text style={styles.memberName}>
                    {member.firstName} {member.lastName}
                  </Text>
                  <Text style={styles.muted}>{member.email}</Text>
                  <Text style={styles.muted}>
                    {member.lastActiveAt ? `Last active ${formatDateTime(member.lastActiveAt)}` : 'Not signed in yet'}
                  </Text>
                  <View style={styles.badges}>
                    <Badge label={labelFor(member.role)} tone="neutral" />
                    <Badge label={member.isActive ? 'Active' : 'Deactivated'} tone={member.isActive ? 'success' : 'danger'} />
                  </View>
                </View>
                {editable ? (
                  <Pressable
                    onPress={async () => {
                      const ok = await confirmAction({
                        title: 'Deactivate teammate?',
                        message: `${member.firstName} ${member.lastName} will immediately lose workspace access.`,
                        confirmText: 'Deactivate',
                        destructive: true,
                      });
                      if (ok) deactivate.mutate(member.id);
                    }}>
                    <Text style={styles.remove}>Remove</Text>
                  </Pressable>
                ) : null}
              </View>

              {editable && assignable.length > 0 ? (
                <View style={styles.inlineRoles}>
                  {assignable.map((role) => {
                    const active = member.role === role;
                    return (
                      <Pressable
                        key={role}
                        disabled={active || updateRole.isPending}
                        onPress={() => {
                          hapticLight();
                          updateRole.mutate({ id: member.id, role });
                        }}
                        style={[styles.roleChip, active && styles.roleChipActive]}>
                        <Text style={[styles.roleText, active && styles.roleTextActive]}>{roleLabel(role)}</Text>
                      </Pressable>
                    );
                  })}
                </View>
              ) : null}
            </Card>
          );
        })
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
    inlineRoles: { borderTopColor: colors.lineSoft, borderTopWidth: 1, flexDirection: 'row', gap: 8, paddingTop: 10 },
    roleChip: {
      alignItems: 'center',
      backgroundColor: colors.surfaceWarm,
      borderColor: colors.line,
      borderRadius: 999,
      borderWidth: 1,
      flex: 1,
      paddingVertical: 8,
    },
    roleChipActive: { backgroundColor: colors.primarySoft, borderColor: colors.primary },
    roleText: { color: colors.muted, fontSize: 12, fontWeight: '700' },
    roleTextActive: { color: colors.primary },
    notice: { backgroundColor: colors.successSoft, borderColor: colors.successLine },
    noticeText: { color: colors.success, fontSize: 13, fontWeight: '700' },
    memberCardWrap: { gap: 10, padding: 14 },
    memberTop: { alignItems: 'center', flexDirection: 'row', gap: 12 },
    memberCopy: { flex: 1, gap: 3 },
    memberName: { color: colors.ink, fontSize: 15, fontWeight: '800' },
    muted: { color: colors.muted, fontSize: 12 },
    badges: { flexDirection: 'row', gap: 6, marginTop: 2 },
    remove: { color: colors.danger, fontSize: 12, fontWeight: '800' },
  });
}
