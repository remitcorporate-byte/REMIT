import { describe, expect, it, vi } from 'vitest';
import { prisma } from '../../lib/prisma';
import { suspension } from './console.controller';

vi.mock('../../lib/prisma', () => ({
  prisma: {
    company: { findUnique: vi.fn() },
    $transaction: vi.fn(),
  },
}));

describe('platform mutation audit failure', () => {
  it('fails a suspension request when the platform audit insert fails', async () => {
    const companyId = 'aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa';
    const failure = new Error('audit insert failed');
    vi.mocked(prisma.company.findUnique).mockResolvedValue({ id: companyId, isActive: true } as any);
    vi.mocked(prisma.$transaction).mockImplementation(async (callback: any) => callback({
      company: { update: vi.fn().mockResolvedValue({ id: companyId, isActive: false }) },
      platformAuditLog: { create: vi.fn().mockRejectedValue(failure) },
      auditLog: { create: vi.fn() },
    }) as any);
    const req = { params: { id: companyId }, body: { reason: 'Support review requires suspension' }, platformUser: { id: 'staff' }, ip: '127.0.0.1', get: () => 'test-agent' } as any;
    const res = { json: vi.fn() } as any;
    const next = vi.fn();
    await suspension(false)(req, res, next);
    expect(next).toHaveBeenCalledWith(failure);
    expect(res.json).not.toHaveBeenCalled();
  });
});
