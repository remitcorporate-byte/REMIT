import { beforeEach, describe, expect, it, vi } from 'vitest';
import { prisma } from '../lib/prisma';
import { paystackService } from '../services/paystack.service';
import { checkPlanPayment } from './planPayments';

vi.mock('../lib/prisma', () => ({ prisma: { planPayment: { findUnique: vi.fn(), findUniqueOrThrow: vi.fn() }, $transaction: vi.fn() } }));
vi.mock('../services/paystack.service', () => ({ paystackService: { verifyTransaction: vi.fn() } }));

describe('checking a plan payment with Paystack', () => {
  const answer = (data: object) => vi.mocked(paystackService.verifyTransaction).mockResolvedValue({ data } as any);
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv('USE_PAYSTACK_MOCK', 'false');
    const payment = { id: 'p', reference: 'PLAN_1', amount: 800_000, status: 'PENDING' } as any;
    vi.mocked(prisma.planPayment.findUnique).mockResolvedValue(payment);
    vi.mocked(prisma.planPayment.findUniqueOrThrow).mockResolvedValue(payment);
  });
  it('gives nothing when the customer left without paying', async () => {
    for (const status of ['abandoned', 'failed', 'ongoing']) {
      answer({ status });
      expect(await checkPlanPayment('PLAN_1')).toEqual({ status });
    }
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });
  it('gives nothing when the amount is short', async () => {
    answer({ status: 'success', amount: 500_000, currency: 'NGN' });
    await expect(checkPlanPayment('PLAN_1')).rejects.toThrow('does not match');
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });
});
