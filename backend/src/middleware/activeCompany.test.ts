import { beforeEach, describe, expect, it, vi } from 'vitest';
import { requireActiveCompany } from './activeCompany';
import { prisma } from '../lib/prisma';

vi.mock('../lib/prisma', () => ({ prisma: { company: { findUnique: vi.fn() } } }));
describe('suspended company guard', () => {
  const req = { user: { companyId: 'company' } } as any;
  beforeEach(() => vi.clearAllMocks());
  it('blocks mutations with the specified code and message', async () => { vi.mocked(prisma.company.findUnique).mockResolvedValue({ isActive: false } as any); const next = vi.fn(); await requireActiveCompany(req, {} as any, next); expect(next).toHaveBeenCalledWith(expect.objectContaining({ statusCode: 403, code: 'COMPANY_SUSPENDED', message: 'Your company account is suspended. Contact Paymeo support.' })); });
  it('allows mutations after reactivation', async () => { vi.mocked(prisma.company.findUnique).mockResolvedValue({ isActive: true } as any); const next = vi.fn(); await requireActiveCompany(req, {} as any, next); expect(next).toHaveBeenCalledWith(undefined); });
});
