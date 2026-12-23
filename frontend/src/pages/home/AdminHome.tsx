import { useEffect, useMemo, useState } from 'react'
import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  Clock,
  TrendingDown,
  TrendingUp,
} from 'lucide-react'
import { api, formatDate, formatNaira, formatShortDate } from '@/api'
import { useAuth } from '@/auth/AuthContext'
import { PayrollDetailSheet } from '@/components/PayrollDetailSheet'
import { Badge } from '@/components/shadcn/badge'
import { Button } from '@/components/shadcn/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/shadcn/card'
import { Skeleton } from '@/components/shadcn/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/shadcn/table'
import { useLoad } from '@/hooks/useLoad'
import { getApprovalBlocker, labelFor, statusBadgeVariant } from '@/labels'
import type { NavigateFn } from '@/navigation/appNavigation'
import type { Payroll } from '@/types'

type FailedTransferRow = {
  payrollId: string
  employeeName: string
  amount: number
  scheduledDate: string
  reason?: string | null
}

function compareToLastCompleted(runAmount: number, lastCompleted: Payroll | null) {
  if (!lastCompleted) {
    return {
      label: 'First payroll run to compare',
      direction: 'neutral' as const,
      sublabel: 'No completed run yet',
    }
  }
  const diff = runAmount - lastCompleted.totalAmount
  if (diff === 0) {
    return {
      label: 'Same total as last completed run',
      direction: 'neutral' as const,
      sublabel: `Last completed: ${formatNaira(lastCompleted.totalAmount)} on ${formatShortDate(lastCompleted.processedDate || lastCompleted.scheduledDate)}`,
    }
  }
  const sign = diff > 0 ? '+' : '-'
  const pct =
    lastCompleted.totalAmount > 0
      ? ` (${sign}${Math.abs((diff / lastCompleted.totalAmount) * 100).toFixed(1).replace(/\.0$/, '')}%)`
      : ''
  return {
    label: `${sign}${formatNaira(Math.abs(diff))}${pct} vs last completed run`,
    direction: diff > 0 ? ('up' as const) : ('down' as const),
    sublabel: `Last completed: ${formatNaira(lastCompleted.totalAmount)} on ${formatShortDate(lastCompleted.processedDate || lastCompleted.scheduledDate)}`,
  }
}

export function AdminHome({ onNavigate }: { onNavigate: NavigateFn }) {
  const { user } = useAuth()
  const dashboard = useLoad(api.dashboard)
  const payrolls = useLoad(() => api.payrolls(''))

  const [reviewId, setReviewId] = useState<string | null>(null)
  const [failedDetails, setFailedDetails] = useState<Payroll[]>([])

  const allPayrolls = payrolls.data || []
  const available = dashboard.data?.availableBalance ?? 0

  const pendingRuns = useMemo(() => {
    const fromDashboard = dashboard.data?.pendingApprovalPayrolls || []
    if (fromDashboard.length) return fromDashboard
    return allPayrolls
      .filter((run) => run.status === 'PENDING_APPROVAL')
      .sort((a, b) => new Date(a.scheduledDate).getTime() - new Date(b.scheduledDate).getTime())
  }, [dashboard.data?.pendingApprovalPayrolls, allPayrolls])

  const primaryRun = pendingRuns[0] || null
  const queuedRuns = pendingRuns.slice(1)

  const lastCompletedRun = useMemo(() => {
    return (
      allPayrolls
        .filter((run) => run.status === 'COMPLETED')
        .sort(
          (a, b) =>
            new Date(b.processedDate || b.scheduledDate).getTime() -
            new Date(a.processedDate || a.scheduledDate).getTime(),
        )[0] || null
    )
  }, [allPayrolls])

  const nextPayday = useMemo(() => {
    const upcoming = (dashboard.data?.upcomingPayrolls || [])
      .slice()
      .sort((a, b) => new Date(a.scheduledDate).getTime() - new Date(b.scheduledDate).getTime())
    return upcoming[0] || null
  }, [dashboard.data?.upcomingPayrolls])

  const recentlyDecidedRuns = useMemo(() => {
    return allPayrolls
      .filter((run) => ['SCHEDULED', 'PROCESSING', 'COMPLETED', 'FAILED', 'CANCELLED'].includes(run.status))
      .sort((a, b) => {
        const aTime = new Date(a.approvedAt || a.cancelledAt || a.processedDate || a.scheduledDate).getTime()
        const bTime = new Date(b.approvedAt || b.cancelledAt || b.processedDate || b.scheduledDate).getTime()
        return bTime - aTime
      })
      .slice(0, 6)
  }, [allPayrolls])

  const failedRunIds = useMemo(
    () => allPayrolls.filter((run) => run.status === 'FAILED').slice(0, 4).map((run) => run.id),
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

  const failedTransfers = useMemo<FailedTransferRow[]>(() => {
    const list: FailedTransferRow[] = []
    for (const run of failedDetails) {
      const badRows = (run.payrollEmployees || []).filter(
        (row) => row.status === 'FAILED' || row.status === 'REVERSED',
      )
      if (badRows.length) {
        for (const row of badRows) {
          list.push({
            payrollId: run.id,
            employeeName: `${row.employee.firstName} ${row.employee.lastName}`,
            amount: row.amount,
            scheduledDate: run.scheduledDate,
            reason: run.failureReason,
          })
        }
      } else {
        list.push({
          payrollId: run.id,
          employeeName: run.note || `Payroll (${formatShortDate(run.scheduledDate)})`,
          amount: run.totalAmount,
          scheduledDate: run.scheduledDate,
          reason: run.failureReason,
        })
      }
    }
    return list
  }, [failedDetails])

  const reloadAll = () => {
    dashboard.reload()
    payrolls.reload()
  }

  if (dashboard.loading && payrolls.loading) {
    return (
      <div className="grid grid-cols-1 gap-6">
        <Skeleton className="h-64 w-full rounded-xl" />
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <Skeleton className="h-72 rounded-xl lg:col-span-8" />
          <Skeleton className="h-72 rounded-xl lg:col-span-4" />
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

  const primaryComparison = primaryRun ? compareToLastCompleted(primaryRun.totalAmount, lastCompletedRun) : null
  const primaryCovered = primaryRun ? available >= primaryRun.totalAmount : true
  const primaryShortfall = primaryRun ? Math.max(0, primaryRun.totalAmount - available) : 0
  const primaryPreparer = primaryRun?.createdBy
    ? `${primaryRun.createdBy.firstName} ${primaryRun.createdBy.lastName}`
    : 'HR team'
  const primaryPeople = primaryRun ? primaryRun.employeeCount || primaryRun._count?.payrollEmployees || 0 : 0
  const primaryBlocker = primaryRun ? getApprovalBlocker(primaryRun, user) : null

  return (
    <div className="grid grid-cols-1 gap-6">
      {/* 1. Primary decision panel OR calm empty state */}
      {primaryRun ? (
        <Card className="overflow-hidden border-primary/25 shadow-soft">
          <div className="h-1.5 w-full" style={{ background: 'var(--brand-gradient)' }} />
          <CardHeader className="flex flex-col gap-3 border-b border-border pb-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <CardTitle className="text-xl">Waiting for your decision</CardTitle>
                <Badge variant="warning">
                  {pendingRuns.length === 1 ? '1 run awaiting review' : `${pendingRuns.length} runs awaiting review`}
                </Badge>
              </div>
              <CardDescription className="mt-1">
                Verify the total, payday, wallet coverage, and variance before approving or cancelling this run.
              </CardDescription>
            </div>
            <Button variant="outline" size="sm" onClick={() => onNavigate('approvals')}>
              All approvals
              <ArrowRight className="h-4 w-4" />
            </Button>
          </CardHeader>

          <CardContent className="grid grid-cols-1 gap-6 p-6">
            <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
              <div className="grid gap-2">
                <div className="flex flex-wrap items-baseline gap-3">
                  <span className="text-4xl font-extrabold tracking-tight tabular-nums text-foreground">
                    {formatNaira(primaryRun.totalAmount)}
                  </span>
                  <span className="text-base font-semibold text-muted-foreground">
                    for {primaryPeople} {primaryPeople === 1 ? 'person' : 'people'}
                  </span>
                  {primaryRun.note ? <Badge variant="secondary">{primaryRun.note}</Badge> : null}
                </div>

                <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-sm text-muted-foreground">
                  <span className="inline-flex items-center gap-1.5">
                    <Clock className="h-4 w-4 text-primary" />
                    Payday: <strong className="text-foreground">{formatDate(primaryRun.scheduledDate)}</strong>
                  </span>
                  <span>
                    Prepared by: <strong className="text-foreground">{primaryPreparer}</strong>
                  </span>
                </div>
              </div>

              <div className="flex shrink-0 flex-col items-stretch gap-2 sm:flex-row sm:items-center">
                <Button size="lg" onClick={() => setReviewId(primaryRun.id)}>
                  Review run
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </div>
            </div>

            <div className="grid gap-3 border-t border-border pt-5 sm:grid-cols-3">
              <div className="rounded-lg border border-border bg-secondary/40 p-4">
                <span className="text-xs font-bold uppercase tracking-wide text-muted-foreground">
                  Wallet coverage
                </span>
                <div className="mt-2">
                  {primaryCovered ? (
                    <Badge variant="success">Wallet covers this run</Badge>
                  ) : (
                    <Badge variant="destructive">Shortfall of {formatNaira(primaryShortfall)}</Badge>
                  )}
                </div>
                <p className="mt-2 text-xs text-muted-foreground">
                  Available balance: <strong className="text-foreground">{formatNaira(available)}</strong>
                </p>
              </div>

              <div className="rounded-lg border border-border bg-secondary/40 p-4">
                <span className="text-xs font-bold uppercase tracking-wide text-muted-foreground">
                  Change vs last completed run
                </span>
                <div className="mt-2 flex items-center gap-1.5 text-sm font-bold text-foreground">
                  {primaryComparison?.direction === 'up' ? (
                    <TrendingUp className="h-4 w-4 shrink-0 text-[#9a5b08] dark:text-[#f6c163]" />
                  ) : primaryComparison?.direction === 'down' ? (
                    <TrendingDown className="h-4 w-4 shrink-0 text-[#087454] dark:text-[#2be8a6]" />
                  ) : null}
                  <span>{primaryComparison?.label}</span>
                </div>
                <p className="mt-1.5 text-xs text-muted-foreground">{primaryComparison?.sublabel}</p>
              </div>

              <div className="rounded-lg border border-border bg-secondary/40 p-4">
                <span className="text-xs font-bold uppercase tracking-wide text-muted-foreground">
                  Decision status
                </span>
                <div className="mt-2">
                  {primaryBlocker ? (
                    <Badge variant="secondary">{primaryBlocker}</Badge>
                  ) : (
                    <Badge variant="default">Ready to approve or cancel</Badge>
                  )}
                </div>
                <p className="mt-2 text-xs text-muted-foreground">
                  Open review to inspect every employee line item before deciding.
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      ) : (
        <Card className="border-border bg-secondary/30">
          <CardContent className="flex flex-col gap-5 p-7 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-4">
              <div className="mt-0.5 flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#e8faf3] text-[#087454] dark:bg-[rgba(30,229,159,0.14)] dark:text-[#2be8a6]">
                <CheckCircle2 className="h-6 w-6" />
              </div>
              <div>
                <h2 className="text-xl font-bold text-foreground">Nothing needs you today</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  No payroll runs are waiting for a decision right now.
                </p>
                <div className="mt-3 inline-flex flex-wrap items-center gap-2 rounded-lg border border-border bg-card px-3.5 py-2 text-xs">
                  <CalendarClock className="h-4 w-4 text-primary" />
                  <span className="text-muted-foreground">Next payday:</span>
                  {nextPayday ? (
                    <strong className="text-foreground">
                      {formatShortDate(nextPayday.scheduledDate)} ({formatNaira(nextPayday.totalAmount)} for{' '}
                      {nextPayday.employeeCount} {nextPayday.employeeCount === 1 ? 'person' : 'people'})
                    </strong>
                  ) : (
                    <strong className="text-foreground">None scheduled yet</strong>
                  )}
                </div>
              </div>
            </div>
            <Button variant="outline" onClick={() => onNavigate('payrolls')}>
              View payroll schedule
            </Button>
          </CardContent>
        </Card>
      )}

      {/* 2. Additional waiting runs queued below */}
      {queuedRuns.length > 0 ? (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">More runs waiting in queue</CardTitle>
            <CardDescription>
              {queuedRuns.length} additional {queuedRuns.length === 1 ? 'run' : 'runs'} awaiting approval
            </CardDescription>
          </CardHeader>
          <CardContent className="divide-y divide-border">
            {queuedRuns.map((run) => {
              const covered = available >= run.totalAmount
              const count = run.employeeCount || run._count?.payrollEmployees || 0
              const preparer = run.createdBy
                ? `${run.createdBy.firstName} ${run.createdBy.lastName}`
                : 'HR team'
              const variance = compareToLastCompleted(run.totalAmount, lastCompletedRun)
              return (
                <div
                  key={run.id}
                  className="flex flex-col gap-3 py-3.5 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="grid gap-1">
                    <div className="flex flex-wrap items-baseline gap-2.5">
                      <strong className="text-lg font-extrabold tabular-nums text-foreground">
                        {formatNaira(run.totalAmount)}
                      </strong>
                      <span className="text-xs font-semibold text-muted-foreground">
                        {count} {count === 1 ? 'person' : 'people'} · Payday {formatShortDate(run.scheduledDate)}
                      </span>
                      {run.note ? <Badge variant="secondary">{run.note}</Badge> : null}
                    </div>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                      <span>Prepared by {preparer}</span>
                      <span>{variance.label}</span>
                      <Badge variant={covered ? 'success' : 'destructive'}>
                        {covered ? 'Wallet covers run' : `Shortfall ${formatNaira(run.totalAmount - available)}`}
                      </Badge>
                    </div>
                  </div>
                  <Button variant="outline" size="sm" onClick={() => setReviewId(run.id)}>
                    Review
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Button>
                </div>
              )
            })}
          </CardContent>
        </Card>
      ) : null}

      {/* 3. Recently decided runs + Failed transfers */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <Card className="lg:col-span-8">
          <CardHeader className="flex flex-row items-start justify-between gap-2 space-y-0">
            <div>
              <CardTitle>Recently decided runs</CardTitle>
              <CardDescription>Approved, processing, completed, and cancelled payrolls</CardDescription>
            </div>
            <Button variant="ghost" size="sm" onClick={() => onNavigate('payrolls')}>
              All runs
              <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          </CardHeader>
          <CardContent>
            {recentlyDecidedRuns.length ? (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Payday</TableHead>
                    <TableHead>Label</TableHead>
                    <TableHead className="text-right">People</TableHead>
                    <TableHead className="text-right">Total</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Inspect</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {recentlyDecidedRuns.map((run) => (
                    <TableRow key={run.id} className="cursor-pointer" onClick={() => setReviewId(run.id)}>
                      <TableCell className="font-semibold text-foreground">
                        {formatShortDate(run.scheduledDate)}
                      </TableCell>
                      <TableCell className="text-muted-foreground">{run.note || 'Payroll run'}</TableCell>
                      <TableCell className="text-right tabular-nums">
                        {run.employeeCount || run._count?.payrollEmployees || 0}
                      </TableCell>
                      <TableCell className="text-right font-bold tabular-nums text-foreground">
                        {formatNaira(run.totalAmount)}
                      </TableCell>
                      <TableCell>
                        <Badge variant={statusBadgeVariant(run.status)}>{labelFor(run.status)}</Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={(event) => {
                            event.stopPropagation()
                            setReviewId(run.id)
                          }}
                        >
                          Open
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            ) : (
              <p className="py-8 text-center text-sm text-muted-foreground">No decided payroll runs yet.</p>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-4">
          <CardHeader className="flex flex-row items-start justify-between gap-2 space-y-0">
            <div>
              <div className="flex items-center gap-2">
                <CardTitle>Failed transfers</CardTitle>
                <Badge variant={failedTransfers.length ? 'destructive' : 'success'}>
                  {failedTransfers.length}
                </Badge>
              </div>
              <CardDescription>Payouts that did not settle</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            {failedTransfers.length ? (
              <ul className="divide-y divide-border">
                {failedTransfers.slice(0, 6).map((item, idx) => (
                  <li
                    key={`${item.payrollId}-${idx}`}
                    className="flex items-start justify-between gap-3 py-3 first:pt-0 last:pb-0"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-destructive" />
                        <strong className="truncate text-sm text-foreground">{item.employeeName}</strong>
                      </div>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {formatNaira(item.amount)} · {formatShortDate(item.scheduledDate)}
                      </p>
                      {item.reason ? (
                        <p className="mt-1 line-clamp-2 text-xs text-destructive">{item.reason}</p>
                      ) : null}
                    </div>
                    <Button size="sm" variant="outline" onClick={() => setReviewId(item.payrollId)}>
                      Inspect
                    </Button>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="flex items-center gap-2.5 rounded-lg border border-border bg-secondary/30 p-4 text-sm text-muted-foreground">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-[#087454] dark:text-[#2be8a6]" />
                <span>No failed transfers across recent payroll runs.</span>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <PayrollDetailSheet
        payrollId={reviewId}
        onClose={() => setReviewId(null)}
        onChanged={reloadAll}
        availableBalance={dashboard.data?.availableBalance ?? null}
      />
    </div>
  )
}
