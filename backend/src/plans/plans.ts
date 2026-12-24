import type { Plan } from '@prisma/client';

const NAIRA = 100;

/** Monthly prices in kobo by how many people a company pays. Above the last row, the price is agreed. */
export const PRICE_TIERS = [
  { from: 1, to: 10, STARTER: 5_000 * NAIRA, PLUS: 8_000 * NAIRA },
  { from: 11, to: 20, STARTER: 9_000 * NAIRA, PLUS: 15_000 * NAIRA },
  { from: 21, to: 50, STARTER: 18_000 * NAIRA, PLUS: 30_000 * NAIRA },
  { from: 51, to: 100, STARTER: 32_000 * NAIRA, PLUS: 50_000 * NAIRA },
] as const;

export const PLAN_FEATURES = {
  STARTER: [],
  PLUS: ['deductions'],
} as const satisfies Record<Plan, readonly string[]>;

export type PlanFeature = (typeof PLAN_FEATURES)['PLUS'][number];

export const planHas = (plan: Plan, feature: PlanFeature) => (PLAN_FEATURES[plan] as readonly string[]).includes(feature);

/** The row a company falls in, or null when its price is agreed separately. */
export const tierFor = (employees: number) => PRICE_TIERS.find((tier) => employees <= tier.to) ?? null;

/** How long Plus keeps working after the paid month ends. */
export const GRACE_DAYS = 7;
export const lockDate = (paidUntil: Date) => new Date(paidUntil.getTime() + GRACE_DAYS * 24 * 60 * 60 * 1000);

/** The same day next month, or the last day of a shorter month. */
export function addMonth(date: Date) {
  const next = new Date(date);
  next.setUTCMonth(next.getUTCMonth() + 1);
  if (next.getUTCDate() !== date.getUTCDate()) next.setUTCDate(0);
  return next;
}

export type PlanStatus = 'STARTER' | 'OPEN' | 'ACTIVE' | 'GRACE' | 'ENDED';

/**
 * What a company can use right now. OPEN is Plus given by Paymeo with no end date.
 * `plan` is the one that counts: it falls back to Starter once the extra days run out.
 */
export function planState(company: { plan: Plan; planPaidUntil: Date | null }, now = new Date()): { plan: Plan; status: PlanStatus; paidUntil: Date | null; locksOn: Date | null } {
  const { plan, planPaidUntil: paidUntil } = company;
  if (plan === 'STARTER') return { plan, status: 'STARTER', paidUntil: null, locksOn: null };
  if (!paidUntil) return { plan, status: 'OPEN', paidUntil, locksOn: null };
  const locksOn = lockDate(paidUntil);
  if (now < paidUntil) return { plan, status: 'ACTIVE', paidUntil, locksOn };
  return now < locksOn ? { plan, status: 'GRACE', paidUntil, locksOn } : { plan: 'STARTER', status: 'ENDED', paidUntil, locksOn };
}
