import { useState } from 'react'
import { ChevronRight, Plus } from 'lucide-react'
import { api, formatDate, formatNaira } from '@/api'
import { Can } from '@/auth/Can'
import { Badge } from '@/components/shadcn/badge'
import { Button } from '@/components/shadcn/button'
import { Card, CardContent } from '@/components/shadcn/card'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/shadcn/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/shadcn/table'
import { PageState } from '@/components/ui/PageState'
import { useLoad } from '@/hooks/useLoad'
import { labelFor, statusBadgeVariant } from '@/labels'
import { useRouter } from '@/navigation/router'
import type { PayrollStatus } from '@/types'
import { NewPayrollPage } from './NewPayrollPage'
import { PayrollRunPage } from './PayrollRunPage'

const ALL_STATUSES: PayrollStatus[] = ['DRAFT', 'PENDING_APPROVAL', 'SCHEDULED', 'PROCESSING', 'COMPLETED', 'FAILED', 'CANCELLED']

/** The Payroll section: every run, one run, or a new one being prepared. */
export function PayrollPage() {
  const { page } = useRouter()
  if (!page) return <PayrollRuns />
  if (page === 'new') return <Can permission="payroll.create"><NewPayrollPage /></Can>
  return <PayrollRunPage key={page} payrollId={page} />
}

function PayrollRuns() {
  const { navigate } = useRouter()
  const [status, setStatus] = useState<'ALL' | PayrollStatus>('ALL')
  const payrolls = useLoad(() => api.payrolls(status === 'ALL' ? '' : status), [status])
  const runs = payrolls.data || []

  return (
    <PageState loading={payrolls.loading && !payrolls.data} error={payrolls.error} onRetry={payrolls.reload}>
      <div className="grid gap-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <Select value={status} onValueChange={(value) => setStatus(value as 'ALL' | PayrollStatus)}>
            <SelectTrigger className="h-11 w-full sm:w-56" aria-label="Filter by status">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All statuses</SelectItem>
              {ALL_STATUSES.map((item) => (
                <SelectItem key={item} value={item}>{labelFor(item)}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Can permission="payroll.create">
            <Button size="lg" onClick={() => navigate('payrolls', { page: 'new' })}>
              <Plus className="h-4 w-4" />
              New payroll
            </Button>
          </Can>
        </div>

        <Card>
          <CardContent className="p-0">
            {runs.length ? (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="pl-6">Payroll</TableHead>
                    <TableHead className="hidden md:table-cell">Payday</TableHead>
                    <TableHead className="hidden text-right md:table-cell">People</TableHead>
                    <TableHead className="pr-6 text-right sm:pr-4">Total</TableHead>
                    <TableHead className="hidden pl-8 sm:table-cell">Status</TableHead>
                    <TableHead className="hidden w-12 pr-6 sm:table-cell" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {runs.map((run) => {
                    const open = () => navigate('payrolls', { page: run.id })
                    return (
                      <TableRow key={run.id} className="cursor-pointer" onClick={open}>
                        <TableCell className="py-4 pl-6">
                          <button
                            type="button"
                            className="block text-left font-semibold hover:underline"
                            onClick={(event) => {
                              event.stopPropagation()
                              open()
                            }}
                          >
                            {run.note || 'Payroll'}
                          </button>
                          <span className="block text-xs text-muted-foreground md:hidden">{formatDate(run.scheduledDate)}</span>
                          <Badge className="mt-2 sm:hidden" variant={statusBadgeVariant(run.status)}>{labelFor(run.status)}</Badge>
                        </TableCell>
                        <TableCell className="hidden whitespace-nowrap text-muted-foreground md:table-cell">{formatDate(run.scheduledDate)}</TableCell>
                        <TableCell className="hidden text-right tabular-nums text-muted-foreground md:table-cell">
                          {run.employeeCount || run._count?.payrollEmployees || 0}
                        </TableCell>
                        <TableCell className="pr-6 text-right font-bold tabular-nums sm:pr-4">{formatNaira(run.totalDebit)}</TableCell>
                        <TableCell className="hidden pl-8 sm:table-cell">
                          <Badge variant={statusBadgeVariant(run.status)}>{labelFor(run.status)}</Badge>
                        </TableCell>
                        <TableCell className="hidden pr-6 sm:table-cell">
                          <ChevronRight className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                        </TableCell>
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>
            ) : (
              <p className="p-12 text-center text-sm text-muted-foreground">
                {status === 'ALL' ? 'No payroll runs yet.' : 'No payroll runs have this status.'}
              </p>
            )}
          </CardContent>
        </Card>
      </div>
    </PageState>
  )
}
