import { prisma } from '../lib/prisma';
import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { AppError } from '../middleware/errorHandler';
import { payrollQueue } from '../queues/payroll.queue';
import { roleHasPermission } from '../auth/permissions';
import { paystackService } from '../services/paystack.service';

const updateCompanySchema = z.object({
  name: z.string().min(1).optional(),
  email: z.string().email().optional(),
  phone: z.string().optional(),
  address: z.string().optional(),
});

// @desc    Get company profile
// @route   GET /api/v1/company
export const getCompany = async (req: Request, res: Response, next: NextFunction) => {
  try {
    if (!req.user?.companyId) {
      throw new AppError('No company associated with this user', 400);
    }

    const canReadWallet = roleHasPermission(req.user.role, 'wallet.read');

    const company = await prisma.company.findUnique({
      where: { id: req.user.companyId },
      include: {
        wallet: canReadWallet ? { select: { id: true, balance: true, reservedBalance: true, currency: true } } : false,
        _count: {
          select: {
            employees: { where: { isActive: true } },
            payrolls: true,
          },
        },
      },
    });

    if (!company) {
      throw new AppError('Company not found', 404);
    }

    res.json({
      success: true,
      data: {
        ...company,
        wallet: canReadWallet ? (company as any).wallet ?? null : null,
      },
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Update company profile
// @route   PUT /api/v1/company
export const updateCompany = async (req: Request, res: Response, next: NextFunction) => {
  try {
    if (!req.user?.companyId) {
      throw new AppError('No company associated with this user', 400);
    }

    const body = updateCompanySchema.parse(req.body);

    // Check email uniqueness if updating email
    if (body.email) {
      const existing = await prisma.company.findFirst({
        where: { email: body.email, id: { not: req.user.companyId } },
      });
      if (existing) {
        throw new AppError('A company with this email already exists', 400);
      }
    }

    const company = await prisma.company.update({
      where: { id: req.user.companyId },
      data: body,
    });

    res.json({
      success: true,
      data: company,
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      const messages = error.errors.map((e) => e.message).join(', ');
      return next(new AppError(messages, 400));
    }
    next(error);
  }
};

// @desc    Get dashboard summary
// @route   GET /api/v1/company/dashboard
export const getDashboard = async (req: Request, res: Response, next: NextFunction) => {
  try {
    if (!req.user?.companyId) {
      throw new AppError('No company associated with this user', 400);
    }

    const companyId = req.user.companyId;
    const canReadWallet = roleHasPermission(req.user.role, 'wallet.read');
    const canReadTransactions = roleHasPermission(req.user.role, 'transaction.read');

    const [employeeCount, wallet, payrollCount, pendingApprovalCount, upcomingPayrolls, pendingApprovalPayrolls, recentTransactions] =
      await Promise.all([
        prisma.employee.count({
          where: { companyId, isActive: true },
        }),
        canReadWallet
          ? prisma.wallet.findUnique({
              where: { companyId },
              select: { balance: true, reservedBalance: true, currency: true },
            })
          : Promise.resolve(null),
        prisma.payroll.count({ where: { companyId } }),
        prisma.payroll.count({ where: { companyId, status: 'PENDING_APPROVAL' } }),
        prisma.payroll.findMany({
          where: {
            companyId,
            status: { in: ['SCHEDULED', 'PENDING_APPROVAL'] },
            scheduledDate: { gte: new Date() },
          },
          orderBy: { scheduledDate: 'asc' },
          take: 5,
          include: {
            createdBy: { select: { id: true, firstName: true, lastName: true, email: true } },
          },
        }),
        prisma.payroll.findMany({
          where: { companyId, status: 'PENDING_APPROVAL' },
          orderBy: { scheduledDate: 'asc' },
          take: 10,
          include: {
            createdBy: { select: { id: true, firstName: true, lastName: true, email: true } },
          },
        }),
        canReadTransactions
          ? prisma.transaction.findMany({
              where: { companyId },
              orderBy: { createdAt: 'desc' },
              take: 10,
              include: {
                employee: {
                  select: { firstName: true, lastName: true },
                },
              },
            })
          : Promise.resolve(null),
      ]);

    res.json({
      success: true,
      data: {
        employeeCount,
        payrollCount,
        pendingApprovalCount,
        walletBalance: canReadWallet ? (wallet?.balance ?? 0) : null,
        reservedBalance: canReadWallet ? (wallet?.reservedBalance ?? 0) : null,
        availableBalance: canReadWallet ? (wallet ? wallet.balance - wallet.reservedBalance : 0) : null,
        currency: wallet?.currency || 'NGN',
        upcomingPayrolls,
        pendingApprovalPayrolls,
        recentTransactions,
      },
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get advanced analytics
// @route   GET /api/v1/company/stats
export const getAdvancedStats = async (req: Request, res: Response, next: NextFunction) => {
  try {
    if (!req.user?.companyId) {
      throw new AppError('No company associated with this user', 400);
    }
    const companyId = req.user.companyId;
    const canReadWallet = roleHasPermission(req.user.role, 'wallet.read');
    const canReadTransactions = roleHasPermission(req.user.role, 'transaction.read');
    const canReadEmployees = roleHasPermission(req.user.role, 'employee.read');

    const [wallet, transactions, employees, employeeCount] = await Promise.all([
      canReadWallet
        ? prisma.wallet.findUnique({
            where: { companyId },
            select: { balance: true, reservedBalance: true },
          })
        : Promise.resolve(null),
      canReadTransactions
        ? prisma.transaction.findMany({
            where: { companyId, status: 'SUCCESS' },
            select: { type: true, amount: true, createdAt: true },
          })
        : Promise.resolve(null),
      canReadEmployees
        ? prisma.employee.findMany({
            where: { companyId, isActive: true },
            select: { department: true, salary: true },
          })
        : Promise.resolve(null),
      canReadEmployees
        ? Promise.resolve(null)
        : prisma.employee.count({ where: { companyId, isActive: true } }),
    ]);

    // Financial Metrics
    const totalDeposited = transactions
      ? transactions.filter((t) => t.type === 'DEPOSIT').reduce((sum, t) => sum + t.amount, 0)
      : null;
    const totalPaidOut = transactions
      ? transactions.filter((t) => t.type === 'PAYROLL_DEBIT').reduce((sum, t) => sum + t.amount, 0)
      : null;

    // Employee Analytics
    let departmentDistribution: Record<string, { count: number; payroll: number }> | null = null;
    if (employees) {
      const depts: Record<string, { count: number; payroll: number }> = {};
      employees.forEach((emp) => {
        const dept = emp.department || 'Unassigned';
        if (!depts[dept]) depts[dept] = { count: 0, payroll: 0 };
        depts[dept].count++;
        depts[dept].payroll += emp.salary;
      });
      departmentDistribution = depts;
    }

    // Monthly Trends (Last 6 months)
    let trends: Array<{ month: string; deposits: number; payroll: number }> | null = null;
    if (transactions) {
      const monthlyStats: Record<string, { month: string; deposits: number; payroll: number }> = {};
      for (let i = 5; i >= 0; i--) {
        const d = new Date();
        d.setMonth(d.getMonth() - i);
        const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
        monthlyStats[key] = { month: key, deposits: 0, payroll: 0 };
      }

      transactions.forEach((t) => {
        const monthKey = t.createdAt.toISOString().slice(0, 7);
        if (monthlyStats[monthKey]) {
          if (t.type === 'DEPOSIT') monthlyStats[monthKey].deposits += t.amount;
          if (t.type === 'PAYROLL_DEBIT') monthlyStats[monthKey].payroll += t.amount;
        }
      });
      trends = Object.values(monthlyStats);
    }

    res.json({
      success: true,
      data: {
        financials: {
          totalDeposited,
          totalPaidOut,
          currentBalance: canReadWallet ? (wallet?.balance ?? 0) : null,
          reservedBalance: canReadWallet ? (wallet?.reservedBalance ?? 0) : null,
          availableBalance: canReadWallet ? (wallet ? wallet.balance - wallet.reservedBalance : 0) : null,
        },
        employees: {
          total: employees ? employees.length : (employeeCount ?? 0),
          departmentDistribution,
        },
        trends,
      },
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get system/provider status
// @route   GET /api/v1/company/system-status
export const getSystemStatus = async (req: Request, res: Response, next: NextFunction) => {
  try {
    if (!req.user?.companyId) {
      throw new AppError('No company associated with this user', 400);
    }

    const [, queue] = await Promise.all([
      prisma.$queryRaw`SELECT 1`,
      payrollQueue.health(),
    ]);

    res.json({
      success: true,
      data: {
        apiConnected: true,
        databaseConnected: true,
        schedulerMode: `database-claimed:${queue.mode}`,
        queueMode: queue.mode,
        queueConnected: queue.connected,
        queueWaiting: queue.waiting ?? null,
        queueActive: queue.active ?? null,
        queueFailed: queue.failed ?? null,
        paystackMode: process.env.USE_PAYSTACK_MOCK === 'true' || paystackService.isTestMode ? 'mock' : 'live',
        frontendUrl: process.env.FRONTEND_URL || null,
      },
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get company audit log
// @route   GET /api/v1/company/audit-log
export const getAuditLog = async (req: Request, res: Response, next: NextFunction) => {
  try {
    if (!req.user?.companyId) {
      throw new AppError('No company associated with this user', 400);
    }

    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 50));
    const logs = await prisma.auditLog.findMany({
      where: { companyId: req.user.companyId },
      orderBy: { createdAt: 'desc' },
      take: limit,
      include: {
        user: { select: { firstName: true, lastName: true, email: true } },
      },
    });

    res.json({ success: true, data: logs });
  } catch (error) {
    next(error);
  }
};
