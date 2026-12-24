import { PlatformRole } from '@prisma/client';

export const platformPermissions = ['overview.read', 'company.read', 'company.suspend', 'company.plan', 'payroll.read', 'transaction.read', 'support.read', 'support.manage', 'audit.read', 'staff.manage'] as const;
export type PlatformPermission = typeof platformPermissions[number];
const read: PlatformPermission[] = ['overview.read', 'company.read', 'payroll.read', 'transaction.read', 'support.read'];
const policy: Record<PlatformRole, PlatformPermission[]> = {
  SUPER_ADMIN: [...read, 'company.suspend', 'company.plan', 'support.manage', 'audit.read', 'staff.manage'],
  SUPPORT_AGENT: [...read, 'support.manage'],
  AUDITOR: [...read, 'audit.read'],
};
export const roleHasPermission = (role: PlatformRole, permission: PlatformPermission) => policy[role].includes(permission);
export const getPermissions = (role: PlatformRole) => [...policy[role]];
