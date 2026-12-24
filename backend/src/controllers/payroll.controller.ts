import crypto from 'node:crypto';
import { prisma, type DbTransaction } from '../lib/prisma';
import { releaseFunds, reserveFunds } from '../services/walletReservation';
import { Request, Response, NextFunction } from 'express';
import { PayrollStatus, Prisma } from '@prisma/client';
import { z } from 'zod';
import { AppError } from '../middleware/errorHandler';
import { getPaginationParams, paginatedResponse } from '../utils/formatters';
import { payrollQueue } from '../queues/payroll.queue';
import { auditService } from '../services/audit.service';
import config from '../config';
import { hashToken } from '../auth/tokens';
import { sendEmail } from '../services/email.service';
import { verifyHashedCode } from '../auth/otp';
import { payrollLine, walletCost } from '../payroll/payrollMoney';
import { assertPayrollAllowed } from '../plans/planGuard';
import { visibleIdentifier } from './employee.controller';
import { decryptField } from '../utils/crypto';
import { getRolesWithPermission, roleHasPermission } from '../auth/permissions';


const payrollInputSchema = z.object({
  scheduledDate: z.string().datetime('Invalid date format'),
  employeeIds: z.array(z.string().uuid()).min(1, 'At least one employee required'),
  note: z.string().optional(),
});

const updatePayrollSchema = payrollInputSchema.partial().refine(
  (body) => body.scheduledDate || body.employeeIds || body.note !== undefined,
  'At least one payroll field is required'
);

async function buildPayrollData(companyId: string, employeeIds: string[]) {
  const employees = await prisma.employee.findMany({
    where: { id: { in: employeeIds }, companyId, isActive: true },
  });

  if (employees.length !== employeeIds.length) {
    throw new AppError('One or more employees are invalid or inactive', 400);
  }
  await assertPayrollAllowed(companyId, employees);

  const rows = employees.map(payrollLine);
  return {
    rows,
    totals: {
      totalAmount: rows.reduce((sum, row) => sum + row.amount, 0),
      serviceFee: rows.reduce((sum, row) => sum + row.serviceFee, 0),
      employeeCount: rows.length,
    },
  };
}

async function insufficientBalance(tx: DbTransaction, companyId: string, required: number) {
  const wallet = await tx.wallet.findUnique({ where: { companyId } });
  const available = wallet ? wallet.balance - wallet.reservedBalance : 0;
  return new AppError(`Insufficient wallet balance. This payroll needs NGN ${naira(required)} including any fee, and NGN ${naira(available)} is available.`, 400);
}

const changedMeanwhile = () =>
  new AppError('This payroll was just changed by someone else. Refresh and check it before trying again.', 409);

type TaxFields = { grossAmount: number | null; payeAmount: number; employeePension: number; employerPension: number };

/** Someone who may not see salaries gets what was sent, not what was earned or withheld. */
function withoutPayDetails<T extends TaxFields>({ grossAmount: _g, payeAmount: _p, employeePension: _e, employerPension: _r, ...row }: T) {
  return row;
}

/** Withheld money stays in the company's wallet; the company pays it on. This says how much. */
function deductionTotals(rows: TaxFields[]) {
  const total = (pick: (row: TaxFields) => number) => rows.reduce((sum, row) => sum + pick(row), 0);
  return {
    paye: total((row) => row.payeAmount),
    employeePension: total((row) => row.employeePension),
    employerPension: total((row) => row.employerPension),
  };
}

const naira = (kobo: number) => (kobo / 100).toFixed(2);

function sendCsv(res: Response, filename: string, rows: unknown[][]) {
  // A leading = + - or @ would run as a formula when the file opens in Excel.
  const cell = (value: unknown) => `"${String(value ?? '').replace(/^([=+\-@\t\r])/, "'$1").replace(/"/g, '""')}"`;
  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.send(rows.map((row) => row.map(cell).join(',')).join('\n'));
}

/** `forPayslips` adds encrypted tax and pension numbers: decrypt them with visibleIdentifier before replying. */
function payrollInclude(includeEmployeeDetails = true, forPayslips = false) {
  return {
    createdBy: { select: { id: true, firstName: true, lastName: true, email: true } },
    approvedBy: { select: { id: true, firstName: true, lastName: true, email: true } },
    payrollEmployees: {
      orderBy: { createdAt: 'asc' as const },
      include: {
        employee: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            ...(includeEmployeeDetails
              ? {
                  email: true,
                  salary: true,
                  position: true,
                  department: true,
                  paymentFrequency: true,
                }
              : {}),
            ...(forPayslips ? { taxId: true, pensionProvider: true, pensionPin: true } : {}),
            bankName: true,
            accountNumberLast4: true,
            accountName: true,
          },
        },
        transaction: {
          select: {
            id: true,
            status: true,
            paystackReference: true,
            paystackTransferId: true,
            createdAt: true,
            updatedAt: true,
          },
        },
      },
    },
  };
}

export const createPayrollDraft = async (req: Request, res: Response, next: NextFunction) => {
  try {
    if (!req.user?.companyId) throw new AppError('No company associated with this user', 400);

    const body = payrollInputSchema.parse(req.body);
    const { rows, totals } = await buildPayrollData(req.user.companyId, body.employeeIds);

    const payroll = await prisma.payroll.create({
      data: {
        companyId: req.user.companyId,
        createdById: req.user.id,
        scheduledDate: new Date(body.scheduledDate),
        status: 'DRAFT',
        ...totals,
        note: body.note,
        payrollEmployees: { create: rows },
      },
      include: payrollInclude(),
    });

    await auditService.record({
      companyId: req.user.companyId,
      userId: req.user.id,
      action: 'PAYROLL_DRAFT_CREATED',
      entityType: 'Payroll',
      entityId: payroll.id,
      metadata: totals,
    });

    res.status(201).json({ success: true, data: payroll });
  } catch (error) {
    if (error instanceof z.ZodError) return next(new AppError(error.errors.map((e) => e.message).join(', '), 400));
    next(error);
  }
};

export const schedulePayroll = async (req: Request, res: Response, next: NextFunction) => {
  try {
    if (!req.user?.companyId) throw new AppError('No company associated with this user', 400);

    res.status(410).json({
      success: false,
      error: 'Direct payroll scheduling has been removed. Create a draft, submit it, and approve it through the controlled workflow.',
      replacement: {
        createDraft: 'POST /api/v1/payrolls/drafts',
        submit: 'PUT /api/v1/payrolls/:id/submit',
        approve: 'PUT /api/v1/payrolls/:id/approve',
      },
    });
  } catch (error) {
    next(error);
  }
};

export const updatePayrollDraft = async (req: Request, res: Response, next: NextFunction) => {
  try {
    if (!req.user?.companyId) throw new AppError('No company associated with this user', 400);

    const body = updatePayrollSchema.parse(req.body);
    const existing = await prisma.payroll.findFirst({
      where: { id: req.params.id as string, companyId: req.user.companyId },
      include: { payrollEmployees: true },
    });

    if (!existing) throw new AppError('Payroll not found', 404);
    if (existing.status !== 'DRAFT') throw new AppError(`Cannot edit payroll with status: ${existing.status}`, 400);

    const built = body.employeeIds ? await buildPayrollData(req.user.companyId, body.employeeIds) : null;

    const payroll = await prisma.$transaction(async (tx) => {
      if (built) {
        await tx.payrollEmployee.deleteMany({ where: { payrollId: existing.id } });
      }

      return tx.payroll.update({
        where: { id: existing.id },
        data: {
          ...(body.scheduledDate && { scheduledDate: new Date(body.scheduledDate) }),
          ...(body.note !== undefined && { note: body.note }),
          ...(built && { ...built.totals, payrollEmployees: { create: built.rows } }),
        },
        include: payrollInclude(),
      });
    });

    await auditService.record({
      companyId: req.user.companyId,
      userId: req.user.id,
      action: 'PAYROLL_DRAFT_UPDATED',
      entityType: 'Payroll',
      entityId: payroll.id,
      metadata: { totalAmount: payroll.totalAmount, serviceFee: payroll.serviceFee, employeeCount: payroll.employeeCount },
    });

    res.json({ success: true, data: payroll });
  } catch (error) {
    if (error instanceof z.ZodError) return next(new AppError(error.errors.map((e) => e.message).join(', '), 400));
    next(error);
  }
};

export const submitPayroll = async (req: Request, res: Response, next: NextFunction) => {
  try {
    if (!req.user?.companyId) throw new AppError('No company associated with this user', 400);

    const payroll = await prisma.payroll.findFirst({
      where: { id: req.params.id as string, companyId: req.user.companyId },
    });

    if (!payroll) throw new AppError('Payroll not found', 404);
    if (payroll.status !== 'DRAFT') throw new AppError(`Cannot submit payroll with status: ${payroll.status}`, 400);
    // A draft made before the plan ended must not go out after it.
    await assertPayrollAllowed(req.user.companyId);

    const submitted = await prisma.payroll.updateMany({
      where: { id: payroll.id, status: 'DRAFT' },
      data: { status: 'PENDING_APPROVAL', submittedAt: new Date() },
    });
    if (submitted.count !== 1) throw changedMeanwhile();
    const updated = await prisma.payroll.findUniqueOrThrow({ where: { id: payroll.id }, include: payrollInclude() });

    await auditService.record({
      companyId: req.user.companyId,
      userId: req.user.id,
      action: 'PAYROLL_SUBMITTED',
      entityType: 'Payroll',
      entityId: payroll.id,
      metadata: { totalAmount: payroll.totalAmount, serviceFee: payroll.serviceFee, employeeCount: payroll.employeeCount },
    });

    res.json({ success: true, data: updated });
  } catch (error) {
    next(error);
  }
};

export const approvePayroll = async (req: Request, res: Response, next: NextFunction) => {
  try {
    if (!req.user?.companyId) throw new AppError('No company associated with this user', 400);

    const payroll = await prisma.payroll.findFirst({
      where: { id: req.params.id as string, companyId: req.user.companyId },
    });

    if (!payroll) throw new AppError('Payroll not found', 404);
    if (payroll.status !== 'PENDING_APPROVAL') {
      throw new AppError(`Cannot approve payroll with status: ${payroll.status}`, 400);
    }

    if (payroll.createdById === req.user.id) {
      const otherApproverCount = await prisma.user.count({
        where: {
          companyId: req.user.companyId,
          id: { not: req.user.id },
          isActive: true,
          role: { in: getRolesWithPermission('payroll.approve') },
        },
      });

      if (otherApproverCount > 0) {
        throw new AppError('Payroll must be approved by a different authorized team member', 400);
      }
    }

    if (config.auth.requireApprovalOtp) {
      const code = z.string().regex(/^\d{6}$/).safeParse(req.body?.code);
      if (!code.success) throw new AppError('Approval code is required', 400);
      const otp = await prisma.oneTimeCode.findFirst({ where: { userId: req.user.id, purpose: 'PAYROLL_APPROVAL', consumedAt: null, expiresAt: { gt: new Date() }, metadata: { path: ['payrollId'], equals: payroll.id }, attempts: { lt: 5 } }, orderBy: { createdAt: 'desc' } });
      if (!otp) {
        await auditService.record({ companyId: req.user.companyId, userId: req.user.id, action: 'APPROVAL_CODE_FAILED', entityType: 'Payroll', entityId: payroll.id, metadata: { reason: 'expired_or_attempt_limit' } });
        throw new AppError('Approval code expired or unavailable', 400);
      }
      const checked = verifyHashedCode({ provided: code.data, codeHash: otp.codeHash, expiresAt: otp.expiresAt, attempts: otp.attempts });
      if (!checked.ok) {
        await prisma.oneTimeCode.updateMany({ where: { id: otp.id, attempts: { lt: 5 }, consumedAt: null }, data: { attempts: { increment: 1 } } });
        await auditService.record({ companyId: req.user.companyId, userId: req.user.id, action: 'APPROVAL_CODE_FAILED', entityType: 'Payroll', entityId: payroll.id });
        throw new AppError('Invalid approval code', 400);
      }
      const consumed = await prisma.oneTimeCode.updateMany({ where: { id: otp.id, consumedAt: null, attempts: { lt: 5 } }, data: { consumedAt: new Date() } });
      // Two concurrent approvals with the same code: only one may consume it.
      if (consumed.count !== 1) throw new AppError('Approval code already used', 400);
      await auditService.record({ companyId: req.user.companyId, userId: req.user.id, action: 'APPROVAL_CODE_USED', entityType: 'Payroll', entityId: payroll.id });
    }

    const approver = { companyId: req.user.companyId, id: req.user.id };
    const updated = await prisma.$transaction(async (tx) => {
      // Claiming the status first means only one approval or cancellation can win.
      const claimed = await tx.payroll.updateMany({
        where: { id: payroll.id, status: 'PENDING_APPROVAL' },
        data: { status: 'SCHEDULED', approvedAt: new Date(), approvedById: approver.id },
      });
      if (claimed.count !== 1) throw changedMeanwhile();
      if (!(await reserveFunds(tx, approver.companyId, payroll.totalDebit))) {
        throw await insufficientBalance(tx, approver.companyId, payroll.totalDebit);
      }
      return tx.payroll.findUniqueOrThrow({ where: { id: payroll.id }, include: payrollInclude() });
    });

    await auditService.record({
      companyId: req.user.companyId,
      userId: req.user.id,
      action: 'PAYROLL_APPROVED',
      entityType: 'Payroll',
      entityId: payroll.id,
      metadata: { totalAmount: payroll.totalAmount, serviceFee: payroll.serviceFee, employeeCount: payroll.employeeCount },
    });

    if (updated.scheduledDate <= new Date()) {
      await payrollQueue.add('process-payroll', { payrollId: updated.id, companyId: req.user.companyId }, { jobId: updated.id });
    }

    res.json({ success: true, data: updated });
  } catch (error) {
    next(error);
  }
};

export const issueApprovalCode = async (req: Request, res: Response, next: NextFunction) => {
  try {
    if (!req.user?.companyId) throw new AppError('No company associated with this user', 400);
    const payroll = await prisma.payroll.findFirst({ where: { id: req.params.id as string, companyId: req.user.companyId } });
    if (!payroll) throw new AppError('Payroll not found', 404);
    if (payroll.status !== 'PENDING_APPROVAL') throw new AppError(`Cannot approve payroll with status: ${payroll.status}`, 400);
    if (!config.auth.requireApprovalOtp) return res.json({ success: true, data: { required: false } });
    // Each new code resets the 5-attempt budget, so cap issuance to keep guessing bounded.
    const recentCodes = await prisma.oneTimeCode.count({ where: { userId: req.user.id, purpose: 'PAYROLL_APPROVAL', createdAt: { gt: new Date(Date.now() - 60 * 60 * 1000) } } });
    if (recentCodes >= 5) throw new AppError('Too many approval codes requested. Try again in an hour.', 429);
    const code = crypto.randomInt(100000, 1000000).toString();
    await prisma.oneTimeCode.updateMany({ where: { userId: req.user.id, purpose: 'PAYROLL_APPROVAL', consumedAt: null }, data: { consumedAt: new Date() } });
    await prisma.oneTimeCode.create({ data: { userId: req.user.id, purpose: 'PAYROLL_APPROVAL', codeHash: hashToken(code), expiresAt: new Date(Date.now() + 10 * 60 * 1000), metadata: { payrollId: payroll.id } } });
    await sendEmail({ to: req.user.email, subject: 'Paymeo payroll approval code', text: `Your payroll approval code is ${code}. It expires in 10 minutes.` });
    await auditService.record({ companyId: req.user.companyId, userId: req.user.id, action: 'APPROVAL_CODE_ISSUED', entityType: 'Payroll', entityId: payroll.id });
    res.json({ success: true, data: { required: true, expiresIn: 600 } });
  } catch (error) { next(error); }
};

export const getPayrolls = async (req: Request, res: Response, next: NextFunction) => {
  try {
    if (!req.user?.companyId) throw new AppError('No company associated with this user', 400);

    const { skip, take, page, limit } = getPaginationParams(
      Number(req.query.page) || 1,
      Number(req.query.limit) || 10
    );
    const status = req.query.status as string | undefined;
    if (status && !Object.values(PayrollStatus).includes(status as PayrollStatus)) {
      throw new AppError(`Invalid payroll status: ${status}`, 400);
    }
    const where: Prisma.PayrollWhereInput = {
      companyId: req.user.companyId,
      ...(status && { status: status as PayrollStatus }),
    };

    const [payrolls, total] = await Promise.all([
      prisma.payroll.findMany({
        where,
        skip,
        take,
        orderBy: { scheduledDate: 'desc' },
        include: { _count: { select: { payrollEmployees: true } } },
      }),
      prisma.payroll.count({ where }),
    ]);

    res.json(paginatedResponse(payrolls, total, page, limit));
  } catch (error) {
    next(error);
  }
};

export const getPayroll = async (req: Request, res: Response, next: NextFunction) => {
  try {
    if (!req.user?.companyId) throw new AppError('No company associated with this user', 400);

    const includeEmployeeDetails = roleHasPermission(req.user.role, 'employee.read');
    const payroll = await prisma.payroll.findFirst({
      where: { id: req.params.id as string, companyId: req.user.companyId },
      include: {
        ...payrollInclude(includeEmployeeDetails, includeEmployeeDetails),
        company: { select: { name: true, address: true } },
      },
    });

    if (!payroll) throw new AppError('Payroll not found', 404);
    const { role } = req.user;
    res.json({
      success: true,
      data: includeEmployeeDetails
        ? {
            ...payroll,
            deductions: deductionTotals(payroll.payrollEmployees),
            payrollEmployees: payroll.payrollEmployees.map((row) => ({
              ...row,
              employee: {
                ...row.employee,
                taxId: visibleIdentifier(row.employee.taxId, role),
                pensionPin: visibleIdentifier(row.employee.pensionPin, role),
              },
            })),
          }
        : { ...payroll, payrollEmployees: payroll.payrollEmployees.map(withoutPayDetails) },
    });
  } catch (error) {
    next(error);
  }
};

export const cancelPayroll = async (req: Request, res: Response, next: NextFunction) => {
  try {
    if (!req.user?.companyId) throw new AppError('No company associated with this user', 400);

    const payroll = await prisma.payroll.findFirst({
      where: { id: req.params.id as string, companyId: req.user.companyId },
    });

    if (!payroll) throw new AppError('Payroll not found', 404);
    if (!['DRAFT', 'PENDING_APPROVAL', 'SCHEDULED'].includes(payroll.status)) {
      throw new AppError(`Cannot cancel payroll with status: ${payroll.status}`, 400);
    }

    const updated = await prisma.$transaction(async (tx) => {
      const claimed = await tx.payroll.updateMany({
        where: { id: payroll.id, status: payroll.status },
        data: { status: 'CANCELLED', cancelledAt: new Date() },
      });
      if (claimed.count !== 1) throw changedMeanwhile();
      if (payroll.status === 'SCHEDULED' && !payroll.reservationReleasedAt) {
        const unpaid = await tx.payrollEmployee.findMany({ where: { payrollId: payroll.id, status: 'PENDING' }, select: { amount: true, serviceFee: true } });
        await releaseFunds(tx, payroll.companyId, walletCost(unpaid));
      }
      return tx.payroll.findUniqueOrThrow({ where: { id: payroll.id }, include: payrollInclude() });
    });

    await auditService.record({
      companyId: req.user.companyId,
      userId: req.user.id,
      action: 'PAYROLL_CANCELLED',
      entityType: 'Payroll',
      entityId: payroll.id,
      metadata: { previousStatus: payroll.status },
    });

    res.json({ success: true, data: updated });
  } catch (error) {
    next(error);
  }
};

export const retryPayroll = async (req: Request, res: Response, next: NextFunction) => {
  try {
    if (!req.user?.companyId) throw new AppError('No company associated with this user', 400);

    const payroll = await prisma.payroll.findFirst({
      where: { id: req.params.id as string, companyId: req.user.companyId },
    });

    if (!payroll) throw new AppError('Payroll not found', 404);
    if (payroll.status !== 'FAILED') throw new AppError('Only failed payrolls can be retried', 400);

    const unresolvedTransferCount = await prisma.transaction.count({
      where: {
        type: 'PAYROLL_DEBIT',
        status: 'PENDING',
        payrollEmployee: { payrollId: payroll.id },
      },
    });
    if (unresolvedTransferCount > 0) {
      throw new AppError(
        'Payroll has unresolved provider transfers and cannot be retried until reconciliation completes',
        409
      );
    }

    const retryableRows = await prisma.payrollEmployee.findMany({
      where: {
        payrollId: payroll.id,
        // A crash mid-run leaves people PENDING with nothing sent. They need paying too.
        OR: [{ status: { in: ['FAILED', 'REVERSED'] } }, { status: 'PENDING', transaction: null }],
      },
      select: { id: true, amount: true, serviceFee: true },
    });
    const retryAmount = walletCost(retryableRows);
    if (retryAmount === 0) throw new AppError('No failed payroll employee rows to retry', 400);

    const companyId = req.user.companyId;
    await prisma.$transaction(async (tx) => {
      const claimed = await tx.payroll.updateMany({
        where: { id: payroll.id, status: 'FAILED' },
        data: {
          status: 'SCHEDULED',
          failureReason: null,
          processedDate: null,
          processingStartedAt: null,
          processingHeartbeatAt: null,
          reservationReleasedAt: null,
        },
      });
      if (claimed.count !== 1) throw changedMeanwhile();
      if (!(await reserveFunds(tx, companyId, retryAmount))) throw await insufficientBalance(tx, companyId, retryAmount);
      await tx.payrollEmployee.updateMany({
        where: { payrollId: payroll.id, status: { in: ['FAILED', 'REVERSED'] } },
        data: { status: 'PENDING' },
      });
    });

    await auditService.record({
      companyId: req.user.companyId,
      userId: req.user.id,
      action: 'PAYROLL_RETRY_REQUESTED',
      entityType: 'Payroll',
      entityId: payroll.id,
      metadata: { retryAmount, failedRows: retryableRows.length },
    });

    await payrollQueue.add(
      'process-payroll',
      { payrollId: payroll.id, companyId: req.user.companyId },
      { jobId: `${payroll.id}-retry-${Date.now()}` }
    );

    res.json({ success: true, message: 'Payroll queued for retry' });
  } catch (error) {
    next(error);
  }
};

export const exportPayroll = async (req: Request, res: Response, next: NextFunction) => {
  try {
    if (!req.user?.companyId) throw new AppError('No company associated with this user', 400);

    const includeEmployeeDetails = roleHasPermission(req.user.role, 'employee.read');
    const payroll = await prisma.payroll.findFirst({
      where: { id: req.params.id as string, companyId: req.user.companyId },
      include: payrollInclude(includeEmployeeDetails),
    });
    if (!payroll) throw new AppError('Payroll not found', 404);

    const rows = includeEmployeeDetails
      ? [
          ['Employee', 'Email', 'Bank', 'Account Last 4', 'Gross Kobo', 'PAYE Kobo', 'Employee Pension Kobo', 'Employer Pension Kobo', 'Amount Kobo', 'Fee Kobo', 'Status', 'Reference', 'Transfer Id'],
          ...payroll.payrollEmployees.map((row) => [
            `${row.employee.firstName} ${row.employee.lastName}`,
            (row.employee as { email?: string }).email || '',
            row.employee.bankName,
            row.employee.accountNumberLast4 || '',
            row.grossAmount ?? row.amount,
            row.payeAmount,
            row.employeePension,
            row.employerPension,
            row.amount,
            row.serviceFee,
            row.status,
            row.transaction?.paystackReference || '',
            row.transaction?.paystackTransferId || '',
          ]),
        ]
      : [
          ['Employee', 'Bank', 'Account Last 4', 'Amount Kobo', 'Status', 'Reference', 'Transfer Id'],
          ...payroll.payrollEmployees.map((row) => [
            `${row.employee.firstName} ${row.employee.lastName}`,
            row.employee.bankName,
            row.employee.accountNumberLast4 || '',
            row.amount,
            row.status,
            row.transaction?.paystackReference || '',
            row.transaction?.paystackTransferId || '',
          ]),
        ];

    sendCsv(res, `payroll-${payroll.id}.csv`, rows);
  } catch (error) {
    next(error);
  }
};

// @desc    What to file and pay for this run: PAYE to the tax office, pension to the provider
// @route   GET /api/v1/payrolls/:id/schedules/:kind
export const exportSchedule = async (req: Request, res: Response, next: NextFunction) => {
  try {
    if (!req.user?.companyId) throw new AppError('No company associated with this user', 400);
    const kind = z.enum(['paye', 'pension']).safeParse(req.params.kind);
    if (!kind.success) throw new AppError('Unknown schedule', 404);

    const payroll = await prisma.payroll.findFirst({
      where: { id: req.params.id as string, companyId: req.user.companyId },
      include: {
        payrollEmployees: {
          // Someone whose transfer failed or was never sent has not been paid, so nothing is due for them yet.
          where: { status: 'SUCCESS' },
          orderBy: { createdAt: 'asc' },
          include: { employee: { select: { firstName: true, lastName: true, taxId: true, pensionProvider: true, pensionPin: true } } },
        },
      },
    });
    if (!payroll) throw new AppError('Payroll not found', 404);

    const name = (row: { employee: { firstName: string; lastName: string } }) => `${row.employee.firstName} ${row.employee.lastName}`;
    const plain = (value: string | null) => (value ? decryptField(value) : '');
    const { paye, employeePension, employerPension } = deductionTotals(payroll.payrollEmployees);
    const rows = kind.data === 'paye'
      ? [
          ['Employee', 'Tax ID', 'Gross pay (NGN)', 'Employee pension (NGN)', 'PAYE (NGN)'],
          ...payroll.payrollEmployees.filter((row) => row.payeAmount > 0).map((row) => [
            name(row), plain(row.employee.taxId), naira(row.grossAmount ?? row.amount), naira(row.employeePension), naira(row.payeAmount),
          ]),
          ['Total', '', '', '', naira(paye)],
        ]
      : [
          ['Employee', 'Pension provider', 'RSA PIN', 'Gross pay (NGN)', 'Employee 8% (NGN)', 'Employer 10% (NGN)', 'Total (NGN)'],
          ...payroll.payrollEmployees.filter((row) => row.employeePension > 0).map((row) => [
            name(row), row.employee.pensionProvider, plain(row.employee.pensionPin), naira(row.grossAmount ?? row.amount),
            naira(row.employeePension), naira(row.employerPension), naira(row.employeePension + row.employerPension),
          ]),
          ['Total', '', '', '', naira(employeePension), naira(employerPension), naira(employeePension + employerPension)],
        ];

    await auditService.record({
      companyId: req.user.companyId, userId: req.user.id, action: 'PAYROLL_SCHEDULE_EXPORTED',
      entityType: 'Payroll', entityId: payroll.id, metadata: { kind: kind.data },
    });
    sendCsv(res, `${kind.data}-${payroll.id}.csv`, rows);
  } catch (error) {
    next(error);
  }
};
