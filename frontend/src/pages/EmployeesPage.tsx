import { useEffect, useState } from 'react'
import { ChevronRight, Plus, Search } from 'lucide-react'
import { api, formatDate, formatNaira } from '@/api'
import { Can } from '@/auth/Can'
import { Button } from '@/components/shadcn/button'
import { Card, CardContent } from '@/components/shadcn/card'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/shadcn/table'
import { EmptyState } from '@/components/ui/EmptyState'
import { PageState } from '@/components/ui/PageState'
import { useLoad } from '@/hooks/useLoad'
import { useRouter } from '@/navigation/router'
import { EmployeeFormPage } from './EmployeeFormPage'
import { EmployeeProfilePage } from './EmployeeProfilePage'

/** The People section: the directory, one person, or the form for adding or editing them. */
export function EmployeesPage() {
  const { page } = useRouter()
  if (!page) return <Directory />
  if (page === 'new') return <EmployeeFormPage key="new" />
  const [id, action] = page.split('/')
  return action === 'edit' ? <EmployeeFormPage key={id} employeeId={id} /> : <EmployeeProfilePage key={id} employeeId={id} />
}

function Directory() {
  const { navigate } = useRouter()
  const [search, setSearch] = useState('')
  const [query, setQuery] = useState('')
  const employees = useLoad(() => api.employees(query), [query])
  const people = employees.data || []

  useEffect(() => {
    const timer = setTimeout(() => setQuery(search.trim()), 250)
    return () => clearTimeout(timer)
  }, [search])

  return (
    <PageState loading={employees.loading && !employees.data} error={employees.error} onRetry={employees.reload}>
      <div className="grid gap-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <label className="flex h-11 w-full items-center gap-2 rounded-lg border border-input bg-card px-3 sm:max-w-md">
            <Search size={18} className="shrink-0 text-muted-foreground" />
            <span className="sr-only">Search employees</span>
            <input
              className="w-full min-w-0 bg-transparent text-sm outline-none"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search by name or email"
            />
          </label>
          <Can permission="employee.manage">
            <Button size="lg" onClick={() => navigate('employees', { page: 'new' })}>
              <Plus className="h-4 w-4" />
              Add employee
            </Button>
          </Can>
        </div>

        <Card>
          <CardContent className="p-0">
            {people.length ? (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="pl-6">Name</TableHead>
                    <TableHead className="hidden md:table-cell">Department</TableHead>
                    <TableHead className="hidden text-right lg:table-cell">Salary</TableHead>
                    <TableHead className="text-right">Take-home pay</TableHead>
                    <TableHead className="hidden pl-8 md:table-cell">Next payday</TableHead>
                    <TableHead className="w-12 pr-6" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {people.map((employee) => {
                    const open = () => navigate('employees', { page: employee.id })
                    return (
                      <TableRow key={employee.id} className="cursor-pointer" onClick={open}>
                        <TableCell className="py-4 pl-6">
                          <button
                            type="button"
                            className="block text-left font-semibold hover:underline"
                            onClick={(event) => {
                              event.stopPropagation()
                              open()
                            }}
                          >
                            {employee.firstName} {employee.lastName}
                          </button>
                          <span className="block text-xs text-muted-foreground">{employee.position || employee.email}</span>
                        </TableCell>
                        <TableCell className="hidden md:table-cell">{employee.department || 'Unassigned'}</TableCell>
                        <TableCell className="hidden text-right tabular-nums text-muted-foreground lg:table-cell">
                          {formatNaira(employee.salary)}
                        </TableCell>
                        <TableCell className="text-right font-bold tabular-nums">{formatNaira(employee.pay.net)}</TableCell>
                        <TableCell className="hidden whitespace-nowrap pl-8 text-muted-foreground md:table-cell">
                          {employee.nextPaymentDate ? formatDate(employee.nextPaymentDate) : 'Not set'}
                        </TableCell>
                        <TableCell className="pr-6">
                          <ChevronRight className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                        </TableCell>
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>
            ) : (
              <div className="p-6">
                <EmptyState show text={query ? `Nobody matches "${query}".` : 'Add employees to unlock payroll scheduling.'} />
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </PageState>
  )
}
