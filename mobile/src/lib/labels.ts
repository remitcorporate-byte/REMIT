import type {
  AssignableTeamRole,
  AuditLog,
  PayrollStatus,
  SupportTicketCategory,
  SupportTicketStatus,
  TeamRole,
  Transaction,
} from '@/src/types/api';

const labels: Record<string, string> = {
  OWNER: 'Owner',
  ADMIN: 'Admin',
  HR: 'HR',
  VIEWER: 'Viewer',
  EMPLOYEE: 'Employee',
  WEEKLY: 'Every week',
  BIWEEKLY: 'Every 2 weeks',
  MONTHLY: 'Every month',
  DEPOSIT: 'Deposit',
  WITHDRAWAL: 'Withdrawal',
  PAYROLL_DEBIT: 'Salary payment',
  REFUND: 'Refund',
  PENDING: 'Pending',
  PENDING_APPROVAL: 'Awaiting approval',
  SCHEDULED: 'Scheduled',
  PROCESSING: 'Processing',
  COMPLETED: 'Completed',
  FAILED: 'Failed',
  CANCELLED: 'Cancelled',
  DRAFT: 'Draft',
  OPEN: 'Open',
  IN_PROGRESS: 'In progress',
  WAITING_FOR_CUSTOMER: 'Waiting for you',
  RESOLVED: 'Resolved',
  CLOSED: 'Closed',
  PAYMENT_FAILURE: 'Payment failure',
  WALLET_FUNDING: 'Wallet funding',
  BANK_VERIFICATION: 'Bank verification',
  PAYROLL_ISSUE: 'Payroll issue',
  ACCOUNT_ACCESS: 'Account access',
  GENERAL: 'General',
  SUCCESS: 'Successful',
  REVERSED: 'Reversed',
};

const AUDIT_ACTION_LABELS: Record<string, string> = {
  LOGIN_SUCCESS: 'Signed in',
  LOGIN_FAILURE: 'Failed sign-in attempt',
  LOGOUT: 'Signed out',
  LOGOUT_ALL: 'Signed out of all devices',
  REFRESH_REUSE_DETECTED: 'Blocked reused session token',
  PASSWORD_CHANGED: 'Changed password',
  PASSWORD_RESET_REQUESTED: 'Requested password reset',
  PASSWORD_RESET_COMPLETED: 'Completed password reset',
  TEAM_MEMBER_INVITED: 'Invited a teammate',
  TEAM_MEMBER_ROLE_UPDATED: 'Changed a teammate role',
  TEAM_MEMBER_DEACTIVATED: 'Deactivated a teammate',
  EMPLOYEE_CREATED: 'Added an employee',
  EMPLOYEE_UPDATED: 'Updated an employee record',
  EMPLOYEE_DEACTIVATED: 'Deactivated an employee',
  EMPLOYEE_REACTIVATED: 'Reactivated an employee',
  PAYROLL_DRAFT_CREATED: 'Prepared a payroll draft',
  PAYROLL_DRAFT_UPDATED: 'Updated a payroll draft',
  PAYROLL_SUBMITTED: 'Submitted payroll for approval',
  PAYROLL_APPROVED: 'Approved a payroll run',
  PAYROLL_SCHEDULE_EXPORTED: 'Downloaded a tax or pension schedule',
  PAYROLL_CANCELLED: 'Cancelled a payroll run',
  PAYROLL_RETRY_REQUESTED: 'Retried failed payroll transfers',
  APPROVAL_CODE_ISSUED: 'Requested a payroll approval code',
  APPROVAL_CODE_USED: 'Verified a payroll approval code',
  APPROVAL_CODE_FAILED: 'Entered an invalid approval code',
  PLAN_PAYMENT_STARTED: 'Started a plan payment',
  PLAN_PAID: 'Paid for a plan',
  COMPANY_PLAN_CHANGED: 'Plan changed by Paymeo',
  DEPOSIT_INITIALIZED: 'Started a wallet deposit',
  DEPOSIT_VERIFIED: 'Confirmed a wallet deposit',
  COMPANY_UPDATED: 'Updated company profile',
  SUPPORT_TICKET_CREATED: 'Opened a support ticket',
  SUPPORT_TICKET_REPLIED: 'Replied to a support ticket',
  SUPPORT_TICKET_CLOSED: 'Closed a support ticket',
};

export const labelFor = (value: string) =>
  labels[value] ||
  AUDIT_ACTION_LABELS[value] ||
  value
    .replaceAll('_', ' ')
    .replaceAll('.', ' ')
    .toLowerCase()
    .replace(/(^|\s)\S/g, (letter) => letter.toUpperCase());

export const roleLabel = (role: TeamRole) => labelFor(role);
export const payrollStatusLabel = (status: PayrollStatus) => labelFor(status);
export const transactionTypeLabel = (type: Transaction['type']) => labelFor(type);
export const supportStatusLabel = (status: SupportTicketStatus) => labelFor(status);
export const supportCategoryLabel = (category: SupportTicketCategory) => labelFor(category);

export function auditActionLabel(action: string): string {
  return AUDIT_ACTION_LABELS[action] || labelFor(action);
}

export function auditActorName(entry: AuditLog): string {
  if (!entry.user) return 'System';
  const full = `${entry.user.firstName} ${entry.user.lastName}`.trim();
  return full || entry.user.email;
}

export function auditSentence(entry: AuditLog): string {
  const actor = auditActorName(entry);
  const meta = entry.metadata || {};
  const targetEmail = typeof meta.email === 'string' ? meta.email : undefined;
  const targetRole = typeof meta.role === 'string' ? labelFor(meta.role) : undefined;

  switch (entry.action) {
    case 'TEAM_MEMBER_INVITED':
      return `${actor} invited ${targetEmail || 'a teammate'}${targetRole ? ` as ${targetRole}` : ''}`;
    case 'TEAM_MEMBER_ROLE_UPDATED':
      return `${actor} changed ${targetEmail || 'a teammate'} to ${targetRole || 'a new role'}`;
    case 'TEAM_MEMBER_DEACTIVATED':
      return `${actor} deactivated ${targetEmail || 'a teammate'}`;
    case 'EMPLOYEE_CREATED':
      return `${actor} added employee ${targetEmail || 'record'}`;
    case 'EMPLOYEE_UPDATED':
      return `${actor} updated employee ${targetEmail || 'record'}`;
    case 'EMPLOYEE_DEACTIVATED':
      return `${actor} deactivated employee ${targetEmail || 'record'}`;
    case 'EMPLOYEE_REACTIVATED':
      return `${actor} reactivated employee ${targetEmail || 'record'}`;
    case 'PAYROLL_DRAFT_CREATED':
      return `${actor} prepared a new payroll draft`;
    case 'PAYROLL_SUBMITTED':
      return `${actor} submitted a payroll run for approval`;
    case 'PAYROLL_SCHEDULE_EXPORTED':
      return `${actor} downloaded a ${meta.kind === 'pension' ? 'pension' : 'PAYE'} schedule`;
    case 'PAYROLL_APPROVED':
      return `${actor} approved a payroll run`;
    case 'PAYROLL_CANCELLED':
      return `${actor} cancelled a payroll run`;
    case 'PAYROLL_RETRY_REQUESTED':
      return `${actor} retried failed transfers on a payroll run`;
    case 'LOGIN_SUCCESS':
      return `${actor} signed in`;
    case 'LOGIN_FAILURE':
      return `Failed sign-in attempt for ${actor}`;
    case 'PASSWORD_CHANGED':
      return `${actor} changed their password`;
    case 'LOGOUT_ALL':
      return `${actor} signed out of all devices`;
    default:
      return `${actor} ${auditActionLabel(entry.action).toLowerCase()}`;
  }
}

export function assignableRolesFor(role?: TeamRole): AssignableTeamRole[] {
  if (role === 'OWNER') return ['ADMIN', 'HR', 'VIEWER'];
  return [];
}

export function canManageTargetMember(
  actor: { id: string; role: TeamRole } | null | undefined,
  target: { id: string; role: TeamRole },
): boolean {
  if (!actor) return false;
  if (actor.id === target.id) return false;
  if (target.role === 'OWNER') return false;
  return actor.role === 'OWNER';
}

export function getApprovalBlocker(
  payroll: { createdById?: string | null; createdBy?: { id: string } | null },
  currentUser: { id: string; role: TeamRole } | null | undefined,
  teamMembers?: { id: string; firstName: string; lastName: string; role: TeamRole; isActive: boolean }[] | null,
): string | null {
  if (!currentUser) return null;
  if (currentUser.role !== 'OWNER' && currentUser.role !== 'ADMIN') return null;
  const creatorId = payroll.createdById || payroll.createdBy?.id;
  if (!creatorId || creatorId !== currentUser.id) return null;

  if (teamMembers) {
    const otherApprovers = teamMembers.filter(
      (member) =>
        member.isActive &&
        member.id !== currentUser.id &&
        (member.role === 'OWNER' || member.role === 'ADMIN'),
    );
    if (otherApprovers.length === 0) return null;
    const names = otherApprovers
      .slice(0, 2)
      .map((member) => `${member.firstName} ${member.lastName}`.trim() || labelFor(member.role));
    return otherApprovers.length > 2
      ? `Must be approved by ${names.join(', ')} or another approver`
      : `Must be approved by ${names.join(' or ')}`;
  }

  if (currentUser.role === 'ADMIN') {
    return 'Must be approved by the company owner or another admin';
  }

  return null;
}

export function deviceLabel(userAgent?: string | null, deviceName?: string | null) {
  if (deviceName && !/^Mozilla\//i.test(deviceName)) return deviceName;
  const ua = userAgent || '';
  const browser = /Edg\//.test(ua)
    ? 'Edge'
    : /Chrome\//.test(ua)
      ? 'Chrome'
      : /Firefox\//.test(ua)
        ? 'Firefox'
        : /Safari\//.test(ua)
          ? 'Safari'
          : 'Browser';
  const os = /Windows/.test(ua)
    ? 'Windows'
    : /Mac OS/.test(ua)
      ? 'Mac'
      : /Android/.test(ua)
        ? 'Android'
        : /iPhone|iPad/.test(ua)
          ? 'iPhone'
          : /Linux/.test(ua)
            ? 'Linux'
            : 'device';
  return `${browser} on ${os}`;
}
