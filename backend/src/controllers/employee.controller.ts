import { Role } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { AppError } from '../middleware/errorHandler';
import { paystackService } from '../services/paystack.service';
import { getPaginationParams, paginatedResponse } from '../utils/formatters';
import { getNextPaymentDate } from '../utils/dateHelpers';
import { auditService } from '../services/audit.service';
import { accountNumberLast4, decryptField, encryptField } from '../utils/crypto';
import config from '../config';
import { calculatePay } from '../payroll/payCalculator';
import { assertDeductionsAllowed } from '../plans/planGuard';
import { roleHasPermission } from '../auth/permissions';


const optionalText = z.string().trim().max(60).nullish();
const payFields = {
  payeEnabled: z.boolean().optional(),
  pensionEnabled: z.boolean().optional(),
  annualRent: z.number().int('Annual rent must be a whole number of kobo').nonnegative('Annual rent cannot be negative').max(1e13).optional(),
};
const deductionFields = { ...payFields, taxId: optionalText, pensionProvider: optionalText, pensionPin: optionalText };

const payPreviewSchema = z.object({
  salary: z.number().int('Salary must be a whole number of kobo').positive('Salary must be positive').max(1e13),
  paymentFrequency: z.enum(['WEEKLY', 'BIWEEKLY', 'MONTHLY']).default('MONTHLY'),
  ...payFields,
});

/** Tax and pension numbers are personal, so they are encrypted like bank accounts. */
function encryptedDeductionIds(body: { taxId?: string | null; pensionPin?: string | null }) {
  const store = (value?: string | null) => (value === undefined ? undefined : value ? encryptField(value) : null);
  return { taxId: store(body.taxId), pensionPin: store(body.pensionPin) };
}

const createEmployeeSchema = z.object({
  firstName: z.string().min(1, 'First name is required'),
  lastName: z.string().min(1, 'Last name is required'),
  email: z.string().email('Invalid email'),
  phone: z.string().nullish(),
  bankName: z.string().min(1, 'Bank name is required'),
  bankCode: z.string().min(1, 'Bank code is required'),
  accountNumber: z.string().min(10, 'Account number must be at least 10 digits'),
  salary: z.number().int('Salary must be a whole number of kobo').positive('Salary must be positive'), // in kobo
  paymentFrequency: z.enum(['WEEKLY', 'BIWEEKLY', 'MONTHLY']).default('MONTHLY'),
  nextPaymentDate: z.string().datetime().nullish(),
  department: z.string().nullish(),
  position: z.string().nullish(),
  ...deductionFields,
});

const updateEmployeeSchema = z.object({
  firstName: z.string().min(1).optional(),
  lastName: z.string().min(1).optional(),
  email: z.string().email().optional(),
  phone: z.string().nullish(),
  bankName: z.string().min(1).optional(),
  bankCode: z.string().min(1).optional(),
  accountNumber: z.string().min(10).optional(),
  salary: z.number().int('Salary must be a whole number of kobo').positive().optional(),
  paymentFrequency: z.enum(['WEEKLY', 'BIWEEKLY', 'MONTHLY']).optional(),
  nextPaymentDate: z.string().datetime().nullish(),
  department: z.string().nullish(),
  position: z.string().nullish(),
  ...deductionFields,
});

const verifyBankSchema = z.object({
  bankCode: z.string().min(1, 'Bank code is required'),
  accountNumber: z.string().min(10, 'Account number must be at least 10 digits'),
});

/**
 * The account name must come from Paystack. Saving a typed name when the check
 * fails would let a mistyped number receive someone's salary.
 */
async function confirmedAccountName(accountNumber: string, bankCode: string): Promise<string> {
  try {
    const verification = await paystackService.verifyBankAccount(accountNumber, bankCode);
    const name = verification?.data?.account_name;
    if (name) return name;
  } catch (error) {
    const status = (error as { response?: { status?: number } })?.response?.status;
    if (!status || status >= 500 || status === 401 || status === 403 || status === 429) {
      throw new AppError('Paystack could not check this bank account right now. Nothing was saved. Please try again shortly.', 503);
    }
  }
  throw new AppError('Paystack could not find this bank account. Check the account number and bank.', 400);
}

export function formatEmployeeAccountNumber<T extends { accountNumber: string; accountNumberLast4?: string | null }>(
  employee: T,
  role: Role
): T {
  if (roleHasPermission(role, 'employee.manage')) {
    return { ...employee, accountNumber: decryptField(employee.accountNumber) };
  }
  const last4 = employee.accountNumberLast4 || accountNumberLast4(decryptField(employee.accountNumber));
  return { ...employee, accountNumber: `******${last4}` };
}

/** A stored tax or pension number: whole for people who manage employees, last four characters for the rest. */
export function visibleIdentifier(value: string | null | undefined, role: Role) {
  if (!value) return null;
  const plain = decryptField(value);
  return roleHasPermission(role, 'employee.manage') ? plain : `******${plain.slice(-4)}`;
}

type PayableRow = Parameters<typeof formatEmployeeAccountNumber>[0] & Parameters<typeof calculatePay>[0] & { taxId: string | null; pensionPin: string | null };

/** An employee as the API returns it: identifiers shown by role, with their pay worked out. */
function presentEmployee<T extends PayableRow>(employee: T, role: Role) {
  const { annual: _annual, ...pay } = calculatePay(employee);
  return {
    ...formatEmployeeAccountNumber(employee, role),
    taxId: visibleIdentifier(employee.taxId, role),
    pensionPin: visibleIdentifier(employee.pensionPin, role),
    pay: { ...pay, serviceFee: config.payroll.feePerEmployeeKobo },
  };
}

// @desc    Work out tax, pension and take-home pay without saving anything
// @route   POST /api/v1/employees/pay-preview
export const previewPay = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const body = payPreviewSchema.parse(req.body);
    res.json({
      success: true,
      data: {
        ...calculatePay({ ...body, payeEnabled: body.payeEnabled ?? false, pensionEnabled: body.pensionEnabled ?? false }),
        serviceFee: config.payroll.feePerEmployeeKobo,
      },
    });
  } catch (error) {
    if (error instanceof z.ZodError) return next(new AppError(error.errors.map((e) => e.message).join(', '), 400));
    next(error);
  }
};

// @desc    List Paystack banks
// @route   GET /api/v1/employees/banks
export const listBanks = async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const banks = await paystackService.listBanks();
    res.json({ success: true, data: banks.data });
  } catch (error) {
    next(error);
  }
};

// @desc    Verify bank account
// @route   POST /api/v1/employees/verify-bank
export const verifyBank = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const body = verifyBankSchema.parse(req.body);
    const verification = await paystackService.verifyBankAccount(body.accountNumber, body.bankCode);
    res.json({ success: true, data: verification.data });
  } catch (error) {
    if (error instanceof z.ZodError) {
      const messages = error.errors.map((e) => e.message).join(', ');
      return next(new AppError(messages, 400));
    }
    next(error);
  }
};

// @desc    Create employee
// @route   POST /api/v1/employees
export const createEmployee = async (req: Request, res: Response, next: NextFunction) => {
  try {
    if (!req.user?.companyId) {
      throw new AppError('No company associated with this user', 400);
    }

    const body = createEmployeeSchema.parse(req.body);
    await assertDeductionsAllowed(req.user.companyId, body);

    // Check for duplicate email within company
    const existing = await prisma.employee.findUnique({
      where: {
        companyId_email: {
          companyId: req.user.companyId,
          email: body.email,
        },
      },
    });
    if (existing) {
      throw new AppError('An employee with this email already exists in your company', 400);
    }

    // Verify bank account with Paystack
    const accountName = await confirmedAccountName(body.accountNumber, body.bankCode);

    // Create Paystack transfer recipient
    let paystackRecipientCode: string | undefined;
    try {
      const recipient = await paystackService.createTransferRecipient({
        name: accountName,
        accountNumber: body.accountNumber,
        bankCode: body.bankCode,
      });
      paystackRecipientCode = recipient.data.recipient_code;
    } catch {
      // Continue without recipient code - will be created during payroll
    }

    const nextPayment = body.nextPaymentDate
      ? new Date(body.nextPaymentDate)
      : getNextPaymentDate(new Date(), body.paymentFrequency);

    const employee = await prisma.employee.create({
      data: {
        companyId: req.user.companyId,
        firstName: body.firstName,
        lastName: body.lastName,
        email: body.email,
        phone: body.phone,
        bankName: body.bankName,
        bankCode: body.bankCode,
        accountNumber: encryptField(body.accountNumber),
        accountNumberLast4: accountNumberLast4(body.accountNumber),
        accountName,
        salary: body.salary,
        department: body.department,
        position: body.position,
        paymentFrequency: body.paymentFrequency,
        nextPaymentDate: nextPayment,
        paystackRecipientCode,
        payeEnabled: body.payeEnabled,
        pensionEnabled: body.pensionEnabled,
        annualRent: body.annualRent,
        pensionProvider: body.pensionProvider || null,
        ...encryptedDeductionIds(body),
      },
    });

    await auditService.record({
      companyId: req.user.companyId,
      userId: req.user.id,
      action: 'EMPLOYEE_CREATED',
      entityType: 'Employee',
      entityId: employee.id,
      metadata: { email: employee.email, salary: employee.salary },
    });

    res.status(201).json({
      success: true,
      data: presentEmployee(employee, req.user.role),
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      const messages = error.errors.map((e) => e.message).join(', ');
      return next(new AppError(messages, 400));
    }
    next(error);
  }
};

// @desc    Get all employees
// @route   GET /api/v1/employees
export const getEmployees = async (req: Request, res: Response, next: NextFunction) => {
  try {
    if (!req.user?.companyId) {
      throw new AppError('No company associated with this user', 400);
    }

    const { skip, take, page, limit } = getPaginationParams(
      Number(req.query.page) || 1,
      Number(req.query.limit) || 10
    );

    const search = req.query.search as string | undefined;

    const where: any = {
      companyId: req.user.companyId,
      isActive: req.query.includeInactive === 'true' ? undefined : true,
      ...(search && {
        OR: [
          { firstName: { contains: search, mode: 'insensitive' as const } },
          { lastName: { contains: search, mode: 'insensitive' as const } },
          { email: { contains: search, mode: 'insensitive' as const } },
          { accountNumberLast4: { contains: search } },
        ],
      }),
    };

    const [employees, total] = await Promise.all([
      prisma.employee.findMany({
        where,
        skip,
        take,
        orderBy: { createdAt: 'desc' },
      }),
      prisma.employee.count({ where }),
    ]);

    res.json(
      paginatedResponse(
        employees.map((employee) => presentEmployee(employee, req.user!.role)),
        total,
        page,
        limit
      )
    );
  } catch (error) {
    next(error);
  }
};

// @desc    Get single employee
// @route   GET /api/v1/employees/:id
export const getEmployee = async (req: Request, res: Response, next: NextFunction) => {
  try {
    if (!req.user?.companyId) {
      throw new AppError('No company associated with this user', 400);
    }

    const canReadTransactions = roleHasPermission(req.user.role, 'transaction.read');
    const employee = await prisma.employee.findFirst({
      where: {
        id: req.params.id as string,
        companyId: req.user.companyId,
      },
      include: {
        transactions: canReadTransactions
          ? {
              orderBy: { createdAt: 'desc' },
              take: 10,
            }
          : false,
        payrollEmployees: {
          orderBy: { createdAt: 'desc' },
          take: 10,
          include: {
            payroll: { select: { scheduledDate: true, status: true } },
          },
        },
      },
    });

    if (!employee) {
      throw new AppError('Employee not found', 404);
    }

    res.json({
      success: true,
      data: presentEmployee(employee, req.user.role),
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Update employee
// @route   PUT /api/v1/employees/:id
export const updateEmployee = async (req: Request, res: Response, next: NextFunction) => {
  try {
    if (!req.user?.companyId) {
      throw new AppError('No company associated with this user', 400);
    }

    const body = updateEmployeeSchema.parse(req.body);

    const existing = await prisma.employee.findFirst({
      where: { id: req.params.id as string, companyId: req.user.companyId },
    });
    if (!existing) {
      throw new AppError('Employee not found', 404);
    }
    await assertDeductionsAllowed(req.user.companyId, body, existing);

    // If bank details changed, update Paystack recipient
    let paystackRecipientCode = existing.paystackRecipientCode;
    let accountName = existing.accountName;

    const currentAccountNumber = decryptField(existing.accountNumber);
    const accNum = body.accountNumber || currentAccountNumber;
    const bankCd = body.bankCode || existing.bankCode;

    if (accNum !== currentAccountNumber || bankCd !== existing.bankCode) {
      accountName = await confirmedAccountName(accNum, bankCd);
      // The old recipient still points at the old account. Drop it now; payroll
      // creates a new one from the saved details if Paystack is unavailable here.
      paystackRecipientCode = null;

      try {
        const recipient = await paystackService.createTransferRecipient({
          name: accountName,
          accountNumber: accNum,
          bankCode: bankCd,
        });
        paystackRecipientCode = recipient.data.recipient_code;
      } catch {
        // Left empty on purpose: payroll creates it before sending.
      }
    }

    const { accountNumber: nextAccountNumber, ...otherBody } = body;
    const employee = await prisma.employee.update({
      where: { id: req.params.id as string },
      data: {
        ...otherBody,
        ...encryptedDeductionIds(body),
        ...(nextAccountNumber && {
          accountNumber: encryptField(nextAccountNumber),
          accountNumberLast4: accountNumberLast4(nextAccountNumber),
        }),
        ...(body.nextPaymentDate && {
          nextPaymentDate: new Date(body.nextPaymentDate),
        }),
        accountName,
        paystackRecipientCode,
      },
    });

    await auditService.record({
      companyId: req.user.companyId,
      userId: req.user.id,
      action: 'EMPLOYEE_UPDATED',
      entityType: 'Employee',
      entityId: employee.id,
      metadata: { email: employee.email, salary: employee.salary, payeEnabled: employee.payeEnabled, pensionEnabled: employee.pensionEnabled },
    });

    res.json({
      success: true,
      data: presentEmployee(employee, req.user.role),
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      const messages = error.errors.map((e) => e.message).join(', ');
      return next(new AppError(messages, 400));
    }
    next(error);
  }
};

// @desc    Delete (deactivate) employee
// @route   DELETE /api/v1/employees/:id
export const deleteEmployee = async (req: Request, res: Response, next: NextFunction) => {
  try {
    if (!req.user?.companyId) {
      throw new AppError('No company associated with this user', 400);
    }

    const employee = await prisma.employee.findFirst({
      where: { id: req.params.id as string, companyId: req.user.companyId },
    });
    if (!employee) {
      throw new AppError('Employee not found', 404);
    }

    await prisma.employee.update({
      where: { id: req.params.id as string },
      data: { isActive: false },
    });

    await auditService.record({
      companyId: req.user.companyId,
      userId: req.user.id,
      action: 'EMPLOYEE_DEACTIVATED',
      entityType: 'Employee',
      entityId: employee.id,
      metadata: { email: employee.email },
    });

    res.json({
      success: true,
      message: 'Employee deactivated successfully',
    });
  } catch (error) {
    next(error);
  }
};

export const reactivateEmployee = async (req: Request, res: Response, next: NextFunction) => {
  try {
    if (!req.user?.companyId) throw new AppError('No company associated with this user', 400);
    const employee = await prisma.employee.findFirst({ where: { id: req.params.id as string, companyId: req.user.companyId } });
    if (!employee) throw new AppError('Employee not found', 404);
    const updated = await prisma.employee.update({ where: { id: employee.id }, data: { isActive: true } });
    await auditService.record({ companyId: req.user.companyId, userId: req.user.id, action: 'EMPLOYEE_REACTIVATED', entityType: 'Employee', entityId: employee.id, metadata: { email: employee.email } });
    res.json({ success: true, data: presentEmployee(updated, req.user.role) });
  } catch (error) { next(error); }
};
