import { prisma } from '../lib/prisma';
import { Request, Response, NextFunction } from 'express';
import { Role } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { AppError } from '../middleware/errorHandler';
import { auditService } from '../services/audit.service';
import { getAssignableTeamRoles, roleHasPermission } from '../auth/permissions';

const inviteSchema = z.object({
  email: z.string().email('Invalid email'),
  firstName: z.string().min(1, 'First name is required'),
  lastName: z.string().min(1, 'Last name is required'),
  role: z.nativeEnum(Role),
  password: z.string().min(8).optional(),
});

const updateRoleSchema = z.object({
  role: z.nativeEnum(Role),
});

export function assertCanManageTeam(actor: { role: Role; companyId: string | null } | undefined): asserts actor is { role: Role; companyId: string } {
  if (!actor || !roleHasPermission(actor.role, 'team.manage')) {
    throw new AppError('You do not have permission to manage team members', 403);
  }
  if (!actor.companyId) {
    throw new AppError('No company associated with this user', 400);
  }
}

export function assertCanInviteRole(actorRole: Role, targetRole: Role): void {
  const allowed = getAssignableTeamRoles(actorRole);
  if (!allowed.includes(targetRole)) {
    throw new AppError(`Your role cannot invite or assign ${targetRole}`, 403);
  }
}

export function assertCanModifyTeamMember(
  actor: { id: string; role: Role },
  target: { id: string; role: Role },
  nextRole?: Role
): void {
  if (!roleHasPermission(actor.role, 'team.manage')) {
    throw new AppError('You do not have permission to manage team members', 403);
  }
  if (target.id === actor.id) {
    throw new AppError('You cannot change or deactivate your own account', 403);
  }
  if (target.role === 'OWNER') {
    throw new AppError('Owner account cannot be changed or deactivated here', 403);
  }
  if (nextRole !== undefined) {
    assertCanInviteRole(actor.role, nextRole);
  }
}

export const getTeam = async (req: Request, res: Response, next: NextFunction) => {
  try {
    if (!req.user?.companyId) throw new AppError('No company associated with this user', 400);

    const users = await prisma.user.findMany({
      where: { companyId: req.user.companyId },
      orderBy: [{ role: 'asc' }, { createdAt: 'asc' }],
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        role: true,
        isActive: true,
        createdAt: true,
        authSessions: {
          orderBy: { lastUsedAt: 'desc' },
          take: 1,
          select: { lastUsedAt: true },
        },
      },
    });

    res.json({
      success: true,
      data: users.map(({ authSessions, ...user }) => ({
        ...user,
        lastActiveAt: authSessions[0]?.lastUsedAt ?? null,
      })),
    });
  } catch (error) {
    next(error);
  }
};

export const inviteTeamMember = async (req: Request, res: Response, next: NextFunction) => {
  try {
    assertCanManageTeam(req.user);
    const body = inviteSchema.parse(req.body);
    assertCanInviteRole(req.user.role, body.role);

    const existing = await prisma.user.findUnique({ where: { email: body.email } });
    if (existing) throw new AppError('A user with this email already exists', 400);

    const temporaryPassword = body.password || `Paymeo-${Math.random().toString(36).slice(2, 10)}!`;
    const password = await bcrypt.hash(temporaryPassword, 12);

    const user = await prisma.user.create({
      data: {
        email: body.email,
        password,
        firstName: body.firstName,
        lastName: body.lastName,
        role: body.role,
        companyId: req.user.companyId,
      },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        role: true,
        isActive: true,
        createdAt: true,
      },
    });

    await auditService.record({
      companyId: req.user.companyId,
      userId: req.user.id,
      action: 'TEAM_MEMBER_INVITED',
      entityType: 'User',
      entityId: user.id,
      metadata: { email: user.email, role: user.role },
    });

    res.status(201).json({
      success: true,
      data: {
        ...user,
        temporaryPassword: body.password ? undefined : temporaryPassword,
      },
    });
  } catch (error) {
    if (error instanceof z.ZodError) return next(new AppError(error.errors.map((e) => e.message).join(', '), 400));
    next(error);
  }
};

export const updateTeamMemberRole = async (req: Request, res: Response, next: NextFunction) => {
  try {
    assertCanManageTeam(req.user);
    const body = updateRoleSchema.parse(req.body);

    const target = await prisma.user.findFirst({
      where: { id: req.params.id as string, companyId: req.user.companyId },
    });
    if (!target) throw new AppError('Team member not found', 404);

    assertCanModifyTeamMember({ id: req.user.id, role: req.user.role }, { id: target.id, role: target.role }, body.role);

    const user = await prisma.user.update({
      where: { id: target.id },
      data: { role: body.role },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        role: true,
        isActive: true,
        createdAt: true,
      },
    });

    await auditService.record({
      companyId: req.user.companyId,
      userId: req.user.id,
      action: 'TEAM_MEMBER_ROLE_UPDATED',
      entityType: 'User',
      entityId: user.id,
      metadata: { email: user.email, role: user.role },
    });

    res.json({ success: true, data: user });
  } catch (error) {
    if (error instanceof z.ZodError) return next(new AppError(error.errors.map((e) => e.message).join(', '), 400));
    next(error);
  }
};

export const deactivateTeamMember = async (req: Request, res: Response, next: NextFunction) => {
  try {
    assertCanManageTeam(req.user);

    const target = await prisma.user.findFirst({
      where: { id: req.params.id as string, companyId: req.user.companyId },
    });
    if (!target) throw new AppError('Team member not found', 404);

    assertCanModifyTeamMember({ id: req.user.id, role: req.user.role }, { id: target.id, role: target.role });

    const user = await prisma.user.update({
      where: { id: target.id },
      data: { isActive: false },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        role: true,
        isActive: true,
        createdAt: true,
      },
    });

    await auditService.record({
      companyId: req.user.companyId,
      userId: req.user.id,
      action: 'TEAM_MEMBER_DEACTIVATED',
      entityType: 'User',
      entityId: user.id,
      metadata: { email: user.email, role: user.role },
    });

    res.json({ success: true, data: user });
  } catch (error) {
    next(error);
  }
};
