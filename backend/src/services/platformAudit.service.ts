import { Request } from 'express';
import { Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma';

export const platformActions = ['STAFF_LOGIN', 'STAFF_LOGIN_FAILED', 'STAFF_LOGOUT', 'STAFF_CREATED', 'STAFF_ROLE_CHANGED', 'STAFF_DEACTIVATED', 'STAFF_REACTIVATED', 'STAFF_SIGNED_OUT', 'STAFF_PASSWORD_SET', 'COMPANY_VIEWED', 'COMPANY_SUSPENDED', 'COMPANY_PLAN_CHANGED', 'PLAN_DISCOUNTS_CHANGED', 'COMPANY_REACTIVATED', 'PAYROLL_VIEWED', 'TICKET_ASSIGNED', 'TICKET_STATUS_CHANGED', 'TICKET_REPLIED', 'TICKET_NOTE_ADDED'] as const;
export type PlatformAction = typeof platformActions[number];
export function auditData(req: Request, action: PlatformAction, entityType: string, entityId?: string | null, companyId?: string | null, metadata?: Record<string, unknown>): Prisma.PlatformAuditLogUncheckedCreateInput {
  return { actorId: req.platformUser?.id || null, action, entityType, entityId, companyId, metadata: metadata as Prisma.InputJsonValue | undefined, ipAddress: req.ip, userAgent: req.get('user-agent') || null };
}
export const platformAudit = (req: Request, action: PlatformAction, entityType: string, entityId?: string | null, companyId?: string | null, metadata?: Record<string, unknown>) => prisma.platformAuditLog.create({ data: auditData(req, action, entityType, entityId, companyId, metadata) });
