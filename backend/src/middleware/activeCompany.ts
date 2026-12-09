import { Request, Response, NextFunction } from 'express';
import { prisma } from '../lib/prisma';
import { AppError } from './errorHandler';

export class CompanySuspendedError extends AppError { code = 'COMPANY_SUSPENDED'; constructor() { super('Your company account is suspended. Contact Paymeo support.', 403); } }
export async function requireActiveCompany(req: Request, _res: Response, next: NextFunction) {
  try { if (!req.user?.companyId) throw new AppError('No company associated with this user', 400); const company = await prisma.company.findUnique({ where: { id: req.user.companyId }, select: { isActive: true } }); next(company?.isActive ? undefined : new CompanySuspendedError()); } catch (e) { next(e); }
}
