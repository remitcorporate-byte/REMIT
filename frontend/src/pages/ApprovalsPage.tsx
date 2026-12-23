import { useMemo, useState } from 'react'
import { ArrowRight, CheckCircle2, Clock } from 'lucide-react'
import { api, formatDate, formatNaira, formatShortDate } from '@/api'
import { useAuth } from '@/auth/AuthContext'
import { ApprovalCodeDialog } from '@/components/ApprovalCodeDialog'
import { PayrollDetailSheet } from '@/components/PayrollDetailSheet'
import { Badge } from '@/components/shadcn/badge'
import { Button } from '@/components/shadcn/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/shadcn/card'
import { Skeleton } from '@/components/shadcn/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/shadcn/table'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/shadcn/tabs'
import { useLoad } from '@/hooks/useLoad'
import { getApprovalBlocker, labelFor, statusBadgeVariant } from '@/labels'
import type { Payroll } from '@/types'

export function ApprovalsPage() {
  const { user, can } = useAuth()
  const canReadTeam = can('team.read')

  const dashboard = useLoad(api.dashboard)
  const payrolls = useLoad(() => api.payrolls(''))
  const team = useLoad(() => (canReadTeam ? api.team() : Promise.resolve(null)), [canReadTeam])

  const [reviewId, setReviewId] = useState<string | null>(null)
  const [approveTarget, setApproveTarget] = useState<Payroll | null>(null)

  const pendingRuns = useMemo(() => {
    const fromDashboard = dashboard.data?.pendingApprovalPayrolls || []
    if (fromDashboard.length) return fromDashboard
    return (payrolls.data || []).filter((run) => run.status === 'PENDING_APPROVAL')
  }, [dashboard.data?.pendingApprovalPayrolls, payrolls.data])

  const historyRuns = useMemo(
    () => (payrolls.data || []).filter((run) => run.status !== 'PENDING_APPROVAL' && run.status !== 'DRAFT'),
    [payrolls.data],
  )

  const available = dashboard.data?.availableBalance ?? 0
  const pendingTotal = pendingRuns.reduce((sum, run) => sum + run.totalAmount, 0)

  const reloadAll = () => {
    dashboard.reload()
    payrolls.reload()
  }

  if (dashboard.loading && payrolls.loading) {
    return (
      <div className="grid grid-cols-1 gap-4">
        <Skeleton className="h-24 w-full rounded-xl" />
        <Skeleton className="h-64 w-full rounded-xl" />
      </div>
    )
  }

  if (dashboard.error) {
    return (
      <Card>
        <CardContent className="flex items-center justify-between gap-4 p-6">
          <p className="text-sm text-destructive">{dashboard.error}</p>
          <Button variant="outline" onClick={reloadAll}>Try again</Button>
        </CardContent>
      </Card>
    )
  }

  return (
    <div className="grid grid-cols-1 gap-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="text-xs font-bold uppercase tracking-wide">Awaiting decision</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-extrabold tabular-nums text-foreground">{pendingRuns.length}</div>
            <p className="mt-1 text-xs text-muted-foreground">
              {pendingRuns.length ? `Total ${formatNaira(pendingTotal)}` : 'Queue is clear'}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="text-xs font-bold uppercase tracking-wide">Available wallet</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-extrabold tabular-nums text-foreground">{formatNaira(available)}</div>
            <p className="mt-1 text-xs text-muted-foreground">
              {formatNaira(dashboard.data?.reservedBalance ?? 0)} already reserved
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="text-xs font-bold uppercase tracking-wide">Wallet coverage</CardDescription>
          </CardHeader>
          <CardContent>
            {pendingRuns.length === 0 ? (
              <Badge variant="secondary">No pending runs</Badge>
            ) : available >= pendingTotal ? (
              <Badge variant="success">Covers all pending runs</Badge>
            ) : (
              <Badge variant="destructive">
                Shortfall of {formatNaira(pendingTotal - available)}
              </Badge>
            )}
          </CardContent>
        </Card>
      </div>

      <Tabs defaultValue="pending">
        <TabsList>
          <TabsTrigger value="pending">Pending ({pendingRuns.length})</TabsTrigger>
          <TabsTrigger value="history">Decision history ({historyRuns.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="pending">
          {pendingRuns.length ? (
            <div className="grid grid-cols-1 gap-4">
              {pendingRuns.map((run) => {
                const covered = available >= run.totalAmount
                const shortfall = Math.max(0, run.totalAmount - available)
                const preparer = run.createdBy
                  ? `${run.createdBy.firstName} ${run.createdBy.lastName}`
                  : 'Team member'
                const blocker = getApprovalBlocker(run, user, team.data)
                return (
                  <Card key={run.id} className="overflow-hidden border-primary/20">
                    <CardContent className="flex flex-col gap-4 p-5 lg:flex-row lg:items-center lg:justify-between">
                      <div className="grid gap-2">
                        <div className="flex flex-wrap items-baseline gap-3">
                          <span className="text-2xl font-extrabold tracking-tight tabular-nums text-foreground">
                            {formatNaira(run.totalAmount)}
                          </span>
                          <span className="text-sm font-semibold text-muted-foreground">
                            for {run.employeeCount || run._count?.payrollEmployees || 0}{' '}
                            {(run.employeeCount || run._count?.payrollEmployees || 0) === 1 ? 'person' : 'people'}
                          </span>
                          {run.note ? <Badge variant="secondary">{run.note}</Badge> : null}
                        </div>
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                          <span className="inline-flex items-center gap-1">
                            <Clock className="h-3.5 w-3.5" />
                            Payday: <strong className="text-foreground">{formatDate(run.scheduledDate)}</strong>
                          </span>
                          <span>
                            Prepared by: <strong className="text-foreground">{preparer}</strong>
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 pt-0.5">
                          {covered ? (
                            <Badge variant="success">Wallet covers this run</Badge>
                          ) : (
                            <Badge variant="destructive">Shortfall of {formatNaira(shortfall)}</Badge>
                          )}
                          {blocker ? <Badge variant="secondary">{blocker}</Badge> : null}
                        </div>
                      </div>

                      <div className="flex shrink-0 flex-wrap items-center gap-2">
                        <Button variant="outline" onClick={() => setReviewId(run.id)}>
                          Review
                          <ArrowRight className="h-4 w-4" />
                        </Button>
                        {!blocker && can('payroll.approve') ? (
                          <Button onClick={() => setApproveTarget(run)}>Approve</Button>
                        ) : null}
                      </div>
                    </CardContent>
                  </Card>
                )
              })}
            </div>
          ) : (
            <Card>
              <CardContent className="flex items-center gap-3.5 p-6">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#e8faf3] text-[#087454] dark:bg-[rgba(30,229,159,0.14)] dark:text-[#2be8a6]">
                  <CheckCircle2 className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-foreground">Nothing waiting for approval</h3>
                  <p className="text-sm text-muted-foreground">
                    Submitted payroll runs will appear here for review before funds are reserved.
                  </p>
                </div>
              </CardContent>
            </Card>
          )}
        </TabsContent>

        <TabsContent value="history">
          <Card>
            <CardHeader>
              <CardTitle>Past payroll decisions</CardTitle>
              <CardDescription>Approved, processing, completed, failed, and cancelled runs</CardDescription>
            </CardHeader>
            <CardContent>
              {historyRuns.length ? (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Payday</TableHead>
                      <TableHead>Label</TableHead>
                      <TableHead className="text-right">People</TableHead>
                      <TableHead className="text-right">Total</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Details</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {historyRuns.map((run) => (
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
                          <Button variant="ghost" size="sm" onClick={(e) => { e.stopPropagation(); setReviewId(run.id) }}>
                            Inspect
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              ) : (
                <p className="py-8 text-center text-sm text-muted-foreground">No decided runs yet.</p>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <PayrollDetailSheet
        payrollId={reviewId}
        onClose={() => setReviewId(null)}
        onChanged={reloadAll}
        availableBalance={dashboard.data?.availableBalance ?? null}
      />

      <ApprovalCodeDialog
        payroll={approveTarget}
        open={Boolean(approveTarget)}
        onOpenChange={(open) => { if (!open) setApproveTarget(null) }}
        onApproved={reloadAll}
      />
    </div>
  )
}
