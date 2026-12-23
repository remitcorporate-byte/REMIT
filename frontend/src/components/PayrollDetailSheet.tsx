import { useMemo, useState } from 'react'
import { Download, Printer } from 'lucide-react'
import { api, formatDate, formatNaira } from '@/api'
import { useAuth } from '@/auth/AuthContext'
import { Can } from '@/auth/Can'
import { ApprovalCodeDialog } from '@/components/ApprovalCodeDialog'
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
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/shadcn/sheet'
import { Skeleton } from '@/components/shadcn/skeleton'
import { toast } from '@/components/shadcn/sonner'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/shadcn/table'
import { useLoad } from '@/hooks/useLoad'
import { getApprovalBlocker, labelFor, statusBadgeVariant } from '@/labels'
import type { Payroll } from '@/types'

export function PayrollDetailSheet({
  payrollId,
  onClose,
  onChanged,
  availableBalance,
}: {
  payrollId: string | null
  onClose: () => void
  onChanged?: () => void
  availableBalance?: number | null
}) {
  const { user, can } = useAuth()
  const canReadTeam = can('team.read')
  const payroll = useLoad(
    () => (payrollId ? api.payroll(payrollId) : Promise.resolve(null)),
    [payrollId],
  )
  const team = useLoad(
    () => (payrollId && canReadTeam ? api.team() : Promise.resolve(null)),
    [payrollId, canReadTeam],
  )
  const [approveOpen, setApproveOpen] = useState(false)
  const [confirmAction, setConfirmAction] = useState<'cancel' | 'retry' | null>(null)
  const [busy, setBusy] = useState(false)

  const data = payroll.data
  const rows = data?.payrollEmployees || []
  const failedRows = rows.filter((row) => row.status === 'FAILED')

  const approvalBlocker = useMemo(() => {
    if (!data || data.status !== 'PENDING_APPROVAL') return null
    return getApprovalBlocker(data, user, team.data)
  }, [data, user, team.data])

  const refreshAll = () => {
    payroll.reload()
    onChanged?.()
  }

  const handleSubmitForApproval = async () => {
    if (!data) return
    setBusy(true)
    try {
      await api.submitPayroll(data.id)
      toast.success('Payroll submitted for approval.')
      refreshAll()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not submit payroll')
    } finally {
      setBusy(false)
    }
  }

  const handleConfirmedAction = async () => {
    if (!data || !confirmAction) return
    setBusy(true)
    try {
      if (confirmAction === 'cancel') {
        await api.cancelPayroll(data.id)
        toast.success('Payroll cancelled.')
      } else {
        await api.retryPayroll(data.id)
        toast.success('Failed transfers queued for retry.')
      }
      setConfirmAction(null)
      refreshAll()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Payroll action failed')
    } finally {
      setBusy(false)
    }
  }

  const hasWalletCoverage =
    data && data.status === 'PENDING_APPROVAL' && typeof availableBalance === 'number'
  const shortfall = hasWalletCoverage ? Math.max(0, data.totalAmount - availableBalance) : 0

  return (
    <>
      <Sheet
        open={Boolean(payrollId)}
        onOpenChange={(open) => {
          if (!open) onClose()
        }}
      >
        <SheetContent className="sm:max-w-3xl">
          <SheetHeader>
            <SheetTitle>{data?.note || 'Payroll run details'}</SheetTitle>
            <SheetDescription>
              {data
                ? `${formatNaira(data.totalAmount)} across ${rows.length || data.employeeCount} ${
                    (rows.length || data.employeeCount) === 1 ? 'person' : 'people'
                  }, scheduled for ${formatDate(data.scheduledDate)}`
                : 'Loading payroll run...'}
            </SheetDescription>
          </SheetHeader>

          {payroll.loading ? (
            <div className="grid gap-3 pt-2">
              <Skeleton className="h-20 w-full" />
              <Skeleton className="h-44 w-full" />
            </div>
          ) : payroll.error ? (
            <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">
              {payroll.error}
            </div>
          ) : data ? (
            <div className="grid gap-5">
              <div className="grid gap-3 sm:grid-cols-4">
                <div className="rounded-lg border border-border bg-muted/30 p-3">
                  <span className="text-xs font-semibold text-muted-foreground">Status</span>
                  <div className="mt-1.5">
                    <Badge variant={statusBadgeVariant(data.status)}>{labelFor(data.status)}</Badge>
                  </div>
                </div>
                <div className="rounded-lg border border-border bg-muted/30 p-3">
                  <span className="text-xs font-semibold text-muted-foreground">Total</span>
                  <strong className="mt-1 block text-base tabular-nums">{formatNaira(data.totalAmount)}</strong>
                </div>
                <div className="rounded-lg border border-border bg-muted/30 p-3">
                  <span className="text-xs font-semibold text-muted-foreground">Prepared by</span>
                  <strong className="mt-1 block truncate text-sm">
                    {data.createdBy ? `${data.createdBy.firstName} ${data.createdBy.lastName}` : 'Unknown'}
                  </strong>
                </div>
                <div className="rounded-lg border border-border bg-muted/30 p-3">
                  <span className="text-xs font-semibold text-muted-foreground">Failed transfers</span>
                  <strong className="mt-1 block text-base tabular-nums">{failedRows.length}</strong>
                </div>
              </div>

              {hasWalletCoverage ? (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-secondary/40 px-4 py-3 text-sm">
                  <span className="text-muted-foreground">
                    Available wallet balance:{' '}
                    <strong className="text-foreground">{formatNaira(availableBalance)}</strong>
                  </span>
                  {shortfall === 0 ? (
                    <Badge variant="success">Wallet covers this run</Badge>
                  ) : (
                    <Badge variant="destructive">Shortfall of {formatNaira(shortfall)}</Badge>
                  )}
                </div>
              ) : null}

              {data.failureReason ? (
                <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
                  <strong>Failure note:</strong> {data.failureReason}
                </div>
              ) : null}

              {approvalBlocker ? (
                <div className="rounded-lg border border-border bg-secondary/50 px-4 py-3 text-sm text-foreground">
                  <strong>{approvalBlocker}.</strong> You prepared this payroll run, so another authorized approver must
                  release it.
                </div>
              ) : null}

              {data.status === 'PENDING_APPROVAL' && !can('payroll.approve') ? (
                <div className="rounded-lg border border-border bg-secondary/40 px-4 py-3 text-sm text-muted-foreground">
                  <strong className="text-foreground">Waiting for approval.</strong> An Admin or Owner must review and
                  approve this run before funds are reserved.
                </div>
              ) : null}

              <div className="flex flex-wrap items-center gap-2">
                <Can permission="payroll.submit">
                  {data.status === 'DRAFT' ? (
                    <Button variant="default" disabled={busy} onClick={() => void handleSubmitForApproval()}>
                      Submit for approval
                    </Button>
                  ) : null}
                </Can>
                <Can permission="payroll.approve">
                  {data.status === 'PENDING_APPROVAL' && !approvalBlocker ? (
                    <Button variant="default" disabled={busy} onClick={() => setApproveOpen(true)}>
                      Approve payroll
                    </Button>
                  ) : null}
                </Can>
                <Can permission="payroll.retry">
                  {data.status === 'FAILED' ? (
                    <Button variant="default" disabled={busy} onClick={() => setConfirmAction('retry')}>
                      Retry failed transfers
                    </Button>
                  ) : null}
                </Can>
                <Can permission="payroll.cancel">
                  {['DRAFT', 'PENDING_APPROVAL', 'SCHEDULED'].includes(data.status) ? (
                    <Button variant="outline" disabled={busy} onClick={() => setConfirmAction('cancel')}>
                      Cancel run
                    </Button>
                  ) : null}
                </Can>
                <Can permission="payroll.export">
                  <Button variant="secondary" onClick={() => void api.exportPayroll(data.id)}>
                    <Download className="h-4 w-4" />
                    Export CSV
                  </Button>
                </Can>
              </div>

              <div className="rounded-lg border border-border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Employee</TableHead>
                      <TableHead>Bank</TableHead>
                      <TableHead className="text-right">Amount</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Payslip</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {rows.map((row) => (
                      <TableRow key={row.id}>
                        <TableCell>
                          <div className="font-semibold">
                            {row.employee.firstName} {row.employee.lastName}
                          </div>
                          {row.employee.email ? (
                            <div className="text-xs text-muted-foreground">{row.employee.email}</div>
                          ) : null}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {row.employee.bankName} ****{row.employee.accountNumberLast4 || '****'}
                        </TableCell>
                        <TableCell className="text-right font-bold tabular-nums">
                          {formatNaira(row.amount)}
                        </TableCell>
                        <TableCell>
                          <Badge variant={statusBadgeVariant(row.status)}>{labelFor(row.status)}</Badge>
                        </TableCell>
                        <TableCell className="text-right">
                          <Button variant="ghost" size="sm" onClick={() => printPayslip(data, row.id)}>
                            <Printer className="h-3.5 w-3.5" />
                            Print
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </div>
          ) : null}
        </SheetContent>
      </Sheet>

      <ApprovalCodeDialog
        payroll={data}
        open={approveOpen}
        onOpenChange={setApproveOpen}
        onApproved={refreshAll}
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
              {confirmAction === 'cancel' ? 'Cancel this payroll run?' : 'Retry failed transfers?'}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirmAction === 'cancel'
                ? 'This run will be cancelled and any reserved wallet funds will be released. This action cannot be undone.'
                : `Retry ${failedRows.length} failed transfer(s) totalling ${formatNaira(
                    failedRows.reduce((sum, row) => sum + row.amount, 0),
                  )}.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Keep as is</AlertDialogCancel>
            <AlertDialogAction onClick={() => void handleConfirmedAction()} disabled={busy}>
              {confirmAction === 'cancel' ? 'Cancel payroll' : 'Retry transfers'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}

function printPayslip(payroll: Payroll, rowId: string) {
  const row = payroll.payrollEmployees?.find((item) => item.id === rowId)
  if (!row) return
  const win = window.open('', '_blank')
  if (!win) return
  win.document.write(`
    <html><head><title>Payslip</title></head><body style="font-family:Arial,sans-serif;padding:32px;color:#0f2854">
      <h1>Paymeo Payslip</h1>
      <p><strong>Employee:</strong> ${row.employee.firstName} ${row.employee.lastName}</p>
      ${row.employee.email ? `<p><strong>Email:</strong> ${row.employee.email}</p>` : ''}
      <p><strong>Payroll Date:</strong> ${new Date(payroll.scheduledDate).toLocaleString()}</p>
      <p><strong>Amount:</strong> ${formatNaira(row.amount)}</p>
      <p><strong>Status:</strong> ${labelFor(row.status)}</p>
      <p><strong>Reference:</strong> ${row.transaction?.paystackReference || 'Not assigned'}</p>
    </body></html>
  `)
  win.document.close()
  win.print()
}
