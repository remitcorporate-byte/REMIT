import {
  Activity,
  BadgeCheck,
  Bell,
  CalendarClock,
  CheckCircle2,
  CreditCard,
  FileSpreadsheet,
  Home,
  LifeBuoy,
  Settings,
  Shield,
  Users,
  Wallet,
  type LucideIcon,
} from 'lucide-react'
import type { Permission, TeamRole } from '../types'

export type View =
  | 'dashboard'
  | 'approvals'
  | 'employees'
  | 'wallet'
  | 'payrolls'
  | 'transactions'
  | 'team'
  | 'activity'
  | 'notifications'
  | 'support'
  | 'plan'
  | 'settings'

export type NavigationItem = {
  id: View
  label: string
  headline: string
  icon: LucideIcon
  permission: Permission
}

export type NavigateOptions = {
  /** A page inside the section: "new", an id, or an id followed by "/edit". */
  page?: string | null
  /** Swap the current history entry, so Back skips it. */
  replace?: boolean
}

export type NavigateFn = (view: View, opts?: NavigateOptions) => void

const ROLE_NAVIGATION: Record<Exclude<TeamRole, 'EMPLOYEE'>, NavigationItem[]> = {
  OWNER: [
    { id: 'dashboard', label: 'Home', headline: 'Overview', icon: Home, permission: 'dashboard.read' },
    { id: 'wallet', label: 'Money', headline: 'Money and wallet', icon: Wallet, permission: 'wallet.read' },
    { id: 'employees', label: 'People', headline: 'Employee directory', icon: Users, permission: 'employee.read' },
    { id: 'payrolls', label: 'Payroll', headline: 'Payroll runs', icon: CalendarClock, permission: 'payroll.read' },
    { id: 'approvals', label: 'Approvals', headline: 'Payroll approvals', icon: CheckCircle2, permission: 'payroll.approve' },
    { id: 'team', label: 'Team', headline: 'Team and access', icon: Shield, permission: 'team.read' },
    { id: 'activity', label: 'Activity', headline: 'Workspace activity', icon: Activity, permission: 'audit.read' },
    { id: 'plan', label: 'Plan', headline: 'Your plan', icon: BadgeCheck, permission: 'company.manage' },
    { id: 'support', label: 'Support', headline: 'Support centre', icon: LifeBuoy, permission: 'support.read' },
    { id: 'settings', label: 'Settings', headline: 'Settings', icon: Settings, permission: 'company.read' },
  ],
  ADMIN: [
    { id: 'dashboard', label: 'Home', headline: 'Approvals', icon: Home, permission: 'dashboard.read' },
    { id: 'approvals', label: 'Approvals', headline: 'Payroll approvals', icon: CheckCircle2, permission: 'payroll.approve' },
    { id: 'payrolls', label: 'Payroll', headline: 'Payroll runs', icon: CalendarClock, permission: 'payroll.read' },
    { id: 'employees', label: 'People', headline: 'Employee directory', icon: Users, permission: 'employee.read' },
    { id: 'transactions', label: 'Transactions', headline: 'Transactions', icon: CreditCard, permission: 'transaction.read' },
    { id: 'activity', label: 'Activity', headline: 'Workspace activity', icon: Activity, permission: 'audit.read' },
    { id: 'support', label: 'Support', headline: 'Support centre', icon: LifeBuoy, permission: 'support.read' },
    { id: 'settings', label: 'Settings', headline: 'Settings', icon: Settings, permission: 'company.read' },
  ],
  HR: [
    { id: 'dashboard', label: 'Home', headline: 'People and pay', icon: Home, permission: 'dashboard.read' },
    { id: 'employees', label: 'Employees', headline: 'Employees', icon: Users, permission: 'employee.read' },
    { id: 'payrolls', label: 'Payroll', headline: 'Payroll runs', icon: CalendarClock, permission: 'payroll.read' },
    { id: 'wallet', label: 'Wallet', headline: 'Wallet and funding', icon: Wallet, permission: 'wallet.read' },
    { id: 'transactions', label: 'Transactions', headline: 'Transactions', icon: CreditCard, permission: 'transaction.read' },
    { id: 'support', label: 'Support', headline: 'Support centre', icon: LifeBuoy, permission: 'support.read' },
    { id: 'settings', label: 'Settings', headline: 'Settings', icon: Settings, permission: 'company.read' },
  ],
  VIEWER: [
    { id: 'dashboard', label: 'Home', headline: 'Reports', icon: Home, permission: 'dashboard.read' },
    { id: 'payrolls', label: 'Payroll history', headline: 'Payroll history', icon: FileSpreadsheet, permission: 'payroll.read' },
    { id: 'transactions', label: 'Transactions', headline: 'Transactions', icon: CreditCard, permission: 'transaction.read' },
    { id: 'support', label: 'Support', headline: 'Support tickets', icon: LifeBuoy, permission: 'support.read' },
    { id: 'settings', label: 'Settings', headline: 'Settings', icon: Settings, permission: 'company.read' },
  ],
}

export const notificationsNavItem: NavigationItem = {
  id: 'notifications',
  label: 'Alerts',
  headline: 'Notifications',
  icon: Bell,
  permission: 'notification.read',
}

export function getNavigationForRole(
  role: TeamRole | undefined,
  can: (permission: Permission) => boolean,
): NavigationItem[] {
  if (!role || role === 'EMPLOYEE') return []
  const items = ROLE_NAVIGATION[role] || ROLE_NAVIGATION.VIEWER
  return items.filter((item) => can(item.permission))
}

/** Heading for a page inside a section; null when the section itself is open. */
export function pageHeadline(view: View, page: string | null): string | null {
  if (!page) return null
  if (view === 'employees') return page === 'new' ? 'Add employee' : page.endsWith('/edit') ? 'Edit employee' : 'Employee'
  if (view === 'payrolls') return page === 'new' ? 'New payroll' : 'Payroll run'
  if (view === 'support') return page === 'new' ? 'New ticket' : 'Ticket'
  return null
}
