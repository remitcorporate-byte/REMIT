import { useMemo, useState, type ReactNode } from 'react'
import { Download, FileText } from 'lucide-react'
import { api, formatDate, formatNaira, formatNairaExact } from '@/api'
import { useAuth } from '@/auth/AuthContext'
import { Can } from '@/auth/Can'
import { DetailList } from '@/components/DetailList'
import { PlusLocked } from '@/components/PlusLocked'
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
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/shadcn/card'
import { toast } from '@/components/shadcn/sonner'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/shadcn/table'
import { Notice } from '@/components/ui/Notice'
import { PageState } from '@/components/ui/PageState'
import { openPayslip } from '@/payslip'
import { useLoad } from '@/hooks/useLoad'
import { usePlan } from '@/hooks/usePlan'
import { getApprovalBlocker, labelFor, statusBadgeVariant } from '@/labels'

export function PayrollRunPage({ payrollId }: { payrollId: string }) {
  const { user, can } = useAuth()
  const { hasPlus } = usePlan()
  const canReadTeam = can('team.read')
  const payroll = useLoad(() => api.payroll(payrollId), [payrollId])
  const team = useLoad(() => (canReadTeam ? api.team() : Promise.resolve(null)), [canReadTeam])
  const dashboard = useLoad(api.dashboard)
  const availableBalance = dashboard.data?.availableBalance
  const [approveOpen, setApproveOpen] = useState(false)
  const [confirmAction, setConfirmAction] = useState<'cancel' | 'retry' | null>(null)
  // Kept apart from the action, so the wording does not change while the box is closing.
  const [confirmOpen, setConfirmOpen] = useState(false)
  const askToConfirm = (action: 'cancel' | 'retry') => { setConfirmAction(action); setConfirmOpen(true) }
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
    dashboard.reload()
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
      setConfirmOpen(false)
      refreshAll()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Payroll action failed')
    } finally {
      setBusy(false)
    }
  }

  const deductionsDue = data?.deductions ? data.deductions.paye + data.deductions.employeePension : 0
  const downloadSchedule = async (kind: 'paye' | 'pension') => {
    if (!data) return
    try {
      await api.exportSchedule(data.id, kind)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not download the schedule')
    }
  }

  const hasWalletCoverage =
    data && data.status === 'PENDING_APPROVAL' && typeof availableBalance === 'number'
  const shortfall = hasWalletCoverage ? Math.max(0, data.totalDebit - availableBalance) : 0

  const people = rows.length || data?.employeeCount || 0
  const showEarnings = rows.some((row) => row.grossAmount)
  const hasDeductions = Boolean(data?.deductions && deductionsDue > 0)
  const showLocked = !hasPlus && !hasDeductions && can('employee.read')

  return (
    <PageState loading={payroll.loading && !data} error={payroll.error} onRetry={payroll.reload}>
      {data ? (
        <div className="grid gap-6">
          <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <div className="flex flex-wrap items-center gap-3">
                <h2 className="text-lg font-semibold">{data.note || 'Payroll'}</h2>
                <Badge variant={statusBadgeVariant(data.status)}>{labelFor(data.status)}</Badge>
              </div>
              <p className="mt-2 text-4xl font-extrabold tabular-nums">{formatNaira(data.totalDebit)}</p>
              <p className="mt-2 text-sm text-muted-foreground">
                {people} {people === 1 ? 'person' : 'people'}, payday {formatDate(data.scheduledDate)}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Can permission="payroll.export">
                <Button variant="outline" size="lg" onClick={() => void api.exportPayroll(data.id)}>
                  <Download className="h-4 w-4" />
                  Export CSV
                </Button>
              </Can>
              <Can permission="payroll.cancel">
                {['DRAFT', 'PENDING_APPROVAL', 'SCHEDULED'].includes(data.status) ? (
                  <Button variant="outline" size="lg" disabled={busy} onClick={() => askToConfirm('cancel')}>Cancel run</Button>
                ) : null}
              </Can>
              <Can permission="payroll.submit">
                {data.status === 'DRAFT' ? (
                  <Button size="lg" disabled={busy} onClick={() => void handleSubmitForApproval()}>Send for approval</Button>
                ) : null}
              </Can>
              <Can permission="payroll.approve">
                {data.status === 'PENDING_APPROVAL' && !approvalBlocker ? (
                  <Button size="lg" disabled={busy} onClick={() => setApproveOpen(true)}>Approve payroll</Button>
                ) : null}
              </Can>
              <Can permission="payroll.retry">
                {data.status === 'FAILED' ? (
                  <Button size="lg" disabled={busy} onClick={() => askToConfirm('retry')}>Retry failed transfers</Button>
                ) : null}
              </Can>
            </div>
          </div>

          {data.failureReason ? (
            <Notice tone="danger" title={`${failedRows.length || 'Some'} failed ${failedRows.length === 1 ? 'transfer' : 'transfers'}`}>
              {data.failureReason}
            </Notice>
          ) : null}
          {approvalBlocker ? (
            <Notice tone="warning" title={approvalBlocker}>You prepared this payroll, so another approver must release it.</Notice>
          ) : null}
          {data.status === 'PENDING_APPROVAL' && !can('payroll.approve') ? (
            <Notice tone="warning" title="Waiting for approval">An Admin or Owner has to approve this before anyone is paid.</Notice>
          ) : null}
          {hasWalletCoverage && shortfall > 0 ? (
            <Notice tone="warning" title={`The wallet is ${formatNaira(shortfall)} short`}>
              {formatNaira(availableBalance)} is available. Add the rest before this payroll is approved.
            </Notice>
          ) : null}

          <div className={`grid items-start gap-6 ${hasDeductions || showLocked ? 'lg:grid-cols-2' : ''}`}>
            <Card>
              <CardHeader><CardTitle>Summary</CardTitle></CardHeader>
              <CardContent>
                <DetailList
                  items={[
                    ['Take-home pay', formatNaira(data.totalAmount)],
                    ...(data.serviceFee > 0 ? [['Paymeo fee', formatNaira(data.serviceFee)] as [string, ReactNode]] : []),
                    ['Total from wallet', formatNaira(data.totalDebit)],
                    ...(hasWalletCoverage && shortfall === 0
                      ? [['Wallet', <Badge variant="success">Covers this payroll</Badge>] as [string, ReactNode]]
                      : []),
                    ['Prepared by', data.createdBy ? `${data.createdBy.firstName} ${data.createdBy.lastName}` : 'Unknown'],
                    ...(data.approvedBy
                      ? [['Approved by', `${data.approvedBy.firstName} ${data.approvedBy.lastName}`] as [string, ReactNode]]
                      : []),
                  ]}
                />
              </CardContent>
            </Card>

            {data.deductions && deductionsDue > 0 ? (
              <Card>
                <CardHeader>
                  <CardTitle>Tax and pension</CardTitle>
                  <CardDescription>
                    Your company pays these directly. Paymeo does not send them. Each schedule lists the people paid so far.
                  </CardDescription>
                </CardHeader>
                <CardContent className="grid gap-4">
                  {data.deductions.paye > 0 ? (
                    <DeductionRow
                      label="PAYE"
                      detail="To the state tax office by the 10th of next month"
                      amount={data.deductions.paye}
                      onDownload={() => void downloadSchedule('paye')}
                    />
                  ) : null}
                  {data.deductions.employeePension > 0 ? (
                    <DeductionRow
                      label="Pension"
                      detail={`${formatNairaExact(data.deductions.employeePension)} from staff and ${formatNairaExact(
                        data.deductions.employerPension,
                      )} from the company, within 7 working days`}
                      amount={data.deductions.employeePension + data.deductions.employerPension}
                      onDownload={() => void downloadSchedule('pension')}
                    />
                  ) : null}
                </CardContent>
              </Card>
            ) : showLocked ? (
              <PlusLocked
                features={[
                  { title: 'Tax and pension', detail: 'Paymeo works out both for everyone in the payroll.' },
                  { title: 'Lists to file', detail: 'Download what to send to the tax office and pension providers.' },
                ]}
              />
            ) : null}
          </div>

          <Card>
            <CardHeader><CardTitle>People in this payroll</CardTitle></CardHeader>
            <CardContent className="p-0 pb-2">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="pl-6">Name</TableHead>
                    {showEarnings ? (
                      <>
                        <TableHead className="hidden text-right lg:table-cell">Salary</TableHead>
                        <TableHead className="hidden text-right lg:table-cell">PAYE tax</TableHead>
                        <TableHead className="hidden text-right lg:table-cell">Pension</TableHead>
                      </>
                    ) : null}
                    <TableHead className="text-right">Take-home pay</TableHead>
                    <TableHead className="pl-8">Status</TableHead>
                    <TableHead className="hidden pr-6 text-right sm:table-cell">Payslip</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((row) => (
                    <TableRow key={row.id}>
                      <TableCell className="py-4 pl-6">
                        <span className="block font-semibold">{row.employee.firstName} {row.employee.lastName}</span>
                        <span className="block text-xs text-muted-foreground">
                          {row.employee.bankName} ****{row.employee.accountNumberLast4 || '****'}
                        </span>
                      </TableCell>
                      {showEarnings ? (
                        <>
                          <TableCell className="hidden text-right tabular-nums text-muted-foreground lg:table-cell">{formatNaira(row.grossAmount ?? row.amount)}</TableCell>
                          <TableCell className="hidden text-right tabular-nums text-muted-foreground lg:table-cell">{formatNaira(row.payeAmount)}</TableCell>
                          <TableCell className="hidden text-right tabular-nums text-muted-foreground lg:table-cell">{formatNaira(row.employeePension)}</TableCell>
                        </>
                      ) : null}
                      <TableCell className="text-right font-bold tabular-nums">{formatNaira(row.amount)}</TableCell>
                      <TableCell className="pl-8">
                        <Badge variant={statusBadgeVariant(row.status)}>{labelFor(row.status)}</Badge>
                      </TableCell>
                      <TableCell className="hidden pr-6 text-right sm:table-cell">
                        <Button
                          variant="ghost"
                          size="sm"
                          aria-label={`Open payslip for ${row.employee.firstName} ${row.employee.lastName}`}
                          onClick={() => {
                            if (!openPayslip(data, row.id)) {
                              toast.error('Your browser blocked the payslip tab. Allow pop-ups for Paymeo and try again.')
                            }
                          }}
                        >
                          <FileText className="h-3.5 w-3.5" />
                          View
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </div>
      ) : null}

      <ApprovalCodeDialog
        payroll={data}
        open={approveOpen}
        onOpenChange={setApproveOpen}
        onApproved={refreshAll}
      />

      <AlertDialog
        open={confirmOpen}
        onOpenChange={(open) => {
          if (!open) setConfirmOpen(false)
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
                    failedRows.reduce((sum, row) => sum + row.amount + row.serviceFee, 0),
                  )}${failedRows.some((row) => row.serviceFee > 0) ? ' including fees' : ''}.`}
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
    </PageState>
  )
}

function DeductionRow({ label, detail, amount, onDownload }: {
  label: string
  detail: string
  amount: number
  onDownload: () => void
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4 first:border-t-0 first:pt-0">
      <div className="min-w-0 flex-1">
        <span className="font-semibold text-foreground">
          {label}: <span className="tabular-nums">{formatNairaExact(amount)}</span>
        </span>
        <p className="text-xs text-muted-foreground">{detail}</p>
      </div>
      <Button variant="outline" size="sm" onClick={onDownload} aria-label={`Download ${label} schedule`}>
        <Download className="h-3.5 w-3.5" />
        Schedule
      </Button>
    </div>
  )
}
