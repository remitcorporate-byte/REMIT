import { Request, Response, NextFunction } from 'express';
import { PlatformRole } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { AppError } from './errorHandler';
import { verifyPlatformToken, platformIdleMs } from '../platform/tokens';
import { PlatformPermission, roleHasPermission } from '../platform/permissions';

declare global { namespace Express { interface Request { platformUser?: { id: string; email: string; firstName: string; lastName: string; role: PlatformRole }; platformSessionId?: string } } }
export function platformAllowlist(req: Request, _res: Response, next: NextFunction) {
  const list = process.env.PLATFORM_IP_ALLOWLIST?.split(',').map(x => x.trim()).filter(Boolean);
  if (!list?.length || list.includes(req.ip || '') || list.includes((req.ip || '').replace(/^::ffff:/, ''))) return next();
  // Node supports exact addresses here; CIDR support is added below without an external dependency.
  const ip = req.ip || '';
  const allowed = list.some(cidr => {
    const [base, prefix] = cidr.split('/');
    if (prefix === undefined || !/^\d+$/.test(prefix)) return false;
    const bits = Number(prefix);
    if (bits < 0 || bits > 32) return false;
    const octets = (value: string) => value.replace(/^::ffff:/, '').split('.').map(Number);
    const a = octets(ip), b = octets(base);
    if (a.length !== 4 || b.length !== 4 || [...a, ...b].some(x => !Number.isInteger(x) || x < 0 || x > 255)) return false;
    const mask = bits === 0 ? 0 : (0xffffffff << (32 - bits)) >>> 0;
    const num = (v: number[]) => (((v[0] << 24) | (v[1] << 16) | (v[2] << 8) | v[3]) >>> 0);
    return (num(a) & mask) === (num(b) & mask);
  });
  next(allowed ? undefined : new AppError('Platform access is not allowed from this IP', 403));
}
export async function protectPlatform(req: Request, _res: Response, next: NextFunction) {
  try {
    const token = req.headers.authorization?.startsWith('Bearer ') ? req.headers.authorization.slice(7) : '';
    if (!token) throw new AppError('Not authorized', 401);
    const claims = verifyPlatformToken(token);
    if (!claims.sub || !claims.sid || !claims.iat) throw new AppError('Not authorized', 401);
    const [session, user] = await Promise.all([prisma.platformSession.findUnique({ where: { id: claims.sid } }), prisma.platformUser.findUnique({ where: { id: claims.sub }, select: { id: true, email: true, firstName: true, lastName: true, role: true, isActive: true, passwordChangedAt: true } })]);
    if (!session || session.userId !== claims.sub || session.revokedAt || session.expiresAt <= new Date() || Date.now() - session.lastUsedAt.getTime() > platformIdleMs || !user?.isActive || (user.passwordChangedAt && claims.iat < Math.floor(user.passwordChangedAt.getTime() / 1000))) throw new AppError('Session expired', 401);
    req.platformUser = user; req.platformSessionId = session.id; next();
  } catch { next(new AppError('Not authorized', 401)); }
}
export const requirePlatformPermission = (permission: PlatformPermission) => (req: Request, _res: Response, next: NextFunction) => next(req.platformUser && roleHasPermission(req.platformUser.role, permission) ? undefined : new AppError('Not authorized for this action', 403));
