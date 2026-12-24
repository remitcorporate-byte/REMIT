import { beforeEach, describe, expect, it, vi } from 'vitest';
import { prisma } from '../lib/prisma';
import { assertDeductionsAllowed } from './planGuard';
import { addMonths, planState, PRICE_TIERS, termPrice, tierFor, unusedValue } from './plans';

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

describe('paying ahead', () => {
  it('rounds a discounted price to a whole naira', () => {
    expect(termPrice(500_000, 12, 15)).toBe(5_100_000);
    expect(termPrice(500_000, 3, 7)).toBe(1_395_000);
    expect(termPrice(800_100, 3, 3) % 100).toBe(0);
  });
  it('values only the time that is left', () => {
    const day = (n: number) => new Date(Date.UTC(2027, 0, n));
    const paid = (from: number, to: number) => ({ amount: 1000, periodStart: day(from), periodEnd: day(to) });
    expect(unusedValue([paid(1, 11)], day(6))).toBe(500);
    expect(unusedValue([paid(1, 11), paid(11, 21)], day(6))).toBe(1500);
    expect(unusedValue([paid(1, 11)], day(12))).toBe(0);
  });
});

describe('billing dates', () => {
  const at = (value: string) => new Date(`${value}T10:00:00Z`);
  it('uses the same day next month, or the last day of a shorter one', () => {
    expect(addMonths(at('2027-01-05'), 1)).toEqual(at('2027-02-05'));
    expect(addMonths(at('2027-01-31'), 1)).toEqual(at('2027-02-28'));
    expect(addMonths(at('2028-01-31'), 1)).toEqual(at('2028-02-29'));
    expect(addMonths(at('2026-08-31'), 6)).toEqual(at('2027-02-28'));
    expect(addMonths(at('2028-02-29'), 12)).toEqual(at('2029-02-28'));
    expect(addMonths(at('2026-12-24'), 1)).toEqual(at('2027-01-24'));
  });
  it('runs from paid, to seven extra days, to locked', () => {
    const company = { plan: 'PLUS' as const, planPaidUntil: at('2027-02-05') };
    const on = (day: string) => { const state = planState(company, at(day)); return [state.hasPlus, state.status]; };
    expect(on('2027-02-04')).toEqual([true, 'ACTIVE']);
    expect(on('2027-02-05')).toEqual([true, 'GRACE']);
    expect(on('2027-02-11')).toEqual([true, 'GRACE']);
    expect(on('2027-02-12')).toEqual([false, 'ENDED']);
    expect(planState({ plan: 'PLUS', planPaidUntil: null }).status).toBe('OPEN');
    expect(planState({ plan: 'STARTER', planPaidUntil: null })).toMatchObject({ status: 'UNPAID', usable: false, hasPlus: false });
  });
});

describe('tax and pension need Plus', () => {
  beforeEach(() => vi.clearAllMocks());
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
