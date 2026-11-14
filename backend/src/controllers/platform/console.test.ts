import { describe, expect, it } from 'vitest';
import { assertStaffChange } from './console.controller';

describe('staff safety rules', () => {
  it('rejects self-demotion', () => expect(() => assertStaffChange('a','a',{ role: 'SUPER_ADMIN', isActive: true },{ role: 'AUDITOR' },2)).toThrow('Cannot change your own role'));
  it('rejects self-deactivation', () => expect(() => assertStaffChange('a','a',{ role: 'SUPER_ADMIN', isActive: true },{ isActive: false },2)).toThrow('Cannot change your own role'));
  it('rejects demotion of last active Super Admin', () => expect(() => assertStaffChange('a','b',{ role: 'SUPER_ADMIN', isActive: true },{ role: 'SUPPORT_AGENT' },1)).toThrow('At least one active Super Admin'));
  it('rejects deactivation of last active Super Admin', () => expect(() => assertStaffChange('a','b',{ role: 'SUPER_ADMIN', isActive: true },{ isActive: false },1)).toThrow('At least one active Super Admin'));
  it('allows change when another active Super Admin remains', () => expect(() => assertStaffChange('a','b',{ role: 'SUPER_ADMIN', isActive: true },{ isActive: false },2)).not.toThrow());
});
