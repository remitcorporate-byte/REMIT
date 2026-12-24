import type { Plan } from '@prisma/client';

const NAIRA = 100;
const DAY = 24 * 60 * 60 * 1000;

export const PLAN_NAME: Record<Plan, string> = { STARTER: 'Starter', PLUS: 'Plus' };

/** Monthly prices in kobo by how many people a company pays. Above the last row, the price is agreed. */
export const PRICE_TIERS = [
  { from: 1, to: 10, STARTER: 5_000 * NAIRA, PLUS: 8_000 * NAIRA },
  { from: 11, to: 20, STARTER: 9_000 * NAIRA, PLUS: 15_000 * NAIRA },
  { from: 21, to: 50, STARTER: 18_000 * NAIRA, PLUS: 30_000 * NAIRA },
  { from: 51, to: 100, STARTER: 32_000 * NAIRA, PLUS: 50_000 * NAIRA },
] as const;

export type PriceTier = (typeof PRICE_TIERS)[number];

/** The row a company falls in, or null when its price is agreed separately. */
export const tierFor = (employees: number): PriceTier | null => PRICE_TIERS.find((tier) => employees <= tier.to) ?? null;

/** How many months can be paid at once. Staff set the discount on all but one month. */
export const DISCOUNT_TERMS = [3, 6, 12] as const;
export const TERMS = [1, ...DISCOUNT_TERMS] as const;
export const MAX_DISCOUNT = 50;

/** The full price for a term, rounded to a whole naira. */
export const termPrice = (monthly: number, months: number, percent: number) =>
  Math.round((monthly * months * (100 - percent)) / 100 / NAIRA) * NAIRA;

export function offersFor(tier: PriceTier, discounts: Array<{ months: number; percent: number }>) {
  return TERMS.map((months) => {
    const percent = discounts.find((row) => row.months === months)?.percent ?? 0;
    return { months, percent, STARTER: termPrice(tier.STARTER, months, percent), PLUS: termPrice(tier.PLUS, months, percent) };
  });
}

/** How long a plan keeps working after the paid time ends. */
export const GRACE_DAYS = 7;
export const lockDate = (paidUntil: Date) => new Date(paidUntil.getTime() + GRACE_DAYS * DAY);

/** The same day some months later, or the last day of a shorter month. */
export function addMonths(date: Date, months: number) {
  const next = new Date(date);
  next.setUTCMonth(next.getUTCMonth() + months);
  if (next.getUTCDate() !== date.getUTCDate()) next.setUTCDate(0);
  return next;
}

/** What unused paid time is worth, in kobo. */
export function unusedValue(payments: Array<{ amount: number; periodStart: Date | null; periodEnd: Date | null }>, now: Date) {
  return payments.reduce((sum, { amount, periodStart, periodEnd }) => {
    if (!periodStart || !periodEnd || periodEnd <= now || periodEnd <= periodStart) return sum;
    const left = periodEnd.getTime() - Math.max(periodStart.getTime(), now.getTime());
    return sum + (amount * left) / (periodEnd.getTime() - periodStart.getTime());
  }, 0);
}

export type PlanStatus = 'UNPAID' | 'OPEN' | 'ACTIVE' | 'GRACE' | 'ENDED';

/**
 * What a company can use right now. UNPAID has never paid. OPEN is Plus given by
 * Paymeo with no end date. `usable` is what payroll needs; `hasPlus` is what tax and
 * pension need.
 */
export function planState(company: { plan: Plan; planPaidUntil: Date | null }, now = new Date()) {
  const { plan, planPaidUntil: paidUntil } = company;
  const locksOn = paidUntil ? lockDate(paidUntil) : null;
  const status: PlanStatus = !paidUntil || !locksOn
    ? plan === 'PLUS' ? 'OPEN' : 'UNPAID'
    : now < paidUntil ? 'ACTIVE' : now < locksOn ? 'GRACE' : 'ENDED';
  const usable = status !== 'UNPAID' && status !== 'ENDED';
  return { plan, status, paidUntil, locksOn, usable, hasPlus: usable && plan === 'PLUS' };
}
