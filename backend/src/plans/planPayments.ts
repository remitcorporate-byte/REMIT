import type { PlanPayment } from '@prisma/client';
import { prisma, type DbTransaction } from '../lib/prisma';
import { AppError } from '../middleware/errorHandler';
import { auditService } from '../services/audit.service';
import { sendEmail } from '../services/email.service';
import { notificationService } from '../services/notification.service';
import { paystackService } from '../services/paystack.service';
import { settleDeposit } from '../utils/paystackDeposit';
import { addMonths, GRACE_DAYS, lockDate, PLAN_NAME, planState, tierFor, unusedValue } from './plans';

/** Plan payments share Paystack's charge event with wallet deposits. The prefix tells them apart. */
export const PLAN_REFERENCE_PREFIX = 'PLAN';
export const isPlanReference = (reference: string) => reference.startsWith(`${PLAN_REFERENCE_PREFIX}_`);

const DAY = 24 * 60 * 60 * 1000;
const day = (date: Date) => date.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Africa/Lagos' });
const naira = (kobo: number) => `₦${(kobo / 100).toLocaleString('en-NG')}`;

/** Tells the company in the app, and its owner by email. An email problem never undoes a payment. */
async function tell(companyId: string, title: string, message: string) {
  await notificationService.notifyCompanyAdmins({ companyId, type: 'GENERAL', title, message });
  const company = await prisma.company.findUnique({ where: { id: companyId }, select: { owner: { select: { email: true } } } });
  if (company) await sendEmail({ to: company.owner.email, subject: title, text: message }).catch((error) => console.error('[Plan] Email failed:', error instanceof Error ? error.message : error));
}

/** Works out the time a payment buys. */
async function periodFor(tx: DbTransaction, payment: PlanPayment, state: ReturnType<typeof planState>, now: Date) {
  const { plan, months, amount } = payment;

  // Checkout refuses Starter while Plus is running, but a Plus payment can land in between.
  // The money still counts: it becomes Plus time at the Plus price.
  if (plan === 'STARTER' && state.plan === 'PLUS' && state.status === 'ACTIVE') {
    const start = state.paidUntil!;
    const end = new Date(start.getTime() + (amount / tierFor(payment.employees)!.PLUS) * 30 * DAY);
    return { plan: state.plan, paidUntil: end, periodStart: start, periodEnd: end };
  }

  // Or Paymeo gave Plus free in between. It stays, and the Starter time waits underneath.
  if (plan === 'STARTER' && state.status === 'OPEN') {
    return { plan: state.plan, paidUntil: null, periodStart: now, periodEnd: addMonths(now, months) };
  }

  // Renewing the same plan, early or slightly late, carries on from the old date.
  const renewing = plan === state.plan && state.paidUntil && (state.status === 'ACTIVE' || state.status === 'GRACE');
  const start = renewing ? state.paidUntil! : now;
  let end = addMonths(start, months);

  // Unused Starter time that was paid for turns into extra Plus time of the same value.
  if (plan === 'PLUS') {
    const unused = { companyId: payment.companyId, plan: 'STARTER' as const, status: 'SUCCESS' as const, convertedAt: null, periodEnd: { gt: now } };
    const value = unusedValue(await tx.planPayment.findMany({ where: unused }), now);
    end = new Date(end.getTime() + (value / amount) * (end.getTime() - start.getTime()));
    await tx.planPayment.updateMany({ where: unused, data: { convertedAt: now } });
  }
  return { plan, paidUntil: end, periodStart: start, periodEnd: end };
}

/**
 * Records a paid plan and gives the company its time. Safe to call any number of
 * times: the return page, the Paystack event and the recovery check may all arrive.
 */
export async function settlePlanPayment(reference: string, provider: { amount?: unknown; fees?: unknown; currency?: unknown }) {
  const payment = await prisma.planPayment.findUnique({ where: { reference } });
  if (!payment) throw new Error(`Unknown plan payment ${reference}`);
  if (payment.status === 'SUCCESS') return payment;
  const currency = String(provider.currency || 'NGN').toUpperCase();
  if (!settleDeposit(payment.amount, provider) || currency !== 'NGN') {
    throw new AppError('The amount paid does not match the plan price', 400);
  }

  const paidAt = new Date();
  const settled = await prisma.$transaction(async (tx) => {
    // Two payments landing together must each add their time, not overwrite one another.
    await tx.$queryRaw`SELECT "id" FROM "Company" WHERE "id" = ${payment.companyId} FOR UPDATE`;
    const claimed = await tx.planPayment.updateMany({ where: { id: payment.id, status: 'PENDING' }, data: { status: 'SUCCESS', paidAt } });
    if (claimed.count !== 1) return null;
    const company = await tx.company.findUniqueOrThrow({ where: { id: payment.companyId }, select: { plan: true, planPaidUntil: true } });
    const state = planState(company, paidAt);
    const change = await periodFor(tx, payment, state, paidAt);
    await tx.company.update({ where: { id: payment.companyId }, data: { plan: change.plan, planPaidUntil: change.paidUntil, planReminder: 0 } });
    return tx.planPayment.update({ where: { id: payment.id }, data: { periodStart: change.periodStart, periodEnd: change.periodEnd } });
  });
  if (!settled) return prisma.planPayment.findUniqueOrThrow({ where: { id: payment.id } });

  await auditService.record({
    companyId: payment.companyId, userId: payment.createdById, action: 'PLAN_PAID', entityType: 'PlanPayment', entityId: payment.id,
    metadata: { reference, amount: payment.amount, plan: payment.plan, months: payment.months, periodEnd: settled.periodEnd },
  });
  const now = await prisma.company.findUniqueOrThrow({ where: { id: payment.companyId }, select: { plan: true, planPaidUntil: true } });
  const name = PLAN_NAME[now.plan];
  await tell(payment.companyId, `Your ${name} plan is on`, `We received ${naira(payment.amount)}. Your company is on ${name}${now.planPaidUntil ? ` until ${day(now.planPaidUntil)}` : ''}.`);
  return settled;
}

/** Asks Paystack about a payment and settles it when it went through. */
export async function checkPlanPayment(reference: string) {
  const { data } = await paystackService.verifyTransaction(reference);
  const status = String(data.status || '').toLowerCase();
  if (status !== 'success') return { status };
  const payment = await prisma.planPayment.findUniqueOrThrow({ where: { reference } });
  // The mock always answers with one fixed amount.
  await settlePlanPayment(reference, process.env.USE_PAYSTACK_MOCK === 'true' ? { amount: payment.amount } : data);
  return { status };
}

/** Finds payments that went through after the customer closed the page and whose event never arrived. */
export async function recoverPlanPayments(now = new Date()) {
  const due = await prisma.planPayment.findMany({
    where: {
      status: 'PENDING',
      createdAt: { lt: new Date(now.getTime() - 2 * 60 * 1000), gt: new Date(now.getTime() - 2 * DAY) },
      OR: [{ checkedAt: null }, { checkedAt: { lt: new Date(now.getTime() - 15 * 60 * 1000) } }],
    },
    orderBy: { createdAt: 'desc' },
    take: 10,
  });
  for (const { id, reference } of due) {
    await prisma.planPayment.update({ where: { id }, data: { checkedAt: now } });
    await checkPlanPayment(reference).catch((error) => console.error(`[Plan] Could not check ${reference}:`, error instanceof Error ? error.message : error));
  }
}

/** One message a week before the plan ends, and one when it ends. */
export async function remindPlanRenewals(now = new Date()) {
  const due = await prisma.company.findMany({
    where: {
      isActive: true,
      OR: [
        { planReminder: 0, planPaidUntil: { gt: now, lte: new Date(now.getTime() + 7 * DAY) } },
        { planReminder: { lt: 2 }, planPaidUntil: { lte: now } },
      ],
    },
    select: { id: true, plan: true, planPaidUntil: true, planReminder: true },
    take: 50,
  });
  for (const company of due) {
    const ends = company.planPaidUntil!;
    const ended = ends <= now;
    const claimed = await prisma.company.updateMany({
      where: { id: company.id, planPaidUntil: ends, planReminder: company.planReminder },
      data: { planReminder: ended ? 2 : 1 },
    });
    if (claimed.count !== 1) continue;
    const name = PLAN_NAME[company.plan];
    const uses = company.plan === 'PLUS' ? 'paying people and using tax and pension' : 'paying people';
    if (ended) {
      await tell(company.id, `Your ${name} plan has ended`, `Renew by ${day(lockDate(ends))} to keep ${uses}. The owner can renew on the Plan page.`);
    } else {
      await tell(company.id, `Your ${name} plan ends on ${day(ends)}`, `Renew on the Plan page to keep ${uses}. You have ${GRACE_DAYS} extra days after it ends.`);
    }
  }
}
