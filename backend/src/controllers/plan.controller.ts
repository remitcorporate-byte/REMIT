import { NextFunction, Request, Response } from 'express';
import config from '../config';
import { prisma } from '../lib/prisma';
import { AppError } from '../middleware/errorHandler';
import { checkPlanPayment, PLAN_REFERENCE_PREFIX } from '../plans/planPayments';
import { planState, PRICE_TIERS, tierFor } from '../plans/plans';
import { auditService } from '../services/audit.service';
import { paystackService } from '../services/paystack.service';
import { generateReference } from '../utils/formatters';

async function planFor(companyId: string) {
  const company = await prisma.company.findUnique({
    where: { id: companyId },
    select: { plan: true, planPaidUntil: true, _count: { select: { employees: { where: { isActive: true } } } } },
  });
  if (!company) throw new AppError('Company not found', 404);
  const employees = company._count.employees;
  return { ...planState(company), employees, tier: tierFor(employees), tiers: PRICE_TIERS };
}

function companyOf(req: Request) {
  if (!req.user?.companyId) throw new AppError('No company associated with this user', 400);
  return req.user.companyId;
}

// @route   GET /api/v1/company/plan
export const getPlan = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const companyId = companyOf(req);
    const [plan, payments] = await Promise.all([
      planFor(companyId),
      prisma.planPayment.findMany({
        where: { companyId, status: 'SUCCESS' },
        orderBy: { paidAt: 'desc' },
        take: 12,
        select: { id: true, amount: true, employees: true, reference: true, paidAt: true, periodStart: true, periodEnd: true },
      }),
    ]);
    res.json({ success: true, data: { ...plan, payments } });
  } catch (error) {
    next(error);
  }
};

// @desc    Open Paystack to pay for one month of Plus, at today's company size.
// @route   POST /api/v1/company/plan/checkout
export const startPlanCheckout = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const companyId = companyOf(req);
    const { employees, tier } = await planFor(companyId);
    if (!tier) throw new AppError('Your price is agreed with you. Contact Paymeo support to set it up.', 400);

    const reference = generateReference(PLAN_REFERENCE_PREFIX);
    const payment = await prisma.planPayment.create({
      data: { companyId, plan: 'PLUS', amount: tier.PLUS, employees, reference, createdById: req.user!.id },
    });
    await auditService.record({
      companyId, userId: req.user!.id, action: 'PLAN_PAYMENT_STARTED', entityType: 'PlanPayment', entityId: payment.id, metadata: { amount: payment.amount, employees },
    });

    const site = config.frontendUrls[0];
    const response = await paystackService
      .initializeTransaction({
        email: req.user!.email,
        amount: payment.amount,
        reference,
        callbackUrl: site ? `${site}/?view=plan&planReference=${reference}` : undefined,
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
      if (status !== 'success') throw new AppError('Paystack has not confirmed this payment. If you paid, Plus will turn on by itself shortly.', 400);
    }
    res.json({ success: true, data: await planFor(companyId) });
  } catch (error) {
    next(error);
  }
};
