import { describe, expect, it } from 'vitest';
import { Role } from '@prisma/client';
import {
  getAssignableTeamRoles,
  getPermissions,
  getRolesWithPermission,
  Permission,
  permissionValues,
  roleHasPermission,
} from './permissions';

describe('role permission matrix', () => {
  const expected: Record<Role, Permission[]> = {
    OWNER: [...permissionValues],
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
    EMPLOYEE: ['notification.read'],
  };

  for (const role of Object.keys(expected) as Role[]) {
    it(`grants the exact permission set for ${role}`, () => {
      const actual = [...getPermissions(role)].sort();
      const want = [...expected[role]].sort();
      expect(actual).toEqual(want);
      for (const permission of permissionValues) {
        expect(roleHasPermission(role, permission)).toBe(expected[role].includes(permission));
      }
    });
  }

  it('derives payroll approver roles from permissions rather than hard-coding', () => {
    expect(getRolesWithPermission('payroll.approve').sort()).toEqual(['ADMIN', 'OWNER']);
  });

  it('never lets one role below owner both prepare and approve payroll', () => {
    for (const role of ['ADMIN', 'HR', 'VIEWER', 'EMPLOYEE'] as const) {
      expect(roleHasPermission(role, 'payroll.create') && roleHasPermission(role, 'payroll.approve')).toBe(false);
    }
  });

  it('returns assignable team roles per actor role', () => {
    expect(getAssignableTeamRoles('OWNER')).toEqual(['ADMIN', 'HR', 'VIEWER']);
    for (const role of ['ADMIN', 'HR', 'VIEWER', 'EMPLOYEE'] as const) expect(getAssignableTeamRoles(role)).toEqual([]);
  });
});
