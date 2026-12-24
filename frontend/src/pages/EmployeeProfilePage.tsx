import { useState } from 'react'
import { Pencil } from 'lucide-react'
import { api, formatDate, formatNaira } from '@/api'
import { Can } from '@/auth/Can'
import { DetailList } from '@/components/DetailList'
import { PayBreakdown } from '@/components/PayBreakdown'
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
import { Card, CardContent, CardHeader, CardTitle } from '@/components/shadcn/card'
import { toast } from '@/components/shadcn/sonner'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/shadcn/table'
import { PageState } from '@/components/ui/PageState'
import { useLoad } from '@/hooks/useLoad'
import { labelFor, statusBadgeVariant } from '@/labels'
import { useRouter } from '@/navigation/router'

export function EmployeeProfilePage({ employeeId }: { employeeId: string }) {
  const { navigate } = useRouter()
  const [confirmOpen, setConfirmOpen] = useState(false)
  const employee = useLoad(async () => {
    const person = await api.employee(employeeId)
    const { salary, annualRent, payeEnabled, pensionEnabled, paymentFrequency } = person
    const pay = await api.payPreview({ salary, annualRent, payeEnabled, pensionEnabled, paymentFrequency })
    return { ...person, pay }
  }, [employeeId])
  const person = employee.data

  const deactivate = async () => {
    if (!person) return
    try {
      await api.deleteEmployee(person.id)
      toast.success(`${person.firstName} ${person.lastName} has been deactivated.`)
      navigate('employees', { replace: true })
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not deactivate employee')
    }
  }

  return (
    <PageState loading={employee.loading} error={employee.error} onRetry={employee.reload}>
      {person ? (
        <div className="grid gap-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 items-center gap-4">
              <span className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-secondary text-lg font-bold" aria-hidden="true">
                {person.firstName[0]}{person.lastName[0]}
              </span>
              <div className="min-w-0">
                <h2 className="flex flex-wrap items-center gap-2 text-2xl font-bold">
                  {person.firstName} {person.lastName}
                  {person.isActive ? null : <Badge variant="secondary">Deactivated</Badge>}
                </h2>
                <p className="text-sm text-muted-foreground">
                  {[person.position, person.department].filter(Boolean).join(', ') || 'No position added'}
                </p>
              </div>
            </div>
            <Can permission="employee.manage">
              <div className="flex gap-2">
                {person.isActive ? (
                  <Button variant="outline" onClick={() => setConfirmOpen(true)}>Deactivate</Button>
                ) : null}
                <Button onClick={() => navigate('employees', { page: `${person.id}/edit` })}>
                  <Pencil className="h-4 w-4" />
                  Edit
                </Button>
              </div>
            </Can>
          </div>

          <div className="grid items-start gap-6 lg:grid-cols-2">
            <div className="grid gap-6">
              <PayBreakdown pay={person.pay} />
              <Card>
                <CardHeader><CardTitle>Contact and records</CardTitle></CardHeader>
                <CardContent>
                  <DetailList
                    items={[
                      ['Email', person.email],
                      ['Phone', person.phone],
                      ['Tax ID', person.taxId],
                      ['Pension provider', person.pensionProvider],
                      ['Pension number', person.pensionPin],
                    ]}
                  />
                </CardContent>
              </Card>
            </div>
            <div className="grid gap-6">
              <Card>
                <CardHeader><CardTitle>Payment</CardTitle></CardHeader>
                <CardContent>
                  <DetailList
                    items={[
                      ['Paid', labelFor(person.paymentFrequency)],
                      ['Next payday', person.nextPaymentDate ? formatDate(person.nextPaymentDate) : ''],
                      ['Bank', person.bankName],
                      ['Account', `****${person.accountNumberLast4 || person.accountNumber?.slice(-4) || '****'}`],
                      ['Account name', person.accountName],
                    ]}
                  />
                </CardContent>
              </Card>
              <Card>
                <CardHeader><CardTitle>Recent payments</CardTitle></CardHeader>
                <CardContent>
                  {person.payrollEmployees?.length ? (
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Payday</TableHead>
                          <TableHead className="text-right">Take-home pay</TableHead>
                          <TableHead className="pl-8">Status</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {person.payrollEmployees.map((line) => (
                          <TableRow
                            key={line.id}
                            className="cursor-pointer"
                            onClick={() => navigate('payrolls', { page: line.payrollId })}
                          >
                            <TableCell>
                              <button
                                type="button"
                                className="font-semibold hover:underline"
                                onClick={(event) => {
                                  event.stopPropagation()
                                  navigate('payrolls', { page: line.payrollId })
                                }}
                              >
                                {formatDate(line.payroll.scheduledDate)}
                              </button>
                            </TableCell>
                            <TableCell className="text-right font-bold tabular-nums">{formatNaira(line.amount)}</TableCell>
                            <TableCell className="pl-8">
                              <Badge variant={statusBadgeVariant(line.status)}>{labelFor(line.status)}</Badge>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  ) : (
                    <p className="text-sm text-muted-foreground">No payments yet.</p>
                  )}
                </CardContent>
              </Card>
            </div>
          </div>

          <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Deactivate {person.firstName} {person.lastName}?</AlertDialogTitle>
                <AlertDialogDescription>They will be left out of new payroll runs. Past payments stay on record.</AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction onClick={() => void deactivate()}>Deactivate</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      ) : null}
    </PageState>
  )
}
