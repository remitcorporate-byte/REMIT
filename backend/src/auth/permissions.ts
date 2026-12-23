import { Role } from '@prisma/client';

export const permissionValues = [
  'dashboard.read',
  'company.read',
  'company.manage',
  'system.read',
  'team.read',
  'team.manage',
  'employee.read',
  'employee.manage',
  'bank.verify',
  'wallet.read',
  'wallet.fund',
  'payroll.read',
  'payroll.create',
  'payroll.update',
  'payroll.submit',
  'payroll.approve',
  'payroll.cancel',
  'payroll.retry',
  'payroll.export',
  'transaction.read',
  'transaction.export',
  'notification.read',
  'support.read',
  'support.create',
  'support.reply',
  'support.close',
  'audit.read',
] as const;

export type Permission = (typeof permissionValues)[number];

const rolePermissions: Record<Role, readonly Permission[]> = {
  OWNER: [...permissionValues],
  // The manager who decides payroll. Deliberately cannot prepare a run or edit
  // employees, so no single non-owner can both create a payment and release it.
  ADMIN: [
    'dashboard.read',
    'company.read',
    'employee.read',
    'wallet.read',
    'payroll.read',
    'payroll.approve',
    'payroll.cancel',
    'payroll.export',
    'transaction.read',
    'transaction.export',
    'notification.read',
    'support.read',
    'support.create',
    'support.reply',
    'support.close',
    'audit.read',
  ],
  HR: [
    'dashboard.read',
    'company.read',
    'employee.read',
    'employee.manage',
    'bank.verify',
    'wallet.read',
    'wallet.fund',
    'payroll.read',
    'payroll.create',
    'payroll.update',
    'payroll.submit',
    'payroll.cancel',
    'payroll.retry',
    'payroll.export',
    'transaction.read',
    'transaction.export',
    'notification.read',
    'support.read',
    'support.create',
    'support.reply',
    'support.close',
  ],
  VIEWER: [
    'dashboard.read',
    'company.read',
    'payroll.read',
    'payroll.export',
    'transaction.read',
    'transaction.export',
    'notification.read',
    'support.read',
  ],
  // Reserved for a future employee portal. It deliberately receives no
  // company payroll, wallet, employee-directory, or team permissions.
  EMPLOYEE: ['notification.read'],
};

const allRoles = Object.keys(rolePermissions) as Role[];

export function getPermissions(role: Role): Permission[] {
  return [...rolePermissions[role]];
}

export function roleHasPermission(role: Role, permission: Permission): boolean {
  return rolePermissions[role].includes(permission);
}

export function getRolesWithPermission(permission: Permission): Role[] {
  return allRoles.filter((role) => rolePermissions[role].includes(permission));
}

export function getAssignableTeamRoles(actorRole: Role): Role[] {
  return actorRole === 'OWNER' ? ['ADMIN', 'HR', 'VIEWER'] : [];
}
