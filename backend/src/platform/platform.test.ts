import { describe, expect, it } from 'vitest';
import { platformPermissions, roleHasPermission } from './permissions';
import { platformToken, verifyPlatformToken, platformAbsoluteMs, platformIdleMs } from './tokens';
import { generateAccessToken, verifyAccessToken, hashToken } from '../auth/tokens';
import { verifyHashedCode } from '../auth/otp';

describe('platform identity boundary', () => {
  it('rejects tenant tokens at the console and platform tokens at tenant routes', () => {
    const tenant = generateAccessToken({ sub: 'tenant', sid: 'tenant-session', role: 'OWNER' });
    const staff = platformToken('staff', 'staff-session');
    expect(() => verifyPlatformToken(tenant)).toThrow();
    expect(() => verifyAccessToken(staff)).toThrow();
    expect(verifyPlatformToken(staff).sub).toBe('staff');
  });
  it('has eight-hour absolute and thirty-minute idle limits', () => {
    expect(platformAbsoluteMs).toBe(8 * 3600000);
    expect(platformIdleMs).toBe(30 * 60000);
  });
});
describe('role policy for every endpoint group', () => {
  const expected: Record<string, string[]> = {
    SUPER_ADMIN: [...platformPermissions],
    SUPPORT_AGENT: ['overview.read','company.read','payroll.read','transaction.read','support.read','support.manage'],
    AUDITOR: ['overview.read','company.read','payroll.read','transaction.read','support.read','audit.read'],
  };
  for (const role of ['SUPER_ADMIN','SUPPORT_AGENT','AUDITOR'] as const) for (const permission of platformPermissions) {
    it(`${role} ${permission}`, () => expect(roleHasPermission(role, permission)).toBe(expected[role].includes(permission)));
  }
});
describe('one-time code rules', () => {
  const codeHash = hashToken('123456');
  it('rejects expiry', () => expect(verifyHashedCode({ provided: '123456', codeHash, expiresAt: new Date(0), attempts: 0 }).reason).toBe('expired'));
  it('rejects five attempts', () => expect(verifyHashedCode({ provided: '123456', codeHash, expiresAt: new Date(Date.now() + 60000), attempts: 5 }).reason).toBe('attempts'));
  it('accepts the correct unused code', () => expect(verifyHashedCode({ provided: '123456', codeHash, expiresAt: new Date(Date.now() + 60000), attempts: 0 }).ok).toBe(true));
});
