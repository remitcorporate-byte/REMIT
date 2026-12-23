import { useEffect, useMemo, useRef, useState } from 'react'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { api, formatNaira } from '@/api'
import { useAuth } from '@/auth/AuthContext'
import { Can } from '@/auth/Can'
import { ApprovalCodeDialog } from '@/components/ApprovalCodeDialog'
import { PayrollDetailSheet } from '@/components/PayrollDetailSheet'
import { PayrollRow } from '@/components/PayrollRow'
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
import { Checkbox } from '@/components/shadcn/checkbox'
import { Input } from '@/components/shadcn/input'
import { Label } from '@/components/shadcn/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/shadcn/select'
import { Skeleton } from '@/components/shadcn/skeleton'
import { toast } from '@/components/shadcn/sonner'
import { useLoad } from '@/hooks/useLoad'
import { getApprovalBlocker, labelFor } from '@/labels'
import { useTheme } from '@/theme/ThemeContext'
import type { Payroll, PayrollStatus } from '@/types'

const ALL_STATUSES: PayrollStatus[] = [
  'DRAFT',
  'PENDING_APPROVAL',
  'SCHEDULED',
  'PROCESSING',
  'COMPLETED',
  'FAILED',
  'CANCELLED',
]

export function PayrollPage({
  prepareTrigger = 0,
  initialPayrollId = null,
}: {
  prepareTrigger?: number
  initialPayrollId?: string | null
}) {
  const { user, can } = useAuth()
  const { isDark } = useTheme()
  const canCreate = can('payroll.create')
  const canReadTeam = can('team.read')
  const canReadWallet = can('wallet.read')

  const [status, setStatus] = useState<'ALL' | PayrollStatus>('ALL')
  const [selected, setSelected] = useState<string[]>([])
  const [date, setDate] = useState(() => new Date(Date.now() + 86400000).toISOString().slice(0, 16))
  const [note, setNote] = useState('')
  const [creating, setCreating] = useState(false)
  const [detailId, setDetailId] = useState<string | null>(initialPayrollId)
  const [approveTarget, setApproveTarget] = useState<Payroll | null>(null)
  const [confirmAction, setConfirmAction] = useState<{ type: 'cancel' | 'retry'; payroll: Payroll } | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  const prepareCardRef = useRef<HTMLDivElement | null>(null)

  const payrolls = useLoad(() => api.payrolls(status === 'ALL' ? '' : status), [status])
  const employees = useLoad(() => (canCreate ? api.employees('') : Promise.resolve([])), [canCreate])
  const team = useLoad(() => (canReadTeam ? api.team() : Promise.resolve(null)), [canReadTeam])
  const wallet = useLoad(() => (canReadWallet ? api.wallet() : Promise.resolve(null)), [canReadWallet])

  useEffect(() => {
    if (prepareTrigger > 0 && prepareCardRef.current) {
      prepareCardRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
  }, [prepareTrigger])

  useEffect(() => {
    if (initialPayrollId) {
      setDetailId(initialPayrollId)
    }
  }, [initialPayrollId])

  const employeeList = employees.data || []
  const allSelected = employeeList.length > 0 && selected.length === employeeList.length

  const total = useMemo(
    () =>
      employeeList
        .filter((employee) => selected.includes(employee.id))
        .reduce((sum, employee) => sum + employee.salary, 0),
    [employeeList, selected],
  )
  const minimumDate = new Date().toISOString().slice(0, 16)

  const reloadAll = () => {
    payrolls.reload()
    if (canReadWallet) wallet.reload()
  }

  const toggleEmployee = (id: string, checked: boolean) => {
    setSelected((current) => (checked ? [...new Set([...current, id])] : current.filter((item) => item !== id)))
  }

  const toggleAll = (checked: boolean) => {
    setSelected(checked ? employeeList.map((employee) => employee.id) : [])
  }

  const createDraft = async () => {
    const scheduled = new Date(date)
    if (!date || Number.isNaN(scheduled.getTime()) || scheduled.getTime() < Date.now()) {
      toast.error('Choose a valid payday in the future.')
      return
    }
    setCreating(true)
    try {
      await api.createPayrollDraft({
        scheduledDate: scheduled.toISOString(),
        employeeIds: selected,
        note: note.trim() || undefined,
      })
      setSelected([])
      setNote('')
      toast.success('Payroll draft created. Submit it for approval when ready.')
      reloadAll()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not create payroll draft')
    } finally {
      setCreating(false)
    }
  }

  const handleSubmitDraft = async (payroll: Payroll) => {
    setBusyId(payroll.id)
    try {
      await api.submitPayroll(payroll.id)
      toast.success('Payroll submitted for approval.')
      reloadAll()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not submit payroll')
    } finally {
      setBusyId(null)
    }
  }

  const handleConfirmAction = async () => {
    if (!confirmAction) return
    setBusyId(confirmAction.payroll.id)
    try {
      if (confirmAction.type === 'cancel') {
        await api.cancelPayroll(confirmAction.payroll.id)
        toast.success('Payroll cancelled.')
      } else {
        await api.retryPayroll(confirmAction.payroll.id)
        toast.success('Failed transfers queued for retry.')
      }
      setConfirmAction(null)
      reloadAll()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Payroll action failed')
    } finally {
      setBusyId(null)
    }
  }

  if (payrolls.loading) {
    return (
      <div className="grid gap-5">
        <Skeleton className="h-64 w-full rounded-xl" />
        <Skeleton className="h-72 w-full rounded-xl" />
      </div>
    )
  }

  if (payrolls.error) {
    return (
      <Card>
        <CardContent className="flex items-center justify-between gap-4 p-6">
          <p className="text-sm text-destructive">{payrolls.error}</p>
          <Button variant="outline" onClick={reloadAll}>
            Try again
          </Button>
        </CardContent>
      </Card>
    )
  }

  return (
    <div className="grid gap-5">
      <div className={canCreate ? 'grid gap-5 xl:grid-cols-[1.35fr_.65fr]' : 'grid gap-5'}>
        {canCreate ? (
          <div ref={prepareCardRef}>
            <Card>
              <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <CardTitle>Prepare payroll draft</CardTitle>
                  <CardDescription>Select employees, review totals, then submit for approval</CardDescription>
                </div>
                {employeeList.length > 0 ? (
                  <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-muted-foreground">
                    <Checkbox
                      checked={allSelected}
                      onCheckedChange={(checked) => toggleAll(checked === true)}
                    />
                    <span>Select all ({employeeList.length})</span>
                  </label>
                ) : null}
              </CardHeader>
              <CardContent className="grid gap-4">
                <div className="grid max-h-72 gap-2 overflow-auto pr-1">
                  {employeeList.map((employee) => {
                    const checked = selected.includes(employee.id)
                    return (
                      <label
                        key={employee.id}
                        className="grid cursor-pointer grid-cols-[auto_1fr_auto] items-center gap-3 rounded-lg border border-border bg-card p-3 transition-colors hover:bg-secondary/40"
                      >
                        <Checkbox
                          checked={checked}
                          onCheckedChange={(value) => toggleEmployee(employee.id, value === true)}
                        />
                        <div className="min-w-0">
                          <span className="block truncate text-sm font-semibold text-foreground">
                            {employee.firstName} {employee.lastName}
                          </span>
                          <span className="block truncate text-xs text-muted-foreground">
                            {employee.department || 'Unassigned'}
                          </span>
                        </div>
                        <strong className="tabular-nums text-sm">{formatNaira(employee.salary)}</strong>
                      </label>
                    )
                  })}
                  {!employeeList.length ? (
                    <p className="rounded-lg border border-dashed border-border p-4 text-center text-sm text-muted-foreground">
                      Add active employees first before preparing a payroll draft.
                    </p>
                  ) : null}
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="grid gap-1.5">
                    <Label htmlFor="payroll-scheduled-date">Scheduled payday</Label>
                    <Input
                      id="payroll-scheduled-date"
                      type="datetime-local"
                      min={minimumDate}
                      value={date}
                      onChange={(event) => setDate(event.target.value)}
                      required
                    />
                  </div>
                  <div className="grid gap-1.5">
                    <Label htmlFor="payroll-note">Label (optional)</Label>
                    <Input
                      id="payroll-note"
                      value={note}
                      onChange={(event) => setNote(event.target.value)}
                      placeholder="e.g. December salaries"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-secondary/40 px-4 py-3 text-sm">
                  <span className="text-muted-foreground">
                    {selected.length} {selected.length === 1 ? 'employee' : 'employees'} selected
                  </span>
                  <strong className="text-base tabular-nums text-foreground">{formatNaira(total)}</strong>
                </div>

                <div className="flex justify-end">
                  <Button disabled={!selected.length || creating} onClick={() => void createDraft()}>
                    {creating ? 'Creating draft...' : 'Create draft'}
                  </Button>
                </div>
              </CardContent>
            </Card>
          </div>
        ) : null}

        <Card>
          <CardHeader>
            <CardTitle>Payroll status mix</CardTitle>
            <CardDescription>Runs grouped by current stage</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="h-64 min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={statusBuckets(payrolls.data || [])}>
                  <CartesianGrid
                    stroke={isDark ? '#1d355e' : '#d5dfeb'}
                    strokeDasharray="3 4"
                    vertical={false}
                  />
                  <XAxis
                    dataKey="label"
                    tick={{ fill: isDark ? '#8ea5c7' : '#586a83', fontSize: 10 }}
                    axisLine={{ stroke: isDark ? '#1d355e' : '#d5dfeb' }}
                    tickLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fill: isDark ? '#8ea5c7' : '#586a83', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    formatter={(value) => [value, 'Runs']}
                    contentStyle={
                      isDark
                        ? { backgroundColor: '#0d2042', borderColor: '#203a68', color: '#f1f6ff', borderRadius: 8 }
                        : { borderRadius: 8 }
                    }
                  />
                  <Bar dataKey="count" fill={isDark ? '#2980ff' : '#0461e5'} radius={[5, 5, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle>Payroll runs</CardTitle>
            <CardDescription>Select any run to inspect line items, payslips, or exports</CardDescription>
          </div>
          <Select value={status} onValueChange={(value) => setStatus(value as 'ALL' | PayrollStatus)}>
            <SelectTrigger className="w-52">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All statuses</SelectItem>
              {ALL_STATUSES.map((item) => (
                <SelectItem key={item} value={item}>
                  {labelFor(item)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </CardHeader>
        <CardContent>
          {(payrolls.data || []).length ? (
            (payrolls.data || []).map((payroll) => {
              const blocker =
                payroll.status === 'PENDING_APPROVAL'
                  ? getApprovalBlocker(payroll, user, team.data)
                  : null
              return (
                <div key={payroll.id} onClick={() => setDetailId(payroll.id)} className="cursor-pointer">
                  <PayrollRow
                    payroll={payroll}
                    actions={
                      <>
                        <Can permission="payroll.submit">
                          {payroll.status === 'DRAFT' ? (
                            <Button
                              size="sm"
                              disabled={busyId === payroll.id}
                              onClick={(event) => {
                                event.stopPropagation()
                                void handleSubmitDraft(payroll)
                              }}
                            >
                              Submit
                            </Button>
                          ) : null}
                        </Can>

                        <Can permission="payroll.approve">
                          {payroll.status === 'PENDING_APPROVAL' ? (
                            blocker ? (
                              <Badge variant="secondary">{blocker}</Badge>
                            ) : (
                              <Button
                                size="sm"
                                onClick={(event) => {
                                  event.stopPropagation()
                                  setApproveTarget(payroll)
                                }}
                              >
                                Approve
                              </Button>
                            )
                          ) : null}
                        </Can>


                        <Can permission="payroll.cancel">
                          {['DRAFT', 'PENDING_APPROVAL', 'SCHEDULED'].includes(payroll.status) ? (
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={busyId === payroll.id}
                              onClick={(event) => {
                                event.stopPropagation()
                                setConfirmAction({ type: 'cancel', payroll })
                              }}
                            >
                              Cancel
                            </Button>
                          ) : null}
                        </Can>

                        <Can permission="payroll.retry">
                          {payroll.status === 'FAILED' ? (
                            <Button
                              size="sm"
                              variant="destructive"
                              disabled={busyId === payroll.id}
                              onClick={(event) => {
                                event.stopPropagation()
                                setConfirmAction({ type: 'retry', payroll })
                              }}
                            >
                              Retry
                            </Button>
                          ) : null}
                        </Can>
                      </>
                    }
                  />
                </div>
              )
            })
          ) : (
            <p className="py-8 text-center text-sm text-muted-foreground">No payroll runs match this filter.</p>
          )}
        </CardContent>
      </Card>

      <PayrollDetailSheet
        payrollId={detailId}
        onClose={() => setDetailId(null)}
        onChanged={reloadAll}
        availableBalance={wallet.data?.availableBalance ?? null}
      />

      <ApprovalCodeDialog
        payroll={approveTarget}
        open={Boolean(approveTarget)}
        onOpenChange={(open) => {
          if (!open) setApproveTarget(null)
        }}
        onApproved={reloadAll}
      />

      <AlertDialog
        open={Boolean(confirmAction)}
        onOpenChange={(open) => {
          if (!open) setConfirmAction(null)
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {confirmAction?.type === 'cancel' ? 'Cancel this payroll run?' : 'Retry failed transfers?'}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirmAction?.type === 'cancel'
                ? 'This run will be cancelled and any reserved wallet funds will be released. This cannot be undone.'
                : `Queue failed transfers from this ${confirmAction ? formatNaira(confirmAction.payroll.totalAmount) : ''} run for retry.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep as is</AlertDialogCancel>
            <AlertDialogAction onClick={() => void handleConfirmAction()}>
              {confirmAction?.type === 'cancel' ? 'Cancel payroll' : 'Retry transfers'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

function statusBuckets(payrolls: Payroll[]) {
  const buckets = ALL_STATUSES.map((status) => ({
    status,
    label: labelFor(status),
    count: 0,
  }))
  payrolls.forEach((payroll) => {
    const bucket = buckets.find((item) => item.status === payroll.status)
    if (bucket) bucket.count += 1
  })
  return buckets
}
