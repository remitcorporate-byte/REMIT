import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { prisma } from '../../lib/prisma';
import { AppError } from '../../middleware/errorHandler';
import { parseCookieHeader } from '../../middleware/auth';
import { passwordSchema } from '../auth.controller';
import { sendEmail } from '../../services/email.service';
import config from '../../config';
import { getPermissions } from '../../platform/permissions';
import { generateRefreshToken, hashToken, platformAbsoluteMs, platformIdleMs, platformToken } from '../../platform/tokens';
import { auditData, platformAudit } from '../../services/platformAudit.service';

const invalid = () => new AppError('Invalid credentials', 401);
const dummyHash = bcrypt.hashSync('paymeo-platform-timing', 12);
const safe = (u: { id: string; email: string; firstName: string; lastName: string; role: any }) => ({ id: u.id, email: u.email, firstName: u.firstName, lastName: u.lastName, role: u.role, permissions: getPermissions(u.role) });
export const platformRefreshCookie = (token: string, maxAge = platformAbsoluteMs / 1000, production = config.env === 'production', crossSite = config.auth.cookieCrossSite) => `paymeo_platform_rt=${encodeURIComponent(token)}; Max-Age=${maxAge}; Path=/api/v1/platform; HttpOnly; SameSite=${crossSite ? 'None' : 'Lax'}${production || crossSite ? '; Secure' : ''}`;
const cookie = (res: Response, token: string, maxAge = platformAbsoluteMs / 1000) => res.setHeader('Set-Cookie', platformRefreshCookie(token, maxAge));
const handle = (next: NextFunction, e: unknown) => next(e instanceof z.ZodError ? new AppError(e.errors.map(x => x.message).join(', '), 400) : e);

export async function login(req: Request, res: Response, next: NextFunction) {
  try {
    const body = z.object({ email: z.string().email(), password: z.string().min(1) }).parse(req.body);
    const email = body.email.trim().toLowerCase();
    const user = await prisma.platformUser.findUnique({ where: { email } });
    const valid = await bcrypt.compare(body.password, user?.password || dummyHash);
    if (!user || !valid || !user.isActive) { await platformAudit(req, 'STAFF_LOGIN_FAILED', 'PlatformUser', user?.id, null, { email }); throw invalid(); }
    const code = crypto.randomInt(0, 1000000).toString().padStart(6, '0');
    const challenge = await prisma.platformOneTimeCode.create({ data: { userId: user.id, purpose: 'LOGIN', codeHash: hashToken(code), expiresAt: new Date(Date.now() + 10 * 60 * 1000) } });
    await sendEmail({ to: user.email, subject: 'Your Paymeo Platform Console sign-in code', text: `Your sign-in code is ${code}. It expires in 10 minutes.` });
    res.json({ success: true, data: { challengeId: challenge.id } });
  } catch (e) { handle(next, e); }
}
export async function verify(req: Request, res: Response, next: NextFunction) {
  try {
    const { challengeId, code } = z.object({ challengeId: z.string().uuid(), code: z.string().regex(/^\d{6}$/) }).parse(req.body);
    const challenge = await prisma.platformOneTimeCode.findUnique({ where: { id: challengeId }, include: { user: true } });
    if (!challenge || challenge.purpose !== 'LOGIN' || challenge.consumedAt || challenge.expiresAt <= new Date() || challenge.attempts >= 5 || !challenge.user.isActive) throw invalid();
    if (challenge.codeHash !== hashToken(code)) { await prisma.platformOneTimeCode.update({ where: { id: challenge.id }, data: { attempts: { increment: 1 } } }); throw invalid(); }
    const now = new Date(), raw = generateRefreshToken(), familyId = crypto.randomUUID();
    const session = await prisma.$transaction(async tx => {
      const used = await tx.platformOneTimeCode.updateMany({ where: { id: challenge.id, consumedAt: null, attempts: { lt: 5 }, expiresAt: { gt: now } }, data: { consumedAt: now } });
      if (used.count !== 1) throw invalid();
      const s = await tx.platformSession.create({ data: { userId: challenge.userId, refreshTokenHash: hashToken(raw), familyId, ipAddress: req.ip, userAgent: req.get('user-agent'), expiresAt: new Date(now.getTime() + platformAbsoluteMs), lastUsedAt: now } });
      await tx.platformUser.update({ where: { id: challenge.userId }, data: { lastLoginAt: now } });
      await tx.platformAuditLog.create({ data: { ...auditData(req, 'STAFF_LOGIN', 'PlatformUser', challenge.userId), actorId: challenge.userId } });
      return s;
    });
    cookie(res, raw);
    res.json({ success: true, data: { accessToken: platformToken(challenge.userId, session.id), user: safe(challenge.user) } });
  } catch (e) { handle(next, e); }
}
export async function refresh(req: Request, res: Response, next: NextFunction) {
  try {
    const raw = parseCookieHeader(req.headers.cookie).paymeo_platform_rt;
    if (!raw) throw invalid();
    const old = await prisma.platformSession.findUnique({ where: { refreshTokenHash: hashToken(raw) }, include: { user: true } });
    if (!old || old.revokedAt || !old.user.isActive || old.expiresAt <= new Date() || Date.now() - old.lastUsedAt.getTime() > platformIdleMs) throw invalid();
    const nextRaw = generateRefreshToken(), now = new Date();
    const session = await prisma.$transaction(async tx => {
      const claim = await tx.platformSession.updateMany({ where: { id: old.id, revokedAt: null }, data: { revokedAt: now, revokedReason: 'rotated', lastUsedAt: now } });
      if (claim.count !== 1) throw invalid();
      const nextSession = await tx.platformSession.create({ data: { userId: old.userId, refreshTokenHash: hashToken(nextRaw), familyId: old.familyId, ipAddress: req.ip, userAgent: req.get('user-agent'), createdAt: now, lastUsedAt: now, expiresAt: old.expiresAt } });
      await tx.platformSession.update({ where: { id: old.id }, data: { replacedById: nextSession.id } });
      return nextSession;
    });
    cookie(res, nextRaw, Math.max(0, Math.floor((session.expiresAt.getTime() - now.getTime()) / 1000)));
    res.json({ success: true, data: { accessToken: platformToken(old.userId, session.id), user: safe(old.user) } });
  } catch (e) { handle(next, e); }
}
export async function logout(req: Request, res: Response, next: NextFunction) {
  try { await prisma.$transaction(async tx => { await tx.platformSession.update({ where: { id: req.platformSessionId! }, data: { revokedAt: new Date(), revokedReason: 'logout' } }); await tx.platformAuditLog.create({ data: auditData(req, 'STAFF_LOGOUT', 'PlatformSession', req.platformSessionId) }); }); cookie(res, '', 0); res.json({ success: true }); } catch (e) { next(e); }
}
export const me = (req: Request, res: Response) => res.json({ success: true, data: safe(req.platformUser!) });
export async function setPassword(req: Request, res: Response, next: NextFunction) {
  try {
    const { token, password } = z.object({ token: z.string().min(1), password: passwordSchema }).parse(req.body);
    const code = await prisma.platformOneTimeCode.findFirst({ where: { purpose: 'SET_PASSWORD', codeHash: hashToken(token), consumedAt: null, expiresAt: { gt: new Date() } } });
    if (!code) throw new AppError('Invitation invalid or expired', 400);
    const now = new Date();
    await prisma.$transaction(async tx => { const used = await tx.platformOneTimeCode.updateMany({ where: { id: code.id, consumedAt: null, expiresAt: { gt: now } }, data: { consumedAt: now } }); if (!used.count) throw new AppError('Invitation invalid or expired', 400); await tx.platformUser.update({ where: { id: code.userId }, data: { password: await bcrypt.hash(password, 12), passwordChangedAt: now } }); await tx.platformSession.updateMany({ where: { userId: code.userId, revokedAt: null }, data: { revokedAt: now, revokedReason: 'password_set' } }); await tx.platformAuditLog.create({ data: { ...auditData(req, 'STAFF_PASSWORD_SET', 'PlatformUser', code.userId), actorId: code.userId } }); });
    res.json({ success: true });
  } catch (e) { handle(next, e); }
}
