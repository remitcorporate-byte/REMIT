import { useMemo, useState } from 'react'
import { ArrowRight, Download, FileSpreadsheet } from 'lucide-react'
import { api, formatDate, formatNaira, formatShortDate } from '@/api'
import { useAuth } from '@/auth/AuthContext'
import { PayrollDetailSheet } from '@/components/PayrollDetailSheet'
import { Badge } from '@/components/shadcn/badge'
import { Button } from '@/components/shadcn/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/shadcn/card'
import { Skeleton } from '@/components/shadcn/skeleton'
import { toast } from '@/components/shadcn/sonner'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/shadcn/table'
import { useLoad } from '@/hooks/useLoad'
import { labelFor, statusBadgeVariant } from '@/labels'
import type { NavigateFn } from '@/navigation/appNavigation'

export function ViewerHome({ onNavigate }: { onNavigate: NavigateFn }) {
  const { can } = useAuth()
  const [selectedPayrollId, setSelectedPayrollId] = useState<string | null>(null)
  const [exporting, setExporting] = useState(false)

  const dashboard = useLoad(api.dashboard)
  const stats = useLoad(api.stats)
  const payrolls = useLoad(() => api.payrolls(''))
  const transactions = useLoad(api.transactions)

  const payrollRows = payrolls.data || []
  const transactionRows = transactions.data || dashboard.data?.recentTransactions || []

  const completedRuns = useMemo(
    () => payrollRows.filter((run) => run.status === 'COMPLETED'),
    [payrollRows],
  )
  const latestExportableRun = payrollRows[0] || null

  const handleExportTransactions = async () => {
    setExporting(true)
    try {
      await api.exportTransactions()
      toast.success('Transactions CSV downloaded.')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not export transactions')
    } finally {
      setExporting(false)
    }
  }

  const handleExportPayroll = async (id: string) => {
    try {
      await api.exportPayroll(id)
      toast.success('Payroll CSV downloaded.')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not export payroll')
    }
  }

  if (dashboard.loading && payrolls.loading && transactions.loading) {
    return (
      <div className="grid grid-cols-1 gap-5">
        <Skeleton className="h-28 w-full rounded-xl" />
        <Skeleton className="h-72 w-full rounded-xl" />
        <Skeleton className="h-72 w-full rounded-xl" />
      </div>
    )
  }

  if (dashboard.error) {
    return (
      <Card>
        <CardContent className="flex items-center justify-between gap-4 p-6">
          <p className="text-sm text-destructive">{dashboard.error}</p>
          <Button variant="outline" onClick={dashboard.reload}>Try again</Button>
        </CardContent>
      </Card>
    )
  }

  return (
    <div className="grid grid-cols-1 gap-6">
      {/* 1. Quiet report header with exports at the top + period summary */}
      <Card>
        <CardHeader className="flex flex-col gap-3 border-b border-border pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="text-lg">Period summary</CardTitle>
            <CardDescription>
              Read-only totals across recorded payroll runs and company transactions
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {can('transaction.export') ? (
              <Button variant="outline" size="sm" disabled={exporting} onClick={() => void handleExportTransactions()}>
                <Download className="h-4 w-4" />
                Export transactions CSV
              </Button>
            ) : null}
            {can('payroll.export') && latestExportableRun ? (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => void handleExportPayroll(latestExportableRun.id)}
              >
                <FileSpreadsheet className="h-4 w-4" />
                Export latest payroll CSV
              </Button>
            ) : null}
          </div>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-4 pt-5 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Total payroll paid
            </span>
            <p className="mt-1 text-2xl font-extrabold tracking-tight tabular-nums text-foreground">
              {formatNaira(stats.data?.financials.totalPaidOut ?? 0)}
            </p>
          </div>
          <div>
            <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Total deposits
            </span>
            <p className="mt-1 text-2xl font-extrabold tracking-tight tabular-nums text-foreground">
              {formatNaira(stats.data?.financials.totalDeposited ?? 0)}
            </p>
          </div>
          <div>
            <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Completed runs
            </span>
            <p className="mt-1 text-2xl font-extrabold tracking-tight tabular-nums text-foreground">
              {completedRuns.length}
              <span className="ml-1.5 text-sm font-medium text-muted-foreground">
                of {payrollRows.length}
              </span>
            </p>
          </div>
          <div>
            <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Active employees
            </span>
            <p className="mt-1 text-2xl font-extrabold tracking-tight tabular-nums text-foreground">
              {dashboard.data?.employeeCount ?? 0}
            </p>
          </div>
        </CardContent>
      </Card>

      {/* 2. Payroll history table */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0">
          <div>
            <CardTitle>Payroll history</CardTitle>
            <CardDescription>Select any run to inspect line items or download its CSV</CardDescription>
          </div>
          <Button variant="ghost" size="sm" onClick={() => onNavigate('payrolls')}>
            Full history
            <ArrowRight className="h-3.5 w-3.5" />
          </Button>
        </CardHeader>
        <CardContent>
          {payrollRows.length ? (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Payday</TableHead>
                  <TableHead>Reference note</TableHead>
                  <TableHead className="text-right">People</TableHead>
                  <TableHead className="text-right">Total</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Export</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {payrollRows.slice(0, 8).map((run) => (
                  <TableRow
                    key={run.id}
                    className="cursor-pointer"
                    onClick={() => setSelectedPayrollId(run.id)}
                  >
                    <TableCell className="font-semibold text-foreground">
                      {formatShortDate(run.scheduledDate)}
                    </TableCell>
                    <TableCell className="text-muted-foreground">{run.note || 'Scheduled run'}</TableCell>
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
                      {can('payroll.export') ? (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={(event) => {
                            event.stopPropagation()
                            void handleExportPayroll(run.id)
                          }}
                        >
                          <Download className="h-3.5 w-3.5" />
                          CSV
                        </Button>
                      ) : null}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : (
            <p className="py-8 text-center text-sm text-muted-foreground">No payroll runs recorded yet.</p>
          )}
        </CardContent>
      </Card>

      {/* 3. Transactions table */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0">
          <div>
            <CardTitle>Transactions</CardTitle>
            <CardDescription>Recent deposits, salary disbursements, and refunds</CardDescription>
          </div>
          <Button variant="ghost" size="sm" onClick={() => onNavigate('transactions')}>
            All transactions
            <ArrowRight className="h-3.5 w-3.5" />
          </Button>
        </CardHeader>
        <CardContent>
          {transactionRows.length ? (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Date</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Description</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {transactionRows.slice(0, 10).map((row) => (
                  <TableRow key={row.id}>
                    <TableCell className="text-xs text-muted-foreground">{formatDate(row.createdAt)}</TableCell>
                    <TableCell className="font-medium text-foreground">{labelFor(row.type)}</TableCell>
                    <TableCell className="text-muted-foreground">
                      {row.description || (row.employee ? `${row.employee.firstName} ${row.employee.lastName}` : 'Company ledger')}
                    </TableCell>
                    <TableCell>
                      <Badge variant={statusBadgeVariant(row.status)}>{labelFor(row.status)}</Badge>
                    </TableCell>
                    <TableCell className="text-right font-bold tabular-nums text-foreground">
                      {formatNaira(row.amount)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : (
            <p className="py-8 text-center text-sm text-muted-foreground">No transactions recorded yet.</p>
          )}
        </CardContent>
      </Card>

      <PayrollDetailSheet
        payrollId={selectedPayrollId}
        onClose={() => setSelectedPayrollId(null)}
      />
    </div>
  )
}
