import { NextFunction, Request, Response } from 'express';
import { Plan } from '@prisma/client';
import { z } from 'zod';
import config from '../config';
import { prisma } from '../lib/prisma';
import { AppError } from '../middleware/errorHandler';
import { checkPlanPayment, PLAN_REFERENCE_PREFIX } from '../plans/planPayments';
import { offersFor, planState, PRICE_TIERS, TERMS, tierFor } from '../plans/plans';
import { auditService } from '../services/audit.service';
import { paystackService } from '../services/paystack.service';
import { generateReference } from '../utils/formatters';
import { paymentCallbackUrl } from '../utils/paystackReturn';

const checkoutSchema = z.object({
  plan: z.nativeEnum(Plan),
  months: z.number().refine((value) => (TERMS as readonly number[]).includes(value)),
  /** The total the customer was shown, so a price change never surprises them at Paystack. */
  amount: z.number().int().positive(),
});

async function planFor(companyId: string) {
  const [company, discounts, payments] = await Promise.all([
    prisma.company.findUnique({
      where: { id: companyId },
      select: { plan: true, planPaidUntil: true, _count: { select: { employees: { where: { isActive: true } } } } },
    }),
    prisma.planDiscount.findMany(),
    prisma.planPayment.findMany({
      where: { companyId, status: 'SUCCESS' },
      orderBy: { paidAt: 'desc' },
      take: 12,
      select: { id: true, plan: true, amount: true, months: true, paidAt: true, periodStart: true, periodEnd: true },
    }),
  ]);
  if (!company) throw new AppError('Company not found', 404);
  const employees = company._count.employees;
  const tier = tierFor(employees);
  return { ...planState(company), employees, tier, tiers: PRICE_TIERS, offers: tier ? offersFor(tier, discounts) : [], payments };
}

function companyOf(req: Request) {
  if (!req.user?.companyId) throw new AppError('No company associated with this user', 400);
  return req.user.companyId;
}

// @route   GET /api/v1/company/plan
export const getPlan = async (req: Request, res: Response, next: NextFunction) => {
  try {
    res.json({ success: true, data: await planFor(companyOf(req)) });
  } catch (error) {
    next(error);
  }
};

// @desc    Open Paystack to pay for a plan, at today's company size and discount.
// @route   POST /api/v1/company/plan/checkout
export const startPlanCheckout = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const companyId = companyOf(req);
    const body = checkoutSchema.safeParse(req.body);
    if (!body.success) throw new AppError('Refresh the page, then choose a plan again.', 400);
    const { plan, months } = body.data;
    const current = await planFor(companyId);
    if (!current.tier) throw new AppError('Your price is agreed with you. Contact Paymeo support to set it up.', 400);
    const offer = current.offers.find((row) => row.months === months)!;
    if (offer[plan] !== body.data.amount) throw new AppError('The price has changed. Check the new price, then try again.', 409);

    if (plan === 'STARTER' && current.plan === 'PLUS') {
      if (current.status === 'OPEN' || current.status === 'ACTIVE') throw new AppError('You can move to Starter when your Plus plan ends.', 409);
      const taxed = await prisma.employee.count({ where: { companyId, isActive: true, OR: [{ payeEnabled: true }, { pensionEnabled: true }] } });
      if (taxed > 0) throw new AppError(`Switch off tax and pension for ${taxed} ${taxed === 1 ? 'employee' : 'employees'} first. Starter does not include them.`, 409);
    }

    const reference = generateReference(PLAN_REFERENCE_PREFIX);
    const payment = await prisma.planPayment.create({
      data: { companyId, plan, months, amount: offer[plan], discountPercent: offer.percent, employees: current.employees, reference, createdById: req.user!.id },
    });
    await auditService.record({
      companyId, userId: req.user!.id, action: 'PLAN_PAYMENT_STARTED', entityType: 'PlanPayment', entityId: payment.id,
      metadata: { plan, months, amount: payment.amount, discountPercent: offer.percent, employees: current.employees },
    });

    const response = await paystackService
      .initializeTransaction({
        email: req.user!.email,
        amount: payment.amount,
        reference,
        callbackUrl: paymentCallbackUrl(req, `/?view=plan&planReference=${reference}`, config.frontendUrls[0] || '', config.apiPublicUrl),
        metadata: { companyId, type: 'plan_payment' },
      })
      .catch(() => { throw new AppError('Could not open Paystack. Try again in a moment.', 502); });
    res.json({ success: true, data: { authorizationUrl: response.data.authorization_url, reference, amount: payment.amount } });
  } catch (error) {
    next(error);
  }
};

// @route   GET /api/v1/company/plan/verify/:reference
export const verifyPlanPayment = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const companyId = companyOf(req);
    const reference = req.params.reference as string;
    const payment = await prisma.planPayment.findFirst({ where: { reference, companyId } });
    if (!payment) throw new AppError('Payment not found', 404);
    if (payment.status !== 'SUCCESS') {
      const { status } = await checkPlanPayment(reference);
      if (['abandoned', 'failed', 'reversed'].includes(status)) throw new AppError('This payment was not completed. Your plan has not changed.', 400);
      if (status !== 'success') throw new AppError('Paystack has not confirmed this payment. If you paid, your plan will turn on by itself shortly.', 400);
    }
    res.json({ success: true, data: await planFor(companyId) });
  } catch (error) {
    next(error);
  }
};
