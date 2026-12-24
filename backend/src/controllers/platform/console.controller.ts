import { Request, Response, NextFunction } from 'express';
import { Plan, Prisma, PlatformRole, SupportTicketStatus } from '@prisma/client';
import { z } from 'zod';
import crypto from 'node:crypto';
import { prisma } from '../../lib/prisma';
import { DISCOUNT_TERMS, MAX_DISCOUNT, planState } from '../../plans/plans';
import { AppError } from '../../middleware/errorHandler';
import { auditData } from '../../services/platformAudit.service';
import { sendEmail } from '../../services/email.service';
import config from '../../config';
import { hashToken } from '../../platform/tokens';

const wrap = (fn: (req: Request, res: Response) => Promise<void>) => async (req: Request, res: Response, next: NextFunction) => { try { await fn(req, res); } catch (e) { next(e instanceof z.ZodError ? new AppError(e.errors.map(x => x.message).join(', '), 400) : e); } };
const page = (req: Request) => Math.max(1, Number(req.query.page) || 1);
const size = (req: Request) => Math.min(100, Math.max(1, Number(req.query.pageSize) || 25));
const list = (res: Response, data: unknown[], total: number, p: number, take: number) => res.json({ success: true, data, pagination: { page: p, pageSize: take, total, totalPages: Math.ceil(total / take) } });
const id = (req: Request) => z.string().uuid().parse(req.params.id);
const date = (v: unknown) => v ? z.coerce.date().parse(v) : undefined;
const range = (req: Request) => ({ ...(req.query.from && { gte: date(req.query.from) }), ...(req.query.to && { lte: date(req.query.to) }) });
const openStatuses: SupportTicketStatus[] = ['OPEN', 'IN_PROGRESS', 'WAITING_FOR_CUSTOMER'];
const moneyTransaction = { id: true, companyId: true, type: true, status: true, amount: true, description: true, paystackReference: true, createdAt: true, updatedAt: true, company: { select: { name: true } } } as const;
const payrollSelect = { id: true, companyId: true, status: true, totalAmount: true, employeeCount: true, scheduledDate: true, processingStartedAt: true, processingHeartbeatAt: true, createdAt: true, company: { select: { name: true } }, approvedBy: { select: { firstName: true, lastName: true, email: true } } } as const;
const attention = (run: { status: string; processingHeartbeatAt: Date | null; processingStartedAt: Date | null }) => run.status === 'FAILED' || (run.status === 'PROCESSING' && (run.processingHeartbeatAt || run.processingStartedAt || new Date()).getTime() < Date.now() - Number(process.env.PAYROLL_PROCESSING_TIMEOUT_MS || 900000));

export const companies = wrap(async (req, res) => {
  const p = page(req), take = size(req), search = String(req.query.search || '').trim(), status = req.query.status;
  if (status && !['active', 'suspended'].includes(String(status))) throw new AppError('Invalid status', 400);
  const where: Prisma.CompanyWhereInput = { ...(status && { isActive: status === 'active' }), ...(search && { OR: [{ name: { contains: search, mode: 'insensitive' } }, { email: { contains: search, mode: 'insensitive' } }] }) };
  const [rows, total] = await Promise.all([prisma.company.findMany({ where, skip: (p - 1) * take, take, orderBy: { createdAt: req.query.sort === 'oldest' ? 'asc' : 'desc' }, select: { id: true, name: true, email: true, isActive: true, plan: true, planPaidUntil: true, createdAt: true, suspendedAt: true, wallet: { select: { balance: true, reservedBalance: true } }, _count: { select: { employees: true, payrolls: true } } } }), prisma.company.count({ where })]);
  list(res, rows, total, p, take);
});
export const companyDetail = wrap(async (req, res) => {
  const company = await prisma.company.findUnique({ where: { id: id(req) }, select: { id: true, name: true, email: true, phone: true, address: true, isActive: true, plan: true, planPaidUntil: true, createdAt: true, suspendedAt: true, suspendedReason: true, suspendedBy: { select: { firstName: true, lastName: true } }, owner: { select: { firstName: true, lastName: true, email: true } }, users: { select: { id: true, firstName: true, lastName: true, email: true, role: true, isActive: true } }, wallet: { select: { balance: true, reservedBalance: true, currency: true } }, _count: { select: { employees: true, payrolls: true } }, payrolls: { take: 10, orderBy: { createdAt: 'desc' }, select: payrollSelect }, transactions: { take: 10, orderBy: { createdAt: 'desc' }, select: moneyTransaction }, supportTickets: { where: { status: { in: openStatuses } }, take: 20, orderBy: { lastMessageAt: 'desc' }, select: { id: true, reference: true, subject: true, status: true, priority: true } }, auditLogs: { take: 25, orderBy: { createdAt: 'desc' }, select: { id: true, action: true, entityType: true, entityId: true, metadata: true, createdAt: true } } } });
  if (!company) throw new AppError('Company not found', 404);
  await prisma.platformAuditLog.create({ data: auditData(req, 'COMPANY_VIEWED', 'Company', company.id, company.id) });
  res.json({ success: true, data: company });
});
export const suspension = (active: boolean) => wrap(async (req, res) => {
  const companyId = id(req), { reason } = z.object({ reason: z.string().trim().min(10).max(500) }).parse(req.body);
  const company = await prisma.company.findUnique({ where: { id: companyId }, select: { id: true, isActive: true } });
  if (!company) throw new AppError('Company not found', 404);
  if (company.isActive === active) throw new AppError(`Company is already ${active ? 'active' : 'suspended'}`, 409);
  const updated = await prisma.$transaction(async tx => {
    const result = await tx.company.update({ where: { id: companyId }, data: { isActive: active, suspendedAt: active ? null : new Date(), suspendedReason: active ? null : reason, suspendedById: active ? null : req.platformUser!.id }, select: { id: true, isActive: true, suspendedAt: true, suspendedReason: true } });
    await tx.platformAuditLog.create({ data: auditData(req, active ? 'COMPANY_REACTIVATED' : 'COMPANY_SUSPENDED', 'Company', companyId, companyId, { reason }) });
    await tx.auditLog.create({ data: { companyId, action: active ? 'COMPANY_REACTIVATED' : 'COMPANY_SUSPENDED', entityType: 'Company', entityId: companyId, metadata: { reason } } });
    return result;
  });
  res.json({ success: true, data: updated });
});
export const changePlan = wrap(async (req, res) => {
  const companyId = id(req), { plan } = z.object({ plan: z.nativeEnum(Plan) }).parse(req.body);
  const updated = await prisma.$transaction(async tx => {
    const company = await tx.company.findUnique({ where: { id: companyId }, select: { plan: true, planPaidUntil: true } });
    if (!company) throw new AppError('Company not found', 404);
    const current = planState(company);
    if (plan === 'STARTER' ? current.plan === plan : current.status === 'OPEN') throw new AppError('Company is already on this plan', 409);
    if (plan === 'STARTER') {
      if (current.status === 'ACTIVE') throw new AppError('This company has paid for Plus. It can pay for Starter when Plus ends.', 409);
      // Dropping the plan must never quietly change what someone is paid.
      const taxed = await tx.employee.count({ where: { companyId, OR: [{ payeEnabled: true }, { pensionEnabled: true }] } });
      if (taxed > 0) throw new AppError(`${taxed} ${taxed === 1 ? 'employee still has' : 'employees still have'} tax or pension switched on. The company must switch it off before moving to Starter.`, 409);
    }
    // Starter time that was already paid for is still theirs when free Plus is taken away.
    const paid = plan === 'STARTER' ? await tx.planPayment.aggregate({ where: { companyId, plan, status: 'SUCCESS', convertedAt: null }, _max: { periodEnd: true } }) : null;
    const result = await tx.company.update({ where: { id: companyId }, data: { plan, planPaidUntil: paid?._max.periodEnd ?? null, planReminder: 0 }, select: { id: true, plan: true, planPaidUntil: true } });
    await tx.platformAuditLog.create({ data: auditData(req, 'COMPANY_PLAN_CHANGED', 'Company', companyId, companyId, { from: current.plan, to: plan }) });
    await tx.auditLog.create({ data: { companyId, action: 'COMPANY_PLAN_CHANGED', entityType: 'Company', entityId: companyId, metadata: { from: current.plan, to: plan } } });
    return result;
  });
  res.json({ success: true, data: updated });
});
export const planDiscounts = wrap(async (_req, res) => {
  res.json({ success: true, data: await prisma.planDiscount.findMany({ orderBy: { months: 'asc' }, select: { months: true, percent: true } }) });
});
export const changePlanDiscounts = wrap(async (req, res) => {
  const { discounts } = z.object({
    discounts: z.array(z.object({
      months: z.number().refine(value => (DISCOUNT_TERMS as readonly number[]).includes(value), 'Choose 3, 6 or 12 months'),
      percent: z.number({ invalid_type_error: 'Enter a number' }).int('Use a whole number').min(0, 'A discount cannot be below 0%').max(MAX_DISCOUNT, `A discount cannot be above ${MAX_DISCOUNT}%`),
    })).min(1).max(DISCOUNT_TERMS.length),
  }).parse(req.body);
  await prisma.$transaction(async tx => {
    const before = await tx.planDiscount.findMany({ select: { months: true, percent: true }, orderBy: { months: 'asc' } });
    for (const { months, percent } of discounts) await tx.planDiscount.upsert({ where: { months }, create: { months, percent }, update: { percent } });
    await tx.platformAuditLog.create({ data: auditData(req, 'PLAN_DISCOUNTS_CHANGED', 'PlanDiscount', undefined, undefined, { from: before, to: discounts }) });
  });
  res.json({ success: true, data: await prisma.planDiscount.findMany({ orderBy: { months: 'asc' }, select: { months: true, percent: true } }) });
});
export const payrolls = wrap(async (req, res) => {
  const p = page(req), take = size(req), where: Prisma.PayrollWhereInput = { ...(req.query.companyId && { companyId: String(req.query.companyId) }), ...(req.query.status && { status: z.enum(['DRAFT','PENDING_APPROVAL','SCHEDULED','PROCESSING','COMPLETED','FAILED','CANCELLED']).parse(req.query.status) }), ...(req.query.from || req.query.to ? { createdAt: range(req) } : {}) };
  const [rows, total] = await Promise.all([prisma.payroll.findMany({ where, take, skip: (p - 1) * take, orderBy: { createdAt: 'desc' }, select: payrollSelect }), prisma.payroll.count({ where })]);
  list(res, rows.map(x => ({ ...x, attentionNeeded: attention(x) })), total, p, take);
});
export const payrollDetail = wrap(async (req, res) => {
  const run = await prisma.payroll.findUnique({ where: { id: id(req) }, select: { ...payrollSelect, payrollEmployees: { select: { id: true, amount: true, status: true, employee: { select: { firstName: true, lastName: true, bankName: true, accountNumberLast4: true } }, transaction: { select: { status: true, paystackReference: true } } } } } });
  if (!run) throw new AppError('Payroll not found', 404);
  await prisma.platformAuditLog.create({ data: auditData(req, 'PAYROLL_VIEWED', 'Payroll', run.id, run.companyId) });
  res.json({ success: true, data: { ...run, attentionNeeded: attention(run), payrollEmployees: run.payrollEmployees.map(line => ({ ...line, employee: { ...line.employee, accountNumber: `****${line.employee.accountNumberLast4 || '????'}` } })) } });
});
export const transactions = wrap(async (req, res) => {
  const p = page(req), take = size(req), where: Prisma.TransactionWhereInput = { ...(req.query.companyId && { companyId: String(req.query.companyId) }), ...(req.query.type && { type: z.enum(['DEPOSIT','WITHDRAWAL','PAYROLL_DEBIT','REFUND']).parse(req.query.type) }), ...(req.query.status && { status: z.enum(['PENDING','SUCCESS','FAILED','REVERSED']).parse(req.query.status) }), ...(req.query.reference && { paystackReference: { contains: String(req.query.reference), mode: 'insensitive' } }), ...(req.query.from || req.query.to ? { createdAt: range(req) } : {}) };
  const [rows, total] = await Promise.all([prisma.transaction.findMany({ where, take, skip: (p - 1) * take, orderBy: { createdAt: 'desc' }, select: moneyTransaction }), prisma.transaction.count({ where })]); list(res, rows, total, p, take);
});
export const reconciliation = wrap(async (req, res) => {
  const p = page(req), take = size(req), where: Prisma.TransactionWhereInput = { type: 'PAYROLL_DEBIT', OR: [{ status: 'PENDING', createdAt: { lt: new Date(Date.now() - Number(process.env.TRANSFER_RECONCILIATION_MIN_AGE_MS || 120000)) } }, { status: 'FAILED', createdAt: { gte: new Date(Date.now() - 7 * 86400000) } }] };
  const [rows, total] = await Promise.all([prisma.transaction.findMany({ where, take, skip: (p - 1) * take, orderBy: { createdAt: 'desc' }, select: moneyTransaction }), prisma.transaction.count({ where })]); list(res, rows, total, p, take);
});
const ticketSelect = { id: true, reference: true, companyId: true, company: { select: { name: true } }, subject: true, status: true, priority: true, category: true, createdAt: true, lastMessageAt: true, assignedToId: true, assignedTo: { select: { firstName: true, lastName: true, email: true } }, createdBy: { select: { firstName: true, lastName: true, email: true } } } as const;
export const tickets = wrap(async (req, res) => {
  const p = page(req), take = size(req), assigned = String(req.query.assigned || 'any'); if (!['any','me','unassigned'].includes(assigned)) throw new AppError('Invalid assignment filter', 400);
  const where: Prisma.SupportTicketWhereInput = { ...(req.query.status && { status: z.nativeEnum(SupportTicketStatus).parse(req.query.status) }), ...(req.query.priority && { priority: z.enum(['LOW','NORMAL','HIGH','URGENT']).parse(req.query.priority) }), ...(req.query.companyId && { companyId: String(req.query.companyId) }), ...(assigned === 'me' && { assignedToId: req.platformUser!.id }), ...(assigned === 'unassigned' && { assignedToId: null }), ...(req.query.search && { OR: [{ subject: { contains: String(req.query.search), mode: 'insensitive' } }, { reference: { contains: String(req.query.search), mode: 'insensitive' } }] }) };
  const [rows, total] = await Promise.all([prisma.supportTicket.findMany({ where, take, skip: (p - 1) * take, orderBy: { lastMessageAt: 'desc' }, select: ticketSelect }), prisma.supportTicket.count({ where })]); list(res, rows, total, p, take);
});
export const ticketDetail = wrap(async (req, res) => { const ticket = await prisma.supportTicket.findUnique({ where: { id: id(req) }, select: { ...ticketSelect, messages: { orderBy: { createdAt: 'asc' }, select: { id: true, body: true, senderType: true, isInternal: true, createdAt: true, author: { select: { firstName: true, lastName: true } }, platformAuthor: { select: { firstName: true, lastName: true } } } } } }); if (!ticket) throw new AppError('Ticket not found', 404); res.json({ success: true, data: ticket }); });
export const ticketAction = (kind: 'assign' | 'status' | 'reply' | 'notes') => wrap(async (req, res) => {
  const ticket = await prisma.supportTicket.findUnique({ where: { id: id(req) }, select: { id: true, companyId: true, createdById: true, status: true, assignedToId: true } }); if (!ticket) throw new AppError('Ticket not found', 404);
  const body = (kind === 'assign' ? z.object({ staffId: z.string().uuid().nullable() }).parse(req.body) : kind === 'status' ? z.object({ status: z.nativeEnum(SupportTicketStatus) }).parse(req.body) : z.object({ body: z.string().trim().min(1).max(5000) }).parse(req.body)) as { staffId: string | null; status: SupportTicketStatus; body: string };
  if (kind === 'status' && ticket.status === 'CLOSED') throw new AppError('Closed tickets cannot change status', 409);
  if (kind === 'assign' && body.staffId) { const staff = await prisma.platformUser.findUnique({ where: { id: body.staffId } }); if (!staff?.isActive || staff.role === 'AUDITOR') throw new AppError('Staff member cannot be assigned', 400); }
  if ((kind === 'reply' || kind === 'notes') && ticket.status === 'CLOSED') throw new AppError('Closed tickets cannot receive messages', 409);
  const action = { assign: 'TICKET_ASSIGNED', status: 'TICKET_STATUS_CHANGED', reply: 'TICKET_REPLIED', notes: 'TICKET_NOTE_ADDED' } as const;
  await prisma.$transaction(async tx => {
    if (kind === 'assign') await tx.supportTicket.update({ where: { id: ticket.id }, data: { assignedToId: body.staffId } });
    if (kind === 'status') await tx.supportTicket.update({ where: { id: ticket.id }, data: { status: body.status, resolvedAt: body.status === 'RESOLVED' ? new Date() : null, closedAt: body.status === 'CLOSED' ? new Date() : null } });
    if (kind === 'reply' || kind === 'notes') { await tx.supportMessage.create({ data: { ticketId: ticket.id, authorPlatformUserId: req.platformUser!.id, senderType: 'SUPPORT', body: body.body, isInternal: kind === 'notes' } }); await tx.supportTicket.update({ where: { id: ticket.id }, data: { lastMessageAt: new Date(), ...(kind === 'reply' && ticket.status === 'RESOLVED' && { status: 'WAITING_FOR_CUSTOMER', resolvedAt: null }) } }); if (kind === 'reply') await tx.notification.create({ data: { companyId: ticket.companyId, userId: ticket.createdById, type: 'GENERAL', title: 'Paymeo Support replied', message: 'You have a new reply on your support ticket.' } }); }
    await tx.platformAuditLog.create({ data: auditData(req, action[kind], 'SupportTicket', ticket.id, ticket.companyId, kind === 'reply' || kind === 'notes' ? {} : { previous: kind === 'assign' ? ticket.assignedToId : ticket.status, next: kind === 'assign' ? body.staffId : body.status }) });
  }); res.json({ success: true });
});
export const audit = wrap(async (req, res) => { const p = page(req), take = size(req), where: Prisma.PlatformAuditLogWhereInput = { ...(req.query.actorId && { actorId: String(req.query.actorId) }), ...(req.query.companyId && { companyId: String(req.query.companyId) }), ...(req.query.action && { action: String(req.query.action) }), ...(req.query.from || req.query.to ? { createdAt: range(req) } : {}) }; const [rows, total] = await Promise.all([prisma.platformAuditLog.findMany({ where, take, skip: (p - 1) * take, orderBy: { createdAt: 'desc' }, include: { actor: { select: { firstName: true, lastName: true, email: true } }, company: { select: { name: true } } } }), prisma.platformAuditLog.count({ where })]); list(res, rows, total, p, take); });
const staffSelect = { id: true, email: true, firstName: true, lastName: true, role: true, isActive: true, createdAt: true, lastLoginAt: true } as const;
export const staff = wrap(async (_req, res) => { const rows = await prisma.platformUser.findMany({ select: staffSelect, orderBy: { createdAt: 'asc' } }); res.json({ success: true, data: rows }); });
export const assignableStaff = wrap(async (_req, res) => { const rows = await prisma.platformUser.findMany({ where: { isActive: true, role: { in: ['SUPER_ADMIN','SUPPORT_AGENT'] } }, select: { id: true, firstName: true, lastName: true }, orderBy: { firstName: 'asc' } }); res.json({ success: true, data: rows }); });
async function invite(userId: string, email: string) { const token = crypto.randomBytes(32).toString('base64url'); await prisma.platformOneTimeCode.create({ data: { userId, purpose: 'SET_PASSWORD', codeHash: hashToken(token), expiresAt: new Date(Date.now() + 86400000) } }); await sendEmail({ to: email, subject: 'Your Paymeo Platform Console invitation', text: `Set your password: ${config.auth.appUrl}/console/set-password?token=${token}` }); }
export const createStaff = wrap(async (req, res) => { const body = z.object({ email: z.string().email(), firstName: z.string().trim().min(1), lastName: z.string().trim().min(1), role: z.nativeEnum(PlatformRole) }).parse(req.body); const email = body.email.trim().toLowerCase(); const user = await prisma.$transaction(async tx => { const created = await tx.platformUser.create({ data: { ...body, email, createdById: req.platformUser!.id }, select: staffSelect }); await tx.platformAuditLog.create({ data: auditData(req, 'STAFF_CREATED', 'PlatformUser', created.id, null, { role: body.role }) }); return created; }); await invite(user.id, user.email); res.status(201).json({ success: true, data: user }); });
export function assertStaffChange(actorId: string, staffId: string, previous: { role: PlatformRole; isActive: boolean }, body: { role?: PlatformRole; isActive?: boolean }, activeSuperAdmins: number) { if (staffId === actorId && ((body.role && body.role !== previous.role) || body.isActive === false)) throw new AppError('Cannot change your own role or deactivate yourself', 409); if (previous.role === 'SUPER_ADMIN' && previous.isActive && ((body.role && body.role !== 'SUPER_ADMIN') || body.isActive === false) && activeSuperAdmins <= 1) throw new AppError('At least one active Super Admin is required', 409); }
export const updateStaff = wrap(async (req, res) => { const staffId = id(req), body = z.object({ role: z.nativeEnum(PlatformRole).optional(), isActive: z.boolean().optional() }).refine(x => x.role !== undefined || x.isActive !== undefined).parse(req.body); const action = body.isActive === false ? 'STAFF_DEACTIVATED' : body.isActive === true ? 'STAFF_REACTIVATED' : 'STAFF_ROLE_CHANGED'; const result = await prisma.$transaction(async tx => { await tx.$executeRaw`SELECT pg_advisory_xact_lock(72419246)`; const previous = await tx.platformUser.findUnique({ where: { id: staffId } }); if (!previous) throw new AppError('Staff member not found', 404); const count = await tx.platformUser.count({ where: { role: 'SUPER_ADMIN', isActive: true } }); assertStaffChange(req.platformUser!.id, staffId, previous, body, count); const updated = await tx.platformUser.update({ where: { id: staffId }, data: body, select: staffSelect }); if (body.isActive === false) await tx.platformSession.updateMany({ where: { userId: staffId, revokedAt: null }, data: { revokedAt: new Date(), revokedReason: 'deactivated' } }); await tx.platformAuditLog.create({ data: auditData(req, action, 'PlatformUser', staffId, null, { previousRole: previous.role, nextRole: updated.role, previousActive: previous.isActive, nextActive: updated.isActive }) }); return updated; }); res.json({ success: true, data: result }); });
export const signOutStaff = wrap(async (req, res) => { const staffId = id(req); await prisma.$transaction(async tx => { const user = await tx.platformUser.findUnique({ where: { id: staffId } }); if (!user) throw new AppError('Staff member not found', 404); await tx.platformSession.updateMany({ where: { userId: staffId, revokedAt: null }, data: { revokedAt: new Date(), revokedReason: 'staff_forced' } }); await tx.platformAuditLog.create({ data: auditData(req, 'STAFF_SIGNED_OUT', 'PlatformUser', staffId) }); }); res.json({ success: true }); });
export const resendInvite = wrap(async (req, res) => { const user = await prisma.platformUser.findUnique({ where: { id: id(req) }, select: staffSelect }); if (!user) throw new AppError('Staff member not found', 404); const token = crypto.randomBytes(32).toString('base64url'); await prisma.$transaction(async tx => { await tx.platformOneTimeCode.create({ data: { userId: user.id, purpose: 'SET_PASSWORD', codeHash: hashToken(token), expiresAt: new Date(Date.now() + 86400000) } }); await tx.platformAuditLog.create({ data: auditData(req, 'STAFF_CREATED', 'PlatformUser', user.id, null, { inviteResent: true }) }); }); await sendEmail({ to: user.email, subject: 'Your Paymeo Platform Console invitation', text: `Set your password: ${config.auth.appUrl}/console/set-password?token=${token}` }); res.json({ success: true }); });
