import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  assertCanInviteRole,
  assertCanManageTeam,
  assertCanModifyTeamMember,
  deactivateTeamMember,
  inviteTeamMember,
  updateTeamMemberRole,
} from './team.controller';
import { prisma } from '../lib/prisma';

vi.mock('../lib/prisma', () => ({
  prisma: {
    user: {
      findUnique: vi.fn(),
      findFirst: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
  },
}));

vi.mock('../services/audit.service', () => ({
  auditService: {
    record: vi.fn().mockResolvedValue(undefined),
  },
}));

function makeRes() {
  const res: any = {};
  res.status = vi.fn().mockReturnValue(res);
  res.json = vi.fn().mockReturnValue(res);
  return res;
}

describe('team management target rules', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('lets the owner assign ADMIN, HR and VIEWER, and nothing else', () => {
    for (const role of ['ADMIN', 'HR', 'VIEWER'] as const) {
      expect(() => assertCanInviteRole('OWNER', role)).not.toThrow();
      expect(() => assertCanModifyTeamMember({ id: 'owner-1', role: 'OWNER' }, { id: 'u2', role: 'VIEWER' }, role)).not.toThrow();
    }
    for (const role of ['OWNER', 'EMPLOYEE'] as const) expect(() => assertCanInviteRole('OWNER', role)).toThrow();
  });

  it('protects owner accounts and the actor themselves', () => {
    const owner = { id: 'owner-1', role: 'OWNER' } as const;
    expect(() => assertCanModifyTeamMember(owner, { id: 'owner-2', role: 'OWNER' }, 'VIEWER')).toThrow();
    expect(() => assertCanModifyTeamMember(owner, owner)).toThrow();
  });

  it('keeps every other role out of team management', async () => {
    for (const role of ['ADMIN', 'HR', 'VIEWER', 'EMPLOYEE'] as const) {
      expect(() => assertCanManageTeam({ role, companyId: 'co-1' })).toThrow();
      const user = { id: 'u1', role, companyId: 'co-1' };
      const calls = [
        [inviteTeamMember, { user, body: { email: 'x@y.test', firstName: 'A', lastName: 'B', role: 'HR' } }],
        [updateTeamMemberRole, { user, params: { id: 'u2' }, body: { role: 'HR' } }],
        [deactivateTeamMember, { user, params: { id: 'u2' } }],
      ] as const;
      for (const [handler, req] of calls) {
        const next = vi.fn();
        await handler(req as any, makeRes(), next);
        expect(next).toHaveBeenCalledWith(expect.objectContaining({ statusCode: 403 }));
      }
    }
    expect(prisma.user.create).not.toHaveBeenCalled();
    expect(prisma.user.update).not.toHaveBeenCalled();
  });

  it('lets the owner invite HR and rejects retired roles', async () => {
    const user = { id: 'owner-1', role: 'OWNER', companyId: 'co-1' };
    const body = { email: 'hr@company.test', firstName: 'Amaka', lastName: 'Nnadi', role: 'HR', password: 'Password123!' };
    vi.mocked(prisma.user.findUnique).mockResolvedValue(null);
    vi.mocked(prisma.user.create).mockResolvedValue({ id: 'hr-1', ...body } as any);
    const res = makeRes();
    await inviteTeamMember({ user, body } as any, res, vi.fn());
    expect(res.status).toHaveBeenCalledWith(201);

    vi.clearAllMocks();
    for (const role of ['FINANCE', 'OWNER']) {
      await inviteTeamMember({ user, body: { ...body, role } } as any, makeRes(), vi.fn());
    }
    expect(prisma.user.create).not.toHaveBeenCalled();
  });
});
