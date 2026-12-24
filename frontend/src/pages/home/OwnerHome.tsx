import { useMemo, useState } from 'react'
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  Info,
  ShieldAlert,
  UserPlus,
  Users,
  Wallet,
} from 'lucide-react'
import {
  Area,
  AreaChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { api, formatDate, formatNaira, formatShortDate } from '@/api'
import { useAuth } from '@/auth/AuthContext'
import { Badge } from '@/components/shadcn/badge'
import { Button } from '@/components/shadcn/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/shadcn/card'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/shadcn/dialog'
import { Input } from '@/components/shadcn/input'
import { Label } from '@/components/shadcn/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/shadcn/select'
import { Skeleton } from '@/components/shadcn/skeleton'
import { toast } from '@/components/shadcn/sonner'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/shadcn/table'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/shadcn/tooltip'
import { useLoad } from '@/hooks/useLoad'
import { assignableRolesFor, auditSentence, labelFor } from '@/labels'
import type { NavigateFn } from '@/navigation/appNavigation'
import { useTheme } from '@/theme/ThemeContext'
import type { AssignableTeamRole } from '@/types'

const SENSITIVE_ACTIONS = new Set([
  'PAYROLL_APPROVED',
  'PAYROLL_CANCELLED',
  'PAYROLL_RETRY_REQUESTED',
  'TEAM_MEMBER_INVITED',
  'TEAM_MEMBER_ROLE_UPDATED',
  'TEAM_MEMBER_DEACTIVATED',
  'EMPLOYEE_DEACTIVATED',
  'PASSWORD_CHANGED',
  'LOGOUT_ALL',
  'REFRESH_REUSE_DETECTED',
  'LOGIN_FAILURE',
])

export function OwnerHome({ onNavigate }: { onNavigate: NavigateFn }) {
  const { user, can } = useAuth()
  const { isDark } = useTheme()
  const assignable = useMemo(() => assignableRolesFor(user?.role), [user?.role])

  const dashboard = useLoad(api.dashboard)
  const stats = useLoad(api.stats)
  const team = useLoad(() => (can('team.read') ? api.team() : Promise.resolve([])), [user?.role])
  const audit = useLoad(api.auditLog)

  const [inviteOpen, setInviteOpen] = useState(false)
  const [inviting, setInviting] = useState(false)
  const [tempPassword, setTempPassword] = useState<string | null>(null)
  const [form, setForm] = useState({
    firstName: '',
    lastName: '',
    email: '',
    role: (assignable[0] || 'ADMIN') as AssignableTeamRole,
  })

  const pendingRuns = dashboard.data?.pendingApprovalPayrolls || []
  const pendingTotal = pendingRuns.reduce((sum, run) => sum + run.totalDebit, 0)
  const available = dashboard.data?.availableBalance ?? 0
  const reserved = dashboard.data?.reservedBalance ?? 0

  const nextScheduled = useMemo(
    () =>
      (dashboard.data?.upcomingPayrolls || [])
        .slice()
        .sort((a, b) => new Date(a.scheduledDate).getTime() - new Date(b.scheduledDate).getTime())[0] || null,
    [dashboard.data?.upcomingPayrolls],
  )

  const members = team.data || []
  const activeMembers = members.filter((member) => member.isActive)
  const hasActiveAdmin = activeMembers.some((member) => member.role === 'ADMIN')

  const trends = stats.data?.trends || []
  const hasTrendData = trends.some((point) => point.deposits > 0 || point.payroll > 0)

  const departments = useMemo(() => {
    const dist = stats.data?.employees.departmentDistribution
    if (!dist) return []
    return Object.entries(dist)
      .map(([name, info]) => ({ name, count: info.count, payroll: info.payroll }))
      .sort((a, b) => b.payroll - a.payroll)
  }, [stats.data?.employees.departmentDistribution])

  const maxDeptPayroll = departments[0]?.payroll || 1
  const totalPeople = stats.data?.employees.total ?? dashboard.data?.employeeCount ?? 0

  const sensitiveActivity = useMemo(() => {
    const all = audit.data || []
    const prioritized = all.filter((item) => SENSITIVE_ACTIONS.has(item.action))
    return (prioritized.length ? prioritized : all).slice(0, 6)
  }, [audit.data])

  const gridStroke = isDark ? '#1d355e' : '#d5dfeb'
  const tickFill = isDark ? '#8ea5c7' : '#586a83'
  const depositStroke = isDark ? '#2be8a6' : '#0f2854'
  const payrollStroke = isDark ? '#388bff' : '#0461e5'

  const reloadAll = () => {
    dashboard.reload()
    stats.reload()
    team.reload()
    audit.reload()
  }

  const submitInvite = async () => {
    if (!form.firstName.trim() || !form.lastName.trim() || !form.email.trim()) {
      toast.error('Enter first name, last name, and work email.')
      return
    }
    setInviting(true)
    try {
      const created = await api.inviteTeamMember({
        firstName: form.firstName.trim(),
        lastName: form.lastName.trim(),
        email: form.email.trim(),
        role: form.role,
      })
      toast.success(`${created.firstName} ${created.lastName} invited as ${labelFor(created.role)}.`)
      setForm({ firstName: '', lastName: '', email: '', role: assignable[0] || 'ADMIN' })
      if (created.temporaryPassword) {
        setTempPassword(created.temporaryPassword)
      } else {
        setInviteOpen(false)
      }
      team.reload()
      audit.reload()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not invite teammate')
    } finally {
      setInviting(false)
    }
  }

  if (dashboard.loading) {
    return (
      <div className="grid grid-cols-1 gap-5">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <Skeleton className="h-32 rounded-xl" />
          <Skeleton className="h-32 rounded-xl" />
          <Skeleton className="h-32 rounded-xl" />
        </div>
        <Skeleton className="h-16 w-full rounded-xl" />
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <Skeleton className="h-80 rounded-xl lg:col-span-7" />
          <Skeleton className="h-80 rounded-xl lg:col-span-5" />
        </div>
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <Skeleton className="h-72 rounded-xl lg:col-span-7" />
          <Skeleton className="h-72 rounded-xl lg:col-span-5" />
        </div>
      </div>
    )
  }

  if (dashboard.error) {
    return (
      <Card>
        <CardContent className="flex items-center justify-between gap-4 p-6">
          <p className="text-sm text-destructive">{dashboard.error}</p>
          <Button variant="outline" onClick={reloadAll}>
            Try again
          </Button>
        </CardContent>
      </Card>
    )
  }

  return (
    <TooltipProvider>
      <div className="grid grid-cols-1 gap-6">
        {/* 1. Money position (available, reserved, next payday) */}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <Card>
            <CardHeader className="pb-2">
              <div className="flex items-center justify-between">
                <CardDescription className="text-xs font-bold uppercase tracking-wide">
                  Available balance
                </CardDescription>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      className="text-muted-foreground hover:text-foreground"
                      aria-label="Available balance info"
                    >
                      <Info className="h-3.5 w-3.5" />
                    </button>
                  </TooltipTrigger>
                  <TooltipContent>Spendable wallet balance after funds reserved for approved runs.</TooltipContent>
                </Tooltip>
              </div>
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-extrabold tracking-tight tabular-nums text-foreground">
                {formatNaira(available)}
              </div>
              <button
                type="button"
                onClick={() => onNavigate('wallet')}
                className="mt-2.5 inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
              >
                <Wallet className="h-3.5 w-3.5" />
                Open money
              </button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <div className="flex items-center justify-between">
                <CardDescription className="text-xs font-bold uppercase tracking-wide">Reserved</CardDescription>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      className="text-muted-foreground hover:text-foreground"
                      aria-label="Reserved balance info"
                    >
                      <Info className="h-3.5 w-3.5" />
                    </button>
                  </TooltipTrigger>
                  <TooltipContent>Funds locked for approved payroll runs awaiting payday.</TooltipContent>
                </Tooltip>
              </div>
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-extrabold tracking-tight tabular-nums text-foreground">
                {formatNaira(reserved)}
              </div>
              <p className="mt-2.5 text-xs text-muted-foreground">
                Total ledger: {formatNaira(dashboard.data?.walletBalance ?? 0)}
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardDescription className="text-xs font-bold uppercase tracking-wide">Next payday</CardDescription>
            </CardHeader>
            <CardContent>
              {nextScheduled ? (
                <>
                  <div className="text-3xl font-extrabold tracking-tight text-foreground">
                    {formatShortDate(nextScheduled.scheduledDate)}
                  </div>
                  <p className="mt-2.5 text-xs text-muted-foreground">
                    {formatNaira(nextScheduled.totalDebit)} for {nextScheduled.employeeCount}{' '}
                    {nextScheduled.employeeCount === 1 ? 'person' : 'people'}
                  </p>
                </>
              ) : (
                <>
                  <div className="text-3xl font-extrabold tracking-tight text-muted-foreground">None scheduled</div>
                  <p className="mt-2.5 text-xs text-muted-foreground">No upcoming payday on calendar</p>
                </>
              )}
            </CardContent>
          </Card>
        </div>

        {/* 2. Compact approvals row */}
        <div className="flex flex-col gap-3 rounded-xl border border-border bg-card px-5 py-3.5 shadow-soft sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-3 text-sm">
            {pendingRuns.length > 0 ? (
              <>
                <Clock className="h-4 w-4 shrink-0 text-[#9a5b08] dark:text-[#f6c163]" />
                <span className="font-semibold text-foreground">
                  {pendingRuns.length} payroll {pendingRuns.length === 1 ? 'run' : 'runs'} waiting for approval (
                  {formatNaira(pendingTotal)})
                </span>
                {!team.loading && !hasActiveAdmin ? (
                  <Badge variant="warning">No active Admin, so the owner approves</Badge>
                ) : (
                  <Badge variant="warning">Pending review</Badge>
                )}
              </>
            ) : (
              <>
                <CheckCircle2 className="h-4 w-4 shrink-0 text-[#087454] dark:text-[#2be8a6]" />
                <span className="font-medium text-foreground">No payroll runs waiting for approval</span>
                {!team.loading && !hasActiveAdmin ? (
                  <Badge variant="secondary">No active Admin, so the owner approves</Badge>
                ) : null}
              </>
            )}
          </div>
          <Button variant="outline" size="sm" onClick={() => onNavigate('approvals')}>
            Approvals
            <ArrowRight className="h-3.5 w-3.5" />
          </Button>
        </div>

        {/* 3. Six-month cash movement + Payroll cost by department and people count */}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <Card className="lg:col-span-7">
            <CardHeader>
              <CardTitle>Six-month cash movement</CardTitle>
              <CardDescription>Confirmed wallet deposits compared with salary payouts each month</CardDescription>
            </CardHeader>
            <CardContent>
              {stats.loading ? (
                <Skeleton className="h-72 w-full" />
              ) : hasTrendData ? (
                <div className="h-72 min-w-0">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={trends} margin={{ top: 8, right: 8, bottom: 0, left: -8 }}>
                      <CartesianGrid stroke={gridStroke} strokeDasharray="3 4" vertical={false} />
                      <XAxis
                        dataKey="month"
                        tick={{ fill: tickFill, fontSize: 11 }}
                        axisLine={{ stroke: gridStroke }}
                        tickLine={false}
                      />
                      <YAxis
                        width={60}
                        tickFormatter={(value) => {
                          const naira = Number(value) / 100
                          if (naira >= 1_000_000) return `₦${(naira / 1_000_000).toFixed(1).replace(/\.0$/, '')}m`
                          if (naira >= 1_000) return `₦${Math.round(naira / 1_000)}k`
                          return `₦${naira}`
                        }}
                        tick={{ fill: tickFill, fontSize: 11 }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <RechartsTooltip
                        formatter={(value, name) => [
                          formatNaira(Number(value)),
                          name === 'deposits' ? 'Deposits' : 'Payroll payouts',
                        ]}
                        contentStyle={
                          isDark
                            ? { backgroundColor: '#0d2042', borderColor: '#203a68', color: '#f1f6ff', borderRadius: 8 }
                            : { borderRadius: 8 }
                        }
                      />
                      <Legend
                        verticalAlign="top"
                        align="right"
                        iconType="circle"
                        formatter={(value) => (value === 'deposits' ? 'Deposits' : 'Payroll payouts')}
                        wrapperStyle={{ fontSize: 12, paddingBottom: 12 }}
                      />
                      <Area
                        type="monotone"
                        dataKey="deposits"
                        name="deposits"
                        stroke={depositStroke}
                        fill={depositStroke}
                        fillOpacity={isDark ? 0.14 : 0.06}
                        strokeWidth={2.2}
                      />
                      <Area
                        type="monotone"
                        dataKey="payroll"
                        name="payroll"
                        stroke={payrollStroke}
                        fill={payrollStroke}
                        fillOpacity={isDark ? 0.16 : 0.08}
                        strokeWidth={2.2}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <div className="flex h-64 flex-col items-center justify-center rounded-lg border border-dashed border-border text-center">
                  <p className="text-sm font-semibold text-foreground">No cash movement recorded yet</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Deposits and completed payroll payouts from the last six months will appear here.
                  </p>
                </div>
              )}
            </CardContent>
          </Card>

          <Card className="lg:col-span-5">
            <CardHeader className="flex flex-row items-start justify-between gap-2 space-y-0">
              <div>
                <CardTitle>Payroll cost by department</CardTitle>
                <CardDescription>
                  {totalPeople} active {totalPeople === 1 ? 'person' : 'people'} across {departments.length}{' '}
                  {departments.length === 1 ? 'department' : 'departments'}
                </CardDescription>
              </div>
              <Button variant="ghost" size="sm" onClick={() => onNavigate('employees')}>
                People
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </CardHeader>
            <CardContent className="grid grid-cols-1 gap-4">
              <div className="flex items-center justify-between rounded-lg border border-border bg-secondary/40 px-4 py-3">
                <div className="flex items-center gap-2.5">
                  <Users className="h-4 w-4 text-primary" />
                  <span className="text-xs font-bold uppercase tracking-wide text-muted-foreground">
                    Active people
                  </span>
                </div>
                <strong className="text-xl font-extrabold tabular-nums text-foreground">{totalPeople}</strong>
              </div>

              {stats.loading ? (
                <div className="grid gap-3">
                  <Skeleton className="h-10 w-full" />
                  <Skeleton className="h-10 w-full" />
                  <Skeleton className="h-10 w-full" />
                </div>
              ) : departments.length ? (
                <div className="grid gap-3">
                  {departments.slice(0, 6).map((dept) => (
                    <div key={dept.name} className="grid gap-1.5">
                      <div className="flex items-baseline justify-between gap-2 text-xs">
                        <span className="truncate font-semibold text-foreground">
                          {dept.name}{' '}
                          <span className="font-normal text-muted-foreground">
                            ({dept.count} {dept.count === 1 ? 'person' : 'people'})
                          </span>
                        </span>
                        <strong className="shrink-0 tabular-nums text-foreground">{formatNaira(dept.payroll)}</strong>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-muted">
                        <div
                          className="h-full rounded-full bg-primary"
                          style={{ width: `${Math.max(8, Math.round((dept.payroll / maxDeptPayroll) * 100))}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="py-6 text-center text-sm text-muted-foreground">
                  Add active employees to see department payroll cost.
                </p>
              )}
            </CardContent>
          </Card>
        </div>

        {/* 4. Who has access + Recent sensitive actions */}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <Card className="lg:col-span-7">
            <CardHeader className="flex flex-col gap-3 space-y-0 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <CardTitle>Who has access</CardTitle>
                <CardDescription>
                  {activeMembers.length} active {activeMembers.length === 1 ? 'teammate' : 'teammates'} in this workspace
                </CardDescription>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {can('team.manage') && assignable.length > 0 ? (
                  <Button
                    size="sm"
                    onClick={() => {
                      setTempPassword(null)
                      setInviteOpen(true)
                    }}
                  >
                    <UserPlus className="h-4 w-4" />
                    Invite teammate
                  </Button>
                ) : null}
                <Button variant="outline" size="sm" onClick={() => onNavigate('team')}>
                  Manage team
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              {team.loading ? (
                <div className="grid gap-2">
                  <Skeleton className="h-10 w-full" />
                  <Skeleton className="h-10 w-full" />
                  <Skeleton className="h-10 w-full" />
                </div>
              ) : members.length ? (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Person</TableHead>
                      <TableHead>Role</TableHead>
                      <TableHead className="hidden md:table-cell">Last active</TableHead>
                      <TableHead className="hidden md:table-cell">Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {members.slice(0, 6).map((member) => (
                      <TableRow key={member.id}>
                        <TableCell>
                          <div className="font-semibold text-foreground">
                            {member.firstName} {member.lastName}
                          </div>
                          <div className="text-xs text-muted-foreground">{member.email}</div>
                        </TableCell>
                        <TableCell>
                          <Badge variant={member.role === 'OWNER' ? 'default' : 'secondary'}>
                            {labelFor(member.role)}
                          </Badge>
                        </TableCell>
                        <TableCell className="hidden text-xs text-muted-foreground md:table-cell">
                          {member.lastActiveAt ? formatDate(member.lastActiveAt) : 'Not signed in yet'}
                        </TableCell>
                        <TableCell className="hidden md:table-cell">
                          <Badge variant={member.isActive ? 'success' : 'destructive'}>
                            {member.isActive ? 'Active' : 'Deactivated'}
                          </Badge>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              ) : (
                <p className="py-6 text-center text-sm text-muted-foreground">No teammates invited yet.</p>
              )}
            </CardContent>
          </Card>

          <Card className="lg:col-span-5">
            <CardHeader className="flex flex-row items-start justify-between gap-2 space-y-0">
              <div>
                <CardTitle>Recent sensitive actions</CardTitle>
                <CardDescription>Approvals, access changes, and security events</CardDescription>
              </div>
              <Button variant="ghost" size="sm" onClick={() => onNavigate('activity')}>
                Full log
              </Button>
            </CardHeader>
            <CardContent>
              {audit.loading ? (
                <div className="grid gap-3">
                  <Skeleton className="h-12 w-full" />
                  <Skeleton className="h-12 w-full" />
                  <Skeleton className="h-12 w-full" />
                </div>
              ) : sensitiveActivity.length ? (
                <ul className="divide-y divide-border">
                  {sensitiveActivity.map((entry) => (
                    <li key={entry.id} className="flex items-start gap-3 py-3 first:pt-0 last:pb-0">
                      <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium text-foreground">{auditSentence(entry)}</p>
                        <span className="text-xs text-muted-foreground">{formatDate(entry.createdAt)}</span>
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="py-8 text-center text-sm text-muted-foreground">No sensitive actions recorded yet.</p>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Invite teammate dialog */}
      <Dialog open={inviteOpen} onOpenChange={setInviteOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Invite teammate</DialogTitle>
            <DialogDescription>
              Choose the role that fits their job. You can assign {assignable.map(labelFor).join(', ')}.
            </DialogDescription>
          </DialogHeader>
          {tempPassword ? (
            <div className="grid gap-3 rounded-lg border border-border bg-secondary/40 p-4 text-sm">
              <p className="font-semibold text-foreground">Teammate added successfully.</p>
              <p className="text-muted-foreground">
                Share this temporary password so they can sign in and change it:
              </p>
              <code className="rounded-md border border-border bg-card px-3 py-2 font-mono text-sm font-bold text-foreground">
                {tempPassword}
              </code>
              <DialogFooter>
                <Button
                  onClick={() => {
                    setTempPassword(null)
                    setInviteOpen(false)
                  }}
                >
                  Done
                </Button>
              </DialogFooter>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 gap-4">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="grid gap-1.5">
                    <Label htmlFor="owner-invite-first">First name</Label>
                    <Input
                      id="owner-invite-first"
                      value={form.firstName}
                      onChange={(e) => setForm({ ...form, firstName: e.target.value })}
                      placeholder="Amaka"
                    />
                  </div>
                  <div className="grid gap-1.5">
                    <Label htmlFor="owner-invite-last">Last name</Label>
                    <Input
                      id="owner-invite-last"
                      value={form.lastName}
                      onChange={(e) => setForm({ ...form, lastName: e.target.value })}
                      placeholder="Nnadi"
                    />
                  </div>
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor="owner-invite-email">Work email</Label>
                  <Input
                    id="owner-invite-email"
                    type="email"
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    placeholder="amaka@company.com"
                  />
                </div>
                <div className="grid gap-1.5">
                  <Label>Role</Label>
                  <Select
                    value={form.role}
                    onValueChange={(value) => setForm({ ...form, role: value as AssignableTeamRole })}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Select a role" />
                    </SelectTrigger>
                    <SelectContent>
                      {assignable.map((role) => (
                        <SelectItem key={role} value={role}>
                          {labelFor(role)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setInviteOpen(false)} disabled={inviting}>
                  Cancel
                </Button>
                <Button onClick={() => void submitInvite()} disabled={inviting}>
                  {inviting ? 'Sending invite...' : 'Send invite'}
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </TooltipProvider>
  )
}
