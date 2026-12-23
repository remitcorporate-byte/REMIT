import { useEffect, useMemo, useState } from 'react'
import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  Plus,
  RefreshCw,
  Send,
  UserPlus,
  Users,
  Wallet,
} from 'lucide-react'
import { api, formatNaira, formatShortDate } from '@/api'
import { useAuth } from '@/auth/AuthContext'
import { PayrollDetailSheet } from '@/components/PayrollDetailSheet'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/shadcn/alert-dialog'
import { Badge } from '@/components/shadcn/badge'
import { Button } from '@/components/shadcn/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/shadcn/card'
import { Skeleton } from '@/components/shadcn/skeleton'
import { toast } from '@/components/shadcn/sonner'
import { useLoad } from '@/hooks/useLoad'
import { labelFor, statusBadgeVariant } from '@/labels'
import type { NavigateFn } from '@/navigation/appNavigation'
import type { Employee, Payroll, PayrollStatus } from '@/types'

const PIPELINE_STAGES: Array<{ status: PayrollStatus; title: string }> = [
  { status: 'DRAFT', title: 'Draft' },
  { status: 'PENDING_APPROVAL', title: 'Awaiting approval' },
  { status: 'SCHEDULED', title: 'Scheduled' },
  { status: 'PROCESSING', title: 'Processing' },
  { status: 'FAILED', title: 'Failed' },
]

type FailedTransferIssue = {
  payrollId: string
  employeeName: string
  amount: number
  scheduledDate: string
  reason?: string | null
}

type EmployeeIssue = {
  employee: Employee
  issues: string[]
}

export function HrHome({ onNavigate }: { onNavigate: NavigateFn }) {
  const { can } = useAuth()
  const dashboard = useLoad(api.dashboard)
  const payrolls = useLoad(() => api.payrolls(''))
  const employees = useLoad(() => api.employees(''))

  const [selectedPayrollId, setSelectedPayrollId] = useState<string | null>(null)
  const [retryTarget, setRetryTarget] = useState<Payroll | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [failedDetails, setFailedDetails] = useState<Payroll[]>([])

  const allPayrolls = payrolls.data || []
  const allEmployees = employees.data || []
  const available = dashboard.data?.availableBalance ?? 0

  const failedRunIds = useMemo(
    () => allPayrolls.filter((run) => run.status === 'FAILED').slice(0, 3).map((run) => run.id),
    [allPayrolls],
  )

  useEffect(() => {
    if (!failedRunIds.length) {
      setFailedDetails([])
      return
    }
    let active = true
    Promise.all(failedRunIds.map((id) => api.payroll(id).catch(() => null))).then((details) => {
      if (!active) return
      setFailedDetails(details.filter((item): item is Payroll => Boolean(item)))
    })
    return () => {
      active = false
    }
  }, [failedRunIds])

  const nextPaydayRun = useMemo(() => {
    const upcoming = (dashboard.data?.upcomingPayrolls || [])
      .slice()
      .sort((a, b) => new Date(a.scheduledDate).getTime() - new Date(b.scheduledDate).getTime())
    if (upcoming[0]) return upcoming[0]
    const activeRuns = allPayrolls
      .filter((run) => ['DRAFT', 'PENDING_APPROVAL', 'SCHEDULED', 'PROCESSING'].includes(run.status))
      .sort((a, b) => new Date(a.scheduledDate).getTime() - new Date(b.scheduledDate).getTime())
    return activeRuns[0] || null
  }, [dashboard.data?.upcomingPayrolls, allPayrolls])

  const nextPaydayShortfall = nextPaydayRun ? Math.max(0, nextPaydayRun.totalAmount - available) : 0

  const pipelineByStage = useMemo(() => {
    return PIPELINE_STAGES.map((stage) => ({
      ...stage,
      runs: allPayrolls
        .filter((run) => run.status === stage.status)
        .sort((a, b) => new Date(a.scheduledDate).getTime() - new Date(b.scheduledDate).getTime()),
    }))
  }, [allPayrolls])

  const failedTransferIssues = useMemo<FailedTransferIssue[]>(() => {
    const issues: FailedTransferIssue[] = []
    for (const run of failedDetails) {
      const failedRows = (run.payrollEmployees || []).filter(
        (row) => row.status === 'FAILED' || row.status === 'REVERSED',
      )
      if (failedRows.length) {
        for (const row of failedRows) {
          issues.push({
            payrollId: run.id,
            employeeName: `${row.employee.firstName} ${row.employee.lastName}`,
            amount: row.amount,
            scheduledDate: run.scheduledDate,
            reason: run.failureReason,
          })
        }
      } else {
        issues.push({
          payrollId: run.id,
          employeeName: run.note || `Payroll (${formatShortDate(run.scheduledDate)})`,
          amount: run.totalAmount,
          scheduledDate: run.scheduledDate,
          reason: run.failureReason,
        })
      }
    }
    return issues
  }, [failedDetails])

  const employeeIssues = useMemo<EmployeeIssue[]>(() => {
    const list: EmployeeIssue[] = []
    for (const emp of allEmployees) {
      const issues: string[] = []
      if (!emp.department?.trim()) issues.push('Missing department')
      if (!emp.position?.trim()) issues.push('Missing position')
      if (!emp.bankCode?.trim() || !emp.accountNumber?.trim() || !emp.accountName?.trim() || !emp.paystackRecipientCode) {
        issues.push('Missing bank details')
      }
      if (issues.length) list.push({ employee: emp, issues })
    }
    return list
  }, [allEmployees])

  const joinersThisMonth = useMemo(() => {
    const now = new Date()
    const year = now.getFullYear()
    const month = now.getMonth()
    return allEmployees.filter((emp) => {
      if (!emp.createdAt) return false
      const created = new Date(emp.createdAt)
      return created.getFullYear() === year && created.getMonth() === month
    })
  }, [allEmployees])

  const byDepartment = useMemo(() => {
    const map = new Map<string, number>()
    for (const emp of allEmployees) {
      const dept = emp.department?.trim() || 'Unassigned'
      map.set(dept, (map.get(dept) || 0) + 1)
    }
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1])
  }, [allEmployees])

  const maxDeptCount = byDepartment[0]?.[1] || 1
  const totalNeedsFixing = failedTransferIssues.length + employeeIssues.length

  const reloadAll = () => {
    dashboard.reload()
    payrolls.reload()
    employees.reload()
  }

  const handleSubmitDraft = async (run: Payroll) => {
    setBusyId(run.id)
    try {
      await api.submitPayroll(run.id)
      toast.success('Payroll submitted for approval.')
      reloadAll()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not submit payroll')
    } finally {
      setBusyId(null)
    }
  }

  const handleConfirmRetry = async () => {
    if (!retryTarget) return
    setBusyId(retryTarget.id)
    try {
      await api.retryPayroll(retryTarget.id)
      toast.success('Failed transfers queued for retry.')
      setRetryTarget(null)
      reloadAll()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not retry payroll')
    } finally {
      setBusyId(null)
    }
  }

  if (dashboard.loading && payrolls.loading && employees.loading) {
    return (
      <div className="grid grid-cols-1 gap-4">
        <Skeleton className="h-24 w-full rounded-xl" />
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <Skeleton className="h-96 rounded-xl lg:col-span-7" />
          <Skeleton className="h-96 rounded-xl lg:col-span-5" />
        </div>
        <Skeleton className="h-44 w-full rounded-xl" />
      </div>
    )
  }

  if (dashboard.error) {
    return (
      <Card>
        <CardContent className="flex items-center justify-between gap-4 p-5">
          <p className="text-sm text-destructive">{dashboard.error}</p>
          <Button variant="outline" size="sm" onClick={reloadAll}>
            Try again
          </Button>
        </CardContent>
      </Card>
    )
  }

  return (
    <div className="grid grid-cols-1 gap-4">
      {/* 1. Dense "Next payday" strip */}
      <Card className="border-primary/20">
        <CardContent className="flex flex-col gap-4 p-4 xl:flex-row xl:items-center xl:justify-between">
          <div className="grid flex-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <div className="min-w-0">
              <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Next payday</span>
              <p className="mt-0.5 truncate text-base font-extrabold text-foreground">
                {nextPaydayRun ? formatShortDate(nextPaydayRun.scheduledDate) : 'Not scheduled'}
              </p>
              {nextPaydayRun ? (
                <span className="text-xs text-muted-foreground">{labelFor(nextPaydayRun.status)}</span>
              ) : null}
            </div>

            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">People</span>
              <p className="mt-0.5 text-base font-extrabold tabular-nums text-foreground">
                {nextPaydayRun ? nextPaydayRun.employeeCount : allEmployees.length}
              </p>
              <span className="text-xs text-muted-foreground">
                {nextPaydayRun ? 'in next run' : 'active staff'}
              </span>
            </div>

            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Run total</span>
              <p className="mt-0.5 text-base font-extrabold tabular-nums text-foreground">
                {nextPaydayRun ? formatNaira(nextPaydayRun.totalAmount) : formatNaira(0)}
              </p>
              <span className="text-xs text-muted-foreground">{nextPaydayRun?.note || 'Estimated payout'}</span>
            </div>

            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                Wallet available
              </span>
              <p className="mt-0.5 text-base font-extrabold tabular-nums text-foreground">{formatNaira(available)}</p>
              <span className="text-xs text-muted-foreground">
                {formatNaira(dashboard.data?.reservedBalance ?? 0)} reserved
              </span>
            </div>

            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Coverage</span>
              <div className="mt-1">
                {!nextPaydayRun ? (
                  <Badge variant="secondary">No active run</Badge>
                ) : nextPaydayShortfall > 0 ? (
                  <Badge variant="destructive">Shortfall {formatNaira(nextPaydayShortfall)}</Badge>
                ) : (
                  <Badge variant="success">Wallet covers run</Badge>
                )}
              </div>
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {can('payroll.create') ? (
              <Button onClick={() => onNavigate('payrolls', { preparePayroll: true })}>
                <Plus className="h-4 w-4" />
                Prepare payroll
              </Button>
            ) : null}
            {can('wallet.fund') ? (
              <Button variant="outline" onClick={() => onNavigate('wallet')}>
                <Wallet className="h-4 w-4" />
                Fund wallet
              </Button>
            ) : null}
          </div>
        </CardContent>
      </Card>

      {/* 2. Two columns: Pipeline of runs by stage + Needs fixing list */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <Card className="lg:col-span-7">
          <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0 pb-3">
            <div>
              <CardTitle className="text-base">Payroll pipeline</CardTitle>
              <CardDescription>Runs grouped by stage with the next action on each</CardDescription>
            </div>
            <Button variant="ghost" size="sm" onClick={() => onNavigate('payrolls')}>
              All runs
              <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          </CardHeader>
          <CardContent className="grid gap-3">
            {pipelineByStage.map((stage) => (
              <div key={stage.status} className="rounded-lg border border-border bg-secondary/25 p-3">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-extrabold uppercase tracking-wider text-foreground">
                      {stage.title}
                    </span>
                    <Badge variant={stage.runs.length ? statusBadgeVariant(stage.status) : 'secondary'}>
                      {stage.runs.length}
                    </Badge>
                  </div>
                </div>

                {stage.runs.length ? (
                  <div className="divide-y divide-border/80">
                    {stage.runs.slice(0, 3).map((run) => {
                      const count = run.employeeCount || run._count?.payrollEmployees || 0
                      return (
                        <div
                          key={run.id}
                          className="flex flex-col gap-2 py-2.5 first:pt-1 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                        >
                          <button
                            type="button"
                            onClick={() => setSelectedPayrollId(run.id)}
                            className="min-w-0 flex-1 text-left hover:opacity-85"
                          >
                            <div className="flex flex-wrap items-baseline gap-2">
                              <strong className="text-sm font-extrabold tabular-nums text-foreground">
                                {formatNaira(run.totalAmount)}
                              </strong>
                              <span className="text-xs text-muted-foreground">
                                {count} {count === 1 ? 'person' : 'people'} · {formatShortDate(run.scheduledDate)}
                              </span>
                            </div>
                            {run.note ? <p className="truncate text-xs text-muted-foreground">{run.note}</p> : null}
                          </button>

                          <div className="flex shrink-0 items-center gap-1.5">
                            {run.status === 'DRAFT' && can('payroll.submit') ? (
                              <Button
                                size="sm"
                                disabled={busyId === run.id}
                                onClick={() => void handleSubmitDraft(run)}
                              >
                                <Send className="h-3.5 w-3.5" />
                                Submit
                              </Button>
                            ) : null}

                            {run.status === 'PENDING_APPROVAL' ? (
                              <Badge variant="warning">Waiting for approval</Badge>
                            ) : null}

                            {run.status === 'SCHEDULED' ? (
                              <Button size="sm" variant="outline" onClick={() => setSelectedPayrollId(run.id)}>
                                <CalendarClock className="h-3.5 w-3.5" />
                                Inspect
                              </Button>
                            ) : null}

                            {run.status === 'PROCESSING' ? (
                              <Button size="sm" variant="outline" onClick={() => setSelectedPayrollId(run.id)}>
                                Track
                              </Button>
                            ) : null}

                            {run.status === 'FAILED' && can('payroll.retry') ? (
                              <Button
                                size="sm"
                                variant="destructive"
                                disabled={busyId === run.id}
                                onClick={() => setRetryTarget(run)}
                              >
                                <RefreshCw className="h-3.5 w-3.5" />
                                Retry
                              </Button>
                            ) : null}
                          </div>
                        </div>
                      )
                    })}
                  </div>
                ) : (
                  <p className="text-xs text-muted-foreground">None right now.</p>
                )}
              </div>
            ))}
          </CardContent>
        </Card>

        <Card className="lg:col-span-5">
          <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0 pb-3">
            <div>
              <div className="flex items-center gap-2">
                <CardTitle className="text-base">Needs fixing</CardTitle>
                <Badge variant={totalNeedsFixing ? 'warning' : 'success'}>{totalNeedsFixing}</Badge>
              </div>
              <CardDescription>Failed transfers and incomplete employee payout profiles</CardDescription>
            </div>
            <Button variant="ghost" size="sm" onClick={() => onNavigate('employees')}>
              Directory
            </Button>
          </CardHeader>
          <CardContent className="grid gap-3">
            {totalNeedsFixing === 0 ? (
              <div className="flex items-center gap-2.5 rounded-lg border border-border bg-secondary/30 p-4 text-sm text-muted-foreground">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-[#087454] dark:text-[#2be8a6]" />
                <span>All employee records are complete and there are no failed transfers.</span>
              </div>
            ) : (
              <ul className="divide-y divide-border">
                {failedTransferIssues.slice(0, 4).map((item, idx) => (
                  <li key={`${item.payrollId}-${idx}`} className="flex items-start justify-between gap-2 py-2.5 first:pt-0">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-destructive" />
                        <strong className="truncate text-sm text-foreground">{item.employeeName}</strong>
                      </div>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {formatNaira(item.amount)} · {formatShortDate(item.scheduledDate)}
                      </p>
                      <div className="mt-1 flex flex-wrap gap-1">
                        <Badge variant="destructive">Failed transfer</Badge>
                      </div>
                    </div>
                    <Button size="sm" variant="outline" onClick={() => setSelectedPayrollId(item.payrollId)}>
                      Open
                    </Button>
                  </li>
                ))}

                {employeeIssues.slice(0, 6).map(({ employee, issues }) => (
                  <li key={employee.id} className="flex items-start justify-between gap-2 py-2.5 first:pt-0 last:pb-0">
                    <div className="min-w-0">
                      <strong className="block truncate text-sm text-foreground">
                        {employee.firstName} {employee.lastName}
                      </strong>
                      <span className="block truncate text-xs text-muted-foreground">{employee.email}</span>
                      <div className="mt-1 flex flex-wrap gap-1">
                        {issues.map((issue) => (
                          <Badge key={issue} variant="warning">
                            {issue}
                          </Badge>
                        ))}
                      </div>
                    </div>
                    <Button size="sm" variant="ghost" onClick={() => onNavigate('employees')}>
                      Fix
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      {/* 3. People summary: headcount, joiners this month, by department, Add employee */}
      <Card>
        <CardHeader className="flex flex-col gap-3 space-y-0 pb-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-primary" />
            <div>
              <CardTitle className="text-base">People</CardTitle>
              <CardDescription>Active headcount, monthly starters, and department split</CardDescription>
            </div>
          </div>
          {can('employee.manage') ? (
            <Button size="sm" onClick={() => onNavigate('employees', { addEmployee: true })}>
              <UserPlus className="h-4 w-4" />
              Add employee
            </Button>
          ) : null}
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="grid grid-cols-2 gap-3 lg:col-span-4">
            <div className="rounded-lg border border-border bg-secondary/30 p-3.5">
              <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Headcount</span>
              <strong className="mt-1 block text-2xl font-extrabold tabular-nums text-foreground">
                {allEmployees.length || dashboard.data?.employeeCount || 0}
              </strong>
              <span className="text-xs text-muted-foreground">Active employees</span>
            </div>
            <div className="rounded-lg border border-border bg-secondary/30 p-3.5">
              <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                Joiners this month
              </span>
              <strong className="mt-1 block text-2xl font-extrabold tabular-nums text-foreground">
                {joinersThisMonth.length}
              </strong>
              <span className="text-xs text-muted-foreground">
                {joinersThisMonth.length === 1 ? 'New starter' : 'New starters'}
              </span>
            </div>
          </div>

          <div className="grid gap-2.5 lg:col-span-8">
            <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-muted-foreground">
              <span>By department</span>
              <span>
                {byDepartment.length} {byDepartment.length === 1 ? 'group' : 'groups'}
              </span>
            </div>
            {byDepartment.length ? (
              <div className="grid gap-2.5 sm:grid-cols-2">
                {byDepartment.slice(0, 6).map(([department, count]) => (
                  <div key={department} className="grid gap-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="truncate font-semibold text-foreground">{department}</span>
                      <span className="font-bold tabular-nums text-muted-foreground">
                        {count} {count === 1 ? 'person' : 'people'}
                      </span>
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full rounded-full bg-primary"
                        style={{ width: `${Math.max(10, Math.round((count / maxDeptCount) * 100))}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">No active employees yet.</p>
            )}
          </div>
        </CardContent>
      </Card>

      <PayrollDetailSheet
        payrollId={selectedPayrollId}
        onClose={() => setSelectedPayrollId(null)}
        onChanged={reloadAll}
        availableBalance={dashboard.data?.availableBalance ?? null}
      />

      <AlertDialog
        open={Boolean(retryTarget)}
        onOpenChange={(open) => {
          if (!open) setRetryTarget(null)
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Retry failed transfers?</AlertDialogTitle>
            <AlertDialogDescription>
              Queue failed employee transfers from this {retryTarget ? formatNaira(retryTarget.totalAmount) : ''} run
              for another disbursement attempt.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => void handleConfirmRetry()}>Retry transfers</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
