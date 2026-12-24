import { beforeEach, describe, expect, it, vi } from 'vitest';
import { prisma } from '../lib/prisma';
import { assertDeductionsAllowed } from './planGuard';
import { addMonth, planState, PRICE_TIERS, planHas, tierFor } from './plans';

vi.mock('../lib/prisma', () => ({ prisma: { company: { findUnique: vi.fn() } } }));
const onPlan = (plan: string) => vi.mocked(prisma.company.findUnique).mockResolvedValue({ plan, planPaidUntil: null } as any);

describe('plan prices', () => {
  it('covers every company size once, with no gaps', () => {
    PRICE_TIERS.slice(1).forEach((tier, index) => expect(tier.from).toBe(PRICE_TIERS[index].to + 1));
  });
  it('puts a company in the right row at each edge', () => {
    expect([0, 1, 10, 11, 20, 21, 50, 51, 100].map((n) => tierFor(n)?.to)).toEqual([10, 10, 10, 20, 20, 50, 50, 100, 100]);
    expect(tierFor(101)).toBeNull();
  });
});

describe('billing dates', () => {
  const at = (value: string) => new Date(`${value}T10:00:00Z`);
  it('uses the same day next month, or the last day of a shorter one', () => {
    expect(addMonth(at('2027-01-05'))).toEqual(at('2027-02-05'));
    expect(addMonth(at('2027-01-31'))).toEqual(at('2027-02-28'));
    expect(addMonth(at('2028-01-31'))).toEqual(at('2028-02-29'));
    expect(addMonth(at('2026-12-24'))).toEqual(at('2027-01-24'));
  });
  it('runs from paid, to seven extra days, to locked', () => {
    const company = { plan: 'PLUS' as const, planPaidUntil: at('2027-02-05') };
    const on = (day: string) => { const state = planState(company, at(day)); return [state.plan, state.status]; };
    expect(on('2027-02-04')).toEqual(['PLUS', 'ACTIVE']);
    expect(on('2027-02-05')).toEqual(['PLUS', 'GRACE']);
    expect(on('2027-02-11')).toEqual(['PLUS', 'GRACE']);
    expect(on('2027-02-12')).toEqual(['STARTER', 'ENDED']);
    expect(planState({ plan: 'PLUS', planPaidUntil: null }).status).toBe('OPEN');
  });
});

describe('tax and pension need Plus', () => {
  beforeEach(() => vi.clearAllMocks());
  it('is a Plus feature', () => expect([planHas('STARTER', 'deductions'), planHas('PLUS', 'deductions')]).toEqual([false, true]));
  it('stops a Starter company switching either one on', async () => {
    onPlan('STARTER');
    for (const wanted of [{ payeEnabled: true }, { pensionEnabled: true }]) {
      await expect(assertDeductionsAllowed('c', wanted)).rejects.toMatchObject({ statusCode: 403, code: 'PLAN_UPGRADE_REQUIRED' });
    }
    await expect(assertDeductionsAllowed('c', { payeEnabled: true, pensionEnabled: true }, { payeEnabled: true })).rejects.toThrow('Plus');
  });
  it('lets a Starter company save people without deductions, or switch them off', async () => {
    onPlan('STARTER');
    await assertDeductionsAllowed('c', {});
    await assertDeductionsAllowed('c', { payeEnabled: false }, { payeEnabled: true });
    await assertDeductionsAllowed('c', { payeEnabled: true }, { payeEnabled: true });
  });
  it('lets a Plus company switch them on', async () => {
    onPlan('PLUS');
    await assertDeductionsAllowed('c', { payeEnabled: true, pensionEnabled: true });
  });
});
