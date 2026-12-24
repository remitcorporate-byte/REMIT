import { beforeEach, describe, expect, it, vi } from 'vitest';
import { formatEmployeeAccountNumber } from './employee.controller';
import { getAdvancedStats, getCompany, getDashboard } from './company.controller';
import { approvePayroll, getPayroll } from './payroll.controller';
import { notificationService } from '../services/notification.service';
import { prisma } from '../lib/prisma';
import { encryptField } from '../utils/crypto';

vi.mock('../lib/prisma', () => ({
  prisma: {
    company: { findUnique: vi.fn() },
    employee: { count: vi.fn(), findMany: vi.fn() },
    wallet: { findUnique: vi.fn() },
    payroll: { count: vi.fn(), findMany: vi.fn(), findFirst: vi.fn() },
    transaction: { findMany: vi.fn() },
    user: { findMany: vi.fn(), count: vi.fn() },
    notification: { createMany: vi.fn() },
  },
}));

vi.mock('../queues/payroll.queue', () => ({
  payrollQueue: {
    health: vi.fn(),
    add: vi.fn(),
  },
}));

vi.mock('../services/audit.service', () => ({
  auditService: { record: vi.fn().mockResolvedValue(undefined) },
}));

function makeRes() {
  const res: any = {};
  res.status = vi.fn().mockReturnValue(res);
  res.json = vi.fn().mockReturnValue(res);
  return res;
}

describe('role-scoped API responses and notifications', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('masks employee account numbers unless role holds employee.manage', () => {
    const raw = { id: 'e1', accountNumber: '0123456789', accountNumberLast4: '6789' };
    expect(formatEmployeeAccountNumber(raw, 'OWNER').accountNumber).toBe('0123456789');
    expect(formatEmployeeAccountNumber(raw, 'ADMIN').accountNumber).toBe('******6789');
    expect(formatEmployeeAccountNumber(raw, 'HR').accountNumber).toBe('0123456789');
    expect(formatEmployeeAccountNumber(raw, 'VIEWER').accountNumber).toBe('******6789');
  });

  it('masks from the decrypted number when last4 was never stored', () => {
    vi.stubEnv('FIELD_ENCRYPTION_KEY', Buffer.alloc(32, 7).toString('base64'));
    const encrypted = { id: 'e2', accountNumber: encryptField('0123456789'), accountNumberLast4: null };
    expect(formatEmployeeAccountNumber(encrypted, 'VIEWER').accountNumber).toBe('******6789');
    vi.unstubAllEnvs();
  });

  it('omits wallet balances and transactions on /company/dashboard for EMPLOYEE', async () => {
    vi.mocked(prisma.employee.count).mockResolvedValue(12);
    vi.mocked(prisma.payroll.count).mockResolvedValue(4);
    vi.mocked(prisma.payroll.findMany).mockResolvedValue([]);

    const res = makeRes();
    const next = vi.fn();
    await getDashboard({ user: { id: 'u1', role: 'EMPLOYEE', companyId: 'co-1' } } as any, res, next);

    expect(next).not.toHaveBeenCalled();
    expect(prisma.wallet.findUnique).not.toHaveBeenCalled();
    expect(prisma.transaction.findMany).not.toHaveBeenCalled();
    expect(res.json).toHaveBeenCalledWith({
      success: true,
      data: expect.objectContaining({
        walletBalance: null,
        reservedBalance: null,
        availableBalance: null,
        recentTransactions: null,
      }),
    });
  });

  it('omits wallet on /company for roles without wallet.read', async () => {
    vi.mocked(prisma.company.findUnique).mockResolvedValue({
      id: 'co-1',
      name: 'Lagoon Logistics Ltd',
      email: 'hello@lagoon.ng',
      _count: { employees: 12, payrolls: 4 },
    } as any);

    const res = makeRes();
    await getCompany({ user: { id: 'u1', role: 'VIEWER', companyId: 'co-1' } } as any, res, vi.fn());

    expect(res.json).toHaveBeenCalledWith({
      success: true,
      data: expect.objectContaining({ wallet: null }),
    });
  });

  it('scopes /company/stats fields by wallet.read, transaction.read, and employee.read', async () => {
    vi.mocked(prisma.transaction.findMany).mockResolvedValue([
      { type: 'DEPOSIT', amount: 100000, createdAt: new Date() },
    ] as any);
    vi.mocked(prisma.employee.count).mockResolvedValue(12);

    // VIEWER has transaction.read, but neither wallet.read nor employee.read
    const viewerRes = makeRes();
    await getAdvancedStats({ user: { id: 'u1', role: 'VIEWER', companyId: 'co-1' } } as any, viewerRes, vi.fn());
    const viewerData = viewerRes.json.mock.calls[0][0].data;
    expect(viewerData.financials.currentBalance).toBeNull();
    expect(viewerData.financials.availableBalance).toBeNull();
    expect(viewerData.financials.totalDeposited).toBe(100000);
    expect(viewerData.trends).toHaveLength(6);
    expect(viewerData.employees.departmentDistribution).toBeNull();

    // HR prepares payroll, so it sees the wallet, the ledger, and salaries
    vi.mocked(prisma.wallet.findUnique).mockResolvedValue({ balance: 900000, reservedBalance: 200000 } as any);
    vi.mocked(prisma.employee.findMany).mockResolvedValue([{ department: 'Engineering', salary: 500000 }] as any);
    const hrRes = makeRes();
    await getAdvancedStats({ user: { id: 'u2', role: 'HR', companyId: 'co-1' } } as any, hrRes, vi.fn());
    const hrData = hrRes.json.mock.calls[0][0].data;
    expect(hrData.financials.availableBalance).toBe(700000);
    expect(hrData.financials.totalDeposited).toBe(100000);
    expect(hrData.employees.departmentDistribution).toEqual({ Engineering: { count: 1, payroll: 500000 } });
  });

  it('hides earnings, tax and pension in payroll detail without employee.read', async () => {
    vi.stubEnv('FIELD_ENCRYPTION_KEY', Buffer.alloc(32, 7).toString('base64'));
    const row = { id: 'r1', amount: 11009000, serviceFee: 50000, grossAmount: 12000000, payeAmount: 31000, employeePension: 960000, employerPension: 1200000, employee: { id: 'e1', taxId: encryptField('TIN-20260011'), pensionPin: null } };
    const load = async (role: string) => {
      vi.mocked(prisma.payroll.findFirst).mockResolvedValue({ id: 'p1', payrollEmployees: [row] } as any);
      const res = makeRes();
      await getPayroll({ user: { id: 'u1', role, companyId: 'co-1' }, params: { id: 'p1' } } as any, res, vi.fn());
      return res.json.mock.calls[0][0].data;
    };

    const viewer = await load('VIEWER');
    expect(viewer.payrollEmployees).toEqual([{ id: 'r1', amount: 11009000, serviceFee: 50000, employee: row.employee }]);
    // The query itself leaves these out for a Viewer, so the row above never holds them outside this test.
    const viewerSelect = vi.mocked(prisma.payroll.findFirst).mock.lastCall![0]!.include!.payrollEmployees as any;
    expect(viewerSelect.include.employee.select).not.toHaveProperty('taxId');
    expect(viewerSelect.include.employee.select).not.toHaveProperty('pensionPin');
    expect(viewer.deductions).toBeUndefined();

    const admin = await load('ADMIN');
    expect(admin.payrollEmployees[0].grossAmount).toBe(12000000);
    expect(admin.deductions).toEqual({ paye: 31000, employeePension: 960000, employerPension: 1200000 });
    expect(admin.payrollEmployees[0].employee.taxId).toBe('******0011');
    expect((await load('HR')).payrollEmployees[0].employee.taxId).toBe('TIN-20260011');
  });

  it('omits employee email and salary from payroll detail select without employee.read', async () => {
    vi.mocked(prisma.payroll.findFirst).mockResolvedValue({
      id: 'p1',
      status: 'COMPLETED',
      payrollEmployees: [],
    } as any);

    await getPayroll(
      { user: { id: 'u1', role: 'VIEWER', companyId: 'co-1' }, params: { id: 'p1' } } as any,
      makeRes(),
      vi.fn()
    );

    const viewerQuery = vi.mocked(prisma.payroll.findFirst).mock.calls[0][0] as any;
    const viewerSelect = viewerQuery.include.payrollEmployees.include.employee.select;
    expect(viewerSelect.email).toBeUndefined();
    expect(viewerSelect.salary).toBeUndefined();

    vi.clearAllMocks();
    vi.mocked(prisma.payroll.findFirst).mockResolvedValue({
      id: 'p1',
      status: 'COMPLETED',
      payrollEmployees: [],
    } as any);

    await getPayroll(
      { user: { id: 'u2', role: 'HR', companyId: 'co-1' }, params: { id: 'p1' } } as any,
      makeRes(),
      vi.fn()
    );
    const hrQuery = vi.mocked(prisma.payroll.findFirst).mock.calls[0][0] as any;
    const hrSelect = hrQuery.include.payrollEmployees.include.employee.select;
    expect(hrSelect.email).toBe(true);
    expect(hrSelect.salary).toBe(true);
  });

  it('checks other approvers using roles that hold payroll.approve', async () => {
    vi.mocked(prisma.payroll.findFirst).mockResolvedValue({
      id: 'p1',
      companyId: 'co-1',
      createdById: 'admin-1',
      status: 'PENDING_APPROVAL',
      totalAmount: 10000,
    } as any);
    vi.mocked(prisma.user.count).mockResolvedValue(1);

    const next = vi.fn();
    await approvePayroll(
      { user: { id: 'admin-1', role: 'ADMIN', companyId: 'co-1' }, params: { id: 'p1' }, body: {} } as any,
      makeRes(),
      next
    );

    expect(prisma.user.count).toHaveBeenCalledWith({
      where: {
        companyId: 'co-1',
        id: { not: 'admin-1' },
        isActive: true,
        role: { in: ['OWNER', 'ADMIN'] },
      },
    });
    expect(next).toHaveBeenCalledWith(expect.objectContaining({ statusCode: 400 }));
  });

  it('sends notifyCompanyAdmins notifications to active users holding wallet.read', async () => {
    vi.mocked(prisma.user.findMany).mockResolvedValue([{ id: 'owner-1' }, { id: 'hr-1' }] as any);
    vi.mocked(prisma.notification.createMany).mockResolvedValue({ count: 2 } as any);

    await notificationService.notifyCompanyAdmins({
      companyId: 'co-1',
      type: 'DEPOSIT_SUCCESS',
      title: 'Wallet funded',
      message: 'Deposit confirmed',
    });

    expect(prisma.user.findMany).toHaveBeenCalledWith({
      where: {
        companyId: 'co-1',
        role: { in: ['OWNER', 'ADMIN', 'HR'] },
        isActive: true,
      },
      select: { id: true },
    });
    expect(prisma.notification.createMany).toHaveBeenCalledWith({
      data: expect.arrayContaining([
        expect.objectContaining({ userId: 'owner-1', type: 'DEPOSIT_SUCCESS' }),
        expect.objectContaining({ userId: 'hr-1', type: 'DEPOSIT_SUCCESS' }),
      ]),
    });
  });
});
