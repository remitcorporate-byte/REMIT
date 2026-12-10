import {
  AlertTriangle,
  ArrowRight,
  Banknote,
  CalendarClock,
  Check,
  Download,
  Eye,
  LifeBuoy,
  Lock,
  ShieldCheck,
  UserPlus,
  Users,
  Wallet,
} from 'lucide-react'
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { api, formatDate, formatNaira } from '../api'
import { useAuth } from '../auth/AuthContext'
import { MetricCard } from '../components/MetricCard'
import { PayrollRow } from '../components/PayrollRow'
import { TransactionsTable } from '../components/TransactionsTable'
import { Card } from '../components/ui/Card'
import { EmptyState } from '../components/ui/EmptyState'
import { PageState } from '../components/ui/PageState'
import { StatusPill } from '../components/ui/StatusPill'
import { useLoad } from '../hooks/useLoad'
import { labelFor } from '../labels'
import type { View } from '../navigation/appNavigation'
import { useTheme } from '../theme/ThemeContext'

const fallbackTrends = [
  { month: 'Jan', deposits: 780000000, payroll: 520000000 },
  { month: 'Feb', deposits: 640000000, payroll: 540000000 },
  { month: 'Mar', deposits: 890000000, payroll: 610000000 },
  { month: 'Apr', deposits: 760000000, payroll: 650000000 },
  { month: 'May', deposits: 930000000, payroll: 690000000 },
  { month: 'Jun', deposits: 1040000000, payroll: 720000000 },
]

const ROLE_META = {
  OWNER: {
    badge: 'Owner · Executive & Governance',
    title: 'Full company oversight',
    description: 'Monitor treasury liquidity, release payroll approvals, manage team permissions, and inspect audit logs.',
  },
  ADMIN: {
    badge: 'Admin · People & Operations',
    title: 'Workforce & run readiness',
    description: 'Keep employee payout records verified, track onboarding progress, and coordinate upcoming payroll runs.',
  },
  FINANCE: {
    badge: 'Finance · Treasury & Disbursement',
    title: 'Liquidity & payroll funding',
    description: 'Track available vs. reserved wallet funds, prepare runs, and prevent funding shortfalls before payday.',
  },
  VIEWER: {
    badge: 'Viewer · Read-Only Reporting',
    title: 'Reporting & audit view',
    description: 'Review payroll schedules, disbursement history, and exportable transaction records without write access.',
  },
} as const

export function DashboardPage({ onNavigate }: { onNavigate?: (view: View) => void }) {
  const { user, can } = useAuth()
  const { isDark } = useTheme()
  const role = (user?.role || 'VIEWER') as keyof typeof ROLE_META
  const meta = ROLE_META[role] || ROLE_META.VIEWER
  const isViewer = role === 'VIEWER'
  const isFinance = role === 'FINANCE'
  const isOwner = role === 'OWNER'
  const isAdmin = role === 'ADMIN'

  const gridStroke = isDark ? '#1d355e' : '#d5dfeb'
  const tickFill = isDark ? '#8ea5c7' : '#586a83'
  const depositStroke = isDark ? '#2be8a6' : '#0f2854'
  const payrollStroke = isDark ? '#388bff' : '#0461e5'

  const dashboard = useLoad(api.dashboard)
  const stats = useLoad(api.stats)
  const employees = useLoad(() => (can('employee.read') ? api.employees('') : Promise.resolve([])), [user?.role])
  const payrolls = useLoad(() => (can('payroll.read') ? api.payrolls('') : Promise.resolve([])), [user?.role])
  const team = useLoad(() => (isOwner && can('team.read') ? api.team() : Promise.resolve([])), [user?.role])
  const audit = useLoad(() => (isOwner && can('audit.read') ? api.auditLog() : Promise.resolve([])), [user?.role])
  const tickets = useLoad(() => (isAdmin && can('support.read') ? api.supportTickets() : Promise.resolve([])), [user?.role])

  const trends = stats.data?.trends.length ? stats.data.trends : fallbackTrends
  const paid = stats.data?.financials.totalPaidOut || 0
  const upcomingPayrolls = dashboard.data?.upcomingPayrolls || []
  const upcomingTotal = upcomingPayrolls.reduce((sum, p) => sum + (p.totalAmount || 0), 0)
  const availableBalance = dashboard.data?.availableBalance || 0
  const reservedBalance = dashboard.data?.reservedBalance || 0
  const fundingGap = Math.max(0, upcomingTotal - availableBalance)
  const openTickets = (tickets.data || []).filter((t) => t.status !== 'CLOSED' && t.status !== 'RESOLVED')
  const pendingApproval = dashboard.data?.pendingApprovalPayrolls?.[0]

  const onboarding = [
    { label: 'Company profile created', done: Boolean(dashboard.data) },
    { label: 'Wallet funded', done: (dashboard.data?.walletBalance || 0) > 0 },
    { label: 'Employee added', done: Boolean(employees.data?.length) },
    { label: 'Payroll draft created', done: Boolean(dashboard.data?.payrollCount) },
    { label: 'Payroll approved or processed', done: Boolean(payrolls.data?.some((payroll) => ['SCHEDULED', 'PROCESSING', 'COMPLETED'].includes(payroll.status))) },
  ]

  return (
    <PageState loading={dashboard.loading} error={dashboard.error} onRetry={dashboard.reload}>
      {/* Role-Specific Workspace Banner */}
      <div className={isViewer ? 'role-dashboard-banner is-readonly' : 'role-dashboard-banner'}>
        <div>
          <span className="role-banner-pill">
            {isViewer ? <Eye size={13} /> : <ShieldCheck size={13} />}
            {meta.badge}
          </span>
          <h2>{meta.title}</h2>
          <p>{meta.description}</p>
        </div>
        <div className="role-banner-actions">
          {isFinance && can('wallet.fund') && onNavigate ? (
            <button className="btn-primary" onClick={() => onNavigate('wallet')}>Fund wallet <ArrowRight size={16} /></button>
          ) : null}
          {isOwner && can('team.manage') && onNavigate ? (
            <button className="btn-secondary" onClick={() => onNavigate('settings')}>Manage team</button>
          ) : null}
          {isAdmin && can('employee.manage') && onNavigate ? (
            <button className="btn-primary" onClick={() => onNavigate('employees')}><UserPlus size={16} /> Add employee</button>
          ) : null}
          {(isOwner || isFinance) && can('payroll.create') && onNavigate ? (
            <button className={isFinance ? 'btn-secondary' : 'btn-primary'} onClick={() => onNavigate('payrolls')}>
              {pendingApproval ? 'Review approvals' : 'Open payroll'} <ArrowRight size={16} />
            </button>
          ) : null}
          {isViewer && can('transaction.read') ? (
            <button className="btn-secondary" onClick={() => void api.exportTransactions()}><Download size={16} /> Export CSV</button>
          ) : null}
        </div>
      </div>

      {/* Finance Funding Gap Warning */}
      {(isFinance || isOwner) && can('wallet.read') && fundingGap > 0 ? (
        <div className="funding-gap-alert" role="alert">
          <AlertTriangle size={20} />
          <div>
            <strong>Upcoming payroll shortfall: {formatNaira(fundingGap)}</strong>
            <p>
              Upcoming runs total {formatNaira(upcomingTotal)}, while available balance is {formatNaira(availableBalance)}.
              Fund your wallet before the scheduled payout date.
            </p>
          </div>
          {can('wallet.fund') && onNavigate ? (
            <button className="btn-primary" onClick={() => onNavigate('wallet')}>Fund now</button>
          ) : null}
        </div>
      ) : null}

      {/* Role-Specific Metric Row */}
      <div className="dashboard-metrics">
        {isViewer ? (
          <>
            <MetricCard title="Active employees" value={dashboard.data?.employeeCount || 0} icon={Users} />
            <MetricCard title="Total disbursed" value={formatNaira(paid)} icon={Banknote} />
            <MetricCard title="Upcoming runs" value={upcomingPayrolls.length} icon={CalendarClock} />
            <MetricCard title="Recent records" value={dashboard.data?.recentTransactions.length || 0} icon={Lock} />
          </>
        ) : isFinance ? (
          <>
            <MetricCard title="Available balance" value={formatNaira(availableBalance)} icon={Wallet} />
            <MetricCard title="Reserved for runs" value={formatNaira(reservedBalance)} icon={Lock} />
            <MetricCard title="Upcoming run total" value={formatNaira(upcomingTotal)} icon={CalendarClock} />
            <MetricCard title="Payroll paid" value={formatNaira(paid)} icon={Banknote} />
          </>
        ) : isAdmin ? (
          <>
            <MetricCard title="Active employees" value={dashboard.data?.employeeCount || 0} icon={Users} />
            <MetricCard title="Upcoming runs" value={upcomingPayrolls.length} icon={CalendarClock} />
            <MetricCard title="Open support tickets" value={openTickets.length} icon={LifeBuoy} />
            <MetricCard title="Available balance" value={formatNaira(availableBalance)} icon={Wallet} />
          </>
        ) : (
          <>
            <MetricCard title="Available balance" value={formatNaira(availableBalance)} icon={Wallet} />
            <MetricCard title="Payroll paid" value={formatNaira(paid)} icon={Banknote} />
            <MetricCard title="Active employees" value={dashboard.data?.employeeCount || 0} icon={Users} />
            <MetricCard title="Team members" value={team.data?.length || 1} icon={ShieldCheck} />
          </>
        )}
      </div>

      {/* Approval Action Card (Owner / Admin / Finance with payroll.approve) */}
      {can('payroll.approve') && pendingApproval ? (
        <Card title="Needs your approval" subtitle="Review and approve this payroll run">
          <PayrollRow payroll={pendingApproval} />
        </Card>
      ) : null}

      {/* Primary Grid: Cash Movement (only when wallet.read) + Upcoming Payrolls */}
      {can('wallet.read') ? (
        <div className="dashboard-primary-grid">
          <Card title="Cash movement" subtitle="Deposits versus payroll debit trends">
            <div className="dashboard-chart">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={trends} margin={{ top: 8, right: 4, bottom: 0, left: -12 }}>
                  <CartesianGrid stroke={gridStroke} strokeDasharray="3 4" vertical={false} />
                  <XAxis dataKey="month" interval="preserveStartEnd" minTickGap={16} tick={{ fill: tickFill, fontSize: 10 }} axisLine={{ stroke: gridStroke }} tickLine={false} />
                  <YAxis width={56} tickFormatter={(value) => `₦${(Number(value) / 100000000).toFixed(1).replace(/\.0$/, '')}m`} tick={{ fill: tickFill, fontSize: 10 }} axisLine={false} tickLine={false} />
                  <Tooltip
                    formatter={(value) => formatNaira(Number(value))}
                    contentStyle={isDark ? { backgroundColor: '#0d2042', borderColor: '#203a68', color: '#f1f6ff', borderRadius: 8 } : undefined}
                  />
                  <Area type="monotone" dataKey="deposits" stroke={depositStroke} fill={depositStroke} fillOpacity={isDark ? 0.14 : 0.04} strokeWidth={2.2} />
                  <Area type="monotone" dataKey="payroll" stroke={payrollStroke} fill={payrollStroke} fillOpacity={isDark ? 0.16 : 0.05} strokeWidth={2.2} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </Card>
          <Card title="Upcoming payrolls" subtitle="Scheduled and awaiting approval">
            {upcomingPayrolls.map((payroll) => <PayrollRow payroll={payroll} key={payroll.id} />)}
            <EmptyState show={!upcomingPayrolls.length} text="No scheduled payrolls yet." />
          </Card>
        </div>
      ) : (
        <Card title="Upcoming payrolls" subtitle="Read-only view of scheduled payroll runs">
          {upcomingPayrolls.map((payroll) => <PayrollRow payroll={payroll} key={payroll.id} />)}
          <EmptyState show={!upcomingPayrolls.length} text="No scheduled payrolls yet." />
        </Card>
      )}

      {/* Owner Governance Row: Team Breakdown + Recent Audit Activity */}
      {isOwner ? (
        <div className="role-governance-grid">
          <Card
            title="Team & access roles"
            subtitle="Active workspace operators"
            action={onNavigate ? <button className="btn-secondary" onClick={() => onNavigate('settings')}>Manage</button> : undefined}
          >
            {(team.data || []).slice(0, 5).map((member) => (
              <div key={member.id} className="role-list-row">
                <div>
                  <strong>{member.firstName} {member.lastName}</strong>
                  <small>{member.email}</small>
                </div>
                <StatusPill value={labelFor(member.role)} />
              </div>
            ))}
            <EmptyState show={!team.data?.length} text="Only your owner account is active." />
          </Card>

          <Card
            title="Recent audit trail"
            subtitle="Latest governance & payroll actions"
            action={onNavigate ? <button className="btn-secondary" onClick={() => onNavigate('settings')}>Full log</button> : undefined}
          >
            {(audit.data || []).slice(0, 5).map((entry) => (
              <div key={entry.id} className="role-list-row">
                <div>
                  <strong>{entry.action}</strong>
                  <small>{entry.entityType} · {formatDate(entry.createdAt)}</small>
                </div>
              </div>
            ))}
            <EmptyState show={!audit.data?.length} text="No audit events recorded yet." />
          </Card>
        </div>
      ) : null}

      {/* Admin Operations Row: Onboarding Checklist + Open Support Tickets */}
      {isAdmin ? (
        <>
          <Card title="Workspace onboarding checklist" subtitle="Operational steps to keep payroll runs ready">
            <div className="onboarding-rail">
              {onboarding.map((item) => (
                <div key={item.label} className={item.done ? 'is-done' : ''}>
                  <strong>{item.done ? <Check size={16} strokeWidth={2.5} /> : onboarding.indexOf(item) + 1}</strong>
                  <p>{item.label}<span>{item.done ? 'Completed' : 'Pending'}</span></p>
                </div>
              ))}
            </div>
          </Card>
          <Card
            title="Open support tickets"
            subtitle="Operational issues requiring follow-up"
            action={onNavigate ? <button className="btn-secondary" onClick={() => onNavigate('support')}>Open support</button> : undefined}
          >
            {openTickets.slice(0, 4).map((ticket) => (
              <div key={ticket.id} className="role-list-row">
                <div>
                  <strong>{ticket.subject}</strong>
                  <small>{ticket.reference} · {formatDate(ticket.lastMessageAt)}</small>
                </div>
                <StatusPill value={ticket.status} />
              </div>
            ))}
            <EmptyState show={!openTickets.length} text="No open support tickets." />
          </Card>
        </>
      ) : null}

      {/* Onboarding Checklist for Owner only if not yet 100% complete */}
      {isOwner && onboarding.some((item) => !item.done) ? (
        <Card title="Onboarding checklist" subtitle="Complete these steps to launch your first payroll">
          <div className="onboarding-rail">
            {onboarding.map((item) => (
              <div key={item.label} className={item.done ? 'is-done' : ''}>
                <strong>{item.done ? <Check size={16} strokeWidth={2.5} /> : onboarding.indexOf(item) + 1}</strong>
                <p>{item.label}<span>{item.done ? 'Completed' : 'Pending'}</span></p>
              </div>
            ))}
          </div>
        </Card>
      ) : null}

      {/* Recent Transactions */}
      <Card
        title="Recent transactions"
        subtitle={isViewer ? 'Read-only ledger of recent payroll activity' : 'Latest wallet and payroll activity'}
        action={can('transaction.read') ? <button className="btn-secondary" onClick={() => void api.exportTransactions()}><Download size={15} /> Export CSV</button> : undefined}
      >
        <TransactionsTable rows={dashboard.data?.recentTransactions || []} compact />
      </Card>
    </PageState>
  )
}
