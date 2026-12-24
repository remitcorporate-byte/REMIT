import { prisma } from '../lib/prisma';
import { AppError } from '../middleware/errorHandler';
import { auditService } from '../services/audit.service';
import { sendEmail } from '../services/email.service';
import { notificationService } from '../services/notification.service';
import { paystackService } from '../services/paystack.service';
import { settleDeposit } from '../utils/paystackDeposit';
import { addMonth, GRACE_DAYS, lockDate, planState } from './plans';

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

/**
 * Records a paid plan and gives the company its month. Safe to call any number of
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
    // Two payments landing together must each add a month, not overwrite one another.
    await tx.$queryRaw`SELECT "id" FROM "Company" WHERE "id" = ${payment.companyId} FOR UPDATE`;
    const claimed = await tx.planPayment.updateMany({ where: { id: payment.id, status: 'PENDING' }, data: { status: 'SUCCESS', paidAt } });
    if (claimed.count !== 1) return null;
    const company = await tx.company.findUniqueOrThrow({ where: { id: payment.companyId }, select: { plan: true, planPaidUntil: true } });
    // An early or slightly late renewal carries on from the old date. Otherwise the month starts today.
    const { status } = planState(company, paidAt);
    const periodStart = company.planPaidUntil && (status === 'ACTIVE' || status === 'GRACE') ? company.planPaidUntil : paidAt;
    const periodEnd = addMonth(periodStart);
    await tx.company.update({ where: { id: payment.companyId }, data: { plan: payment.plan, planPaidUntil: periodEnd, planReminder: 0 } });
    return tx.planPayment.update({ where: { id: payment.id }, data: { periodStart, periodEnd } });
  });
  if (!settled) return prisma.planPayment.findUniqueOrThrow({ where: { id: payment.id } });

  await auditService.record({
    companyId: payment.companyId, userId: payment.createdById, action: 'PLAN_PAID', entityType: 'PlanPayment', entityId: payment.id,
    metadata: { reference, amount: payment.amount, plan: payment.plan, periodEnd: settled.periodEnd },
  });
  await tell(payment.companyId, 'Your Plus plan is on', `We received ${naira(payment.amount)}. Your company is on Plus until ${day(settled.periodEnd!)}.`);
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
      plan: 'PLUS',
      OR: [
        { planReminder: 0, planPaidUntil: { gt: now, lte: new Date(now.getTime() + 7 * DAY) } },
        { planReminder: { lt: 2 }, planPaidUntil: { lte: now } },
      ],
    },
    select: { id: true, planPaidUntil: true, planReminder: true },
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
    if (ended) {
      await tell(company.id, 'Your Plus plan has ended', `Renew by ${day(lockDate(ends))} to keep using tax and pension. The owner can renew on the Plan page.`);
    } else {
      await tell(company.id, `Your Plus plan ends on ${day(ends)}`, `Renew on the Plan page to keep using tax and pension. You have ${GRACE_DAYS} extra days after it ends.`);
    }
  }
}
