import { FormEvent, useMemo, useState } from 'react'
import { Search } from 'lucide-react'
import { api, formatDate, formatNaira, toDateTimeInput } from '@/api'
import { useAuth } from '@/auth/AuthContext'
import { DetailList } from '@/components/DetailList'
import { Badge } from '@/components/shadcn/badge'
import { Button } from '@/components/shadcn/button'
import { Card, CardContent } from '@/components/shadcn/card'
import { Checkbox } from '@/components/shadcn/checkbox'
import { toast } from '@/components/shadcn/sonner'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/shadcn/table'
import { PlanNeeded } from '@/components/PlanNeeded'
import { Steps } from '@/components/Steps'
import { Field } from '@/components/ui/Field'
import { Notice } from '@/components/ui/Notice'
import { PageState } from '@/components/ui/PageState'
import { useLoad } from '@/hooks/useLoad'
import { usePlan } from '@/hooks/usePlan'
import { labelFor } from '@/labels'
import { useRouter } from '@/navigation/router'
import type { Employee } from '@/types'

const STEPS = ['People', 'Payday', 'Review']
const [PEOPLE, PAYDAY, REVIEW] = [0, 1, 2]

/** Prepares a payroll run: who is paid, when, then a check of every amount. */
export function NewPayrollPage() {
  const { can } = useAuth()
  const { canPay } = usePlan()
  const { navigate, goBack } = useRouter()
  const employees = useLoad(() => api.employees(''))
  const wallet = useLoad(() => (can('wallet.read') ? api.wallet() : Promise.resolve(null)))
  const [step, setStep] = useState(PEOPLE)
  const [reached, setReached] = useState(PEOPLE)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [date, setDate] = useState(() => toDateTimeInput(Date.now() + 86_400_000))
  const [note, setNote] = useState('')
  const [saving, setSaving] = useState<'draft' | 'submit' | null>(null)
  const [error, setError] = useState('')

  const people = employees.data || []
  const chosen = people.filter((employee) => selected.has(employee.id))
  const pay = chosen.reduce((sum, employee) => sum + employee.pay.net, 0)
  const fee = chosen.reduce((sum, employee) => sum + employee.pay.serviceFee, 0)
  const total = pay + fee
  const available = wallet.data?.availableBalance

  const openStep = (next: number) => {
    setError('')
    setStep(next)
    setReached((current) => Math.max(current, next))
    window.scrollTo(0, 0)
  }

  const save = async (kind: 'draft' | 'submit') => {
    setSaving(kind)
    setError('')
    let draftId: string
    try {
      const draft = await api.createPayrollDraft({
        scheduledDate: new Date(date).toISOString(),
        employeeIds: chosen.map((employee) => employee.id),
        note: note.trim() || undefined,
      })
      draftId = draft.id
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create this payroll')
      setSaving(null)
      return
    }
    if (kind === 'draft') {
      toast.success('Payroll saved as a draft.')
    } else {
      try {
        await api.submitPayroll(draftId)
        toast.success('Payroll sent for approval.')
      } catch (err) {
        // The draft exists, so open it rather than leave a second one to be made here.
        toast.error(`Saved as a draft, but not sent: ${err instanceof Error ? err.message : 'try again from this page'}`)
      }
    }
    navigate('payrolls', { page: draftId, replace: true })
  }

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (step > PEOPLE && !(new Date(date).getTime() > Date.now())) {
      openStep(PAYDAY)
      return setError('Choose a payday in the future.')
    }
    if (step < REVIEW) return openStep(step + 1)
    void save(can('payroll.submit') ? 'submit' : 'draft')
  }

  return (
    <PageState loading={employees.loading} error={employees.error} onRetry={employees.reload}>
      {canPay ? (
        <form className="grid gap-6" onSubmit={submit}>
          <Steps steps={STEPS} current={step} reachable={chosen.length ? reached : PEOPLE} onSelect={openStep} />

          {step === PEOPLE ? <PeoplePicker people={people} selected={selected} onChange={setSelected} /> : null}

          {step === PAYDAY ? (
            <Card>
              <CardContent className="grid gap-6 p-6 sm:p-8">
                <h2 className="text-xl font-bold">When should they be paid?</h2>
                <div className="grid max-w-md gap-5">
                  <Field label="Payday" type="datetime-local" min={toDateTimeInput(Date.now())} value={date} onChange={setDate} required />
                  <Field label="Name for this payroll (optional)" value={note} onChange={setNote} />
                  <p className="text-sm text-muted-foreground">Salaries go out at this time, once the payroll has been approved.</p>
                </div>
              </CardContent>
            </Card>
          ) : null}

          {step === REVIEW ? (
            <>
              <div className="grid items-start gap-6 lg:grid-cols-2">
                <Card>
                  <CardContent className="p-6 sm:p-8">
                    <p className="text-sm text-muted-foreground">Total from wallet</p>
                    <p className="mb-6 mt-1 text-4xl font-extrabold tabular-nums">{formatNaira(total)}</p>
                    <DetailList items={[['Take-home pay', formatNaira(pay)], ...(fee > 0 ? [['Paymeo fee', formatNaira(fee)] as [string, string]] : [])]} />
                    {typeof available === 'number' ? (
                      <div className="mt-6">
                        {available >= total ? (
                          <Badge variant="success">Your wallet covers this</Badge>
                        ) : (
                          <Notice tone="warning" title={`Your wallet is ${formatNaira(total - available)} short`}>
                            You can still prepare this payroll. Add the money before it is approved.
                          </Notice>
                        )}
                      </div>
                    ) : null}
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="p-6 sm:p-8">
                    <DetailList
                      items={[
                        ['Payday', formatDate(new Date(date).toISOString())],
                        ['Name', note.trim()],
                        ['People', String(chosen.length)],
                        ['PAYE tax held back', formatNaira(chosen.reduce((sum, employee) => sum + employee.pay.paye, 0))],
                        ['Employee pension held back', formatNaira(chosen.reduce((sum, employee) => sum + employee.pay.employeePension, 0))],
                        ['Company pension to add', formatNaira(chosen.reduce((sum, employee) => sum + employee.pay.employerPension, 0))],
                      ]}
                    />
                  </CardContent>
                </Card>
              </div>
              <Card>
                <CardContent className="p-0">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="pl-6">Name</TableHead>
                        <TableHead className="hidden text-right md:table-cell">Salary</TableHead>
                        <TableHead className="hidden text-right md:table-cell">PAYE tax</TableHead>
                        <TableHead className="hidden text-right md:table-cell">Pension</TableHead>
                        <TableHead className="pr-6 text-right">Take-home pay</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {chosen.map((employee) => (
                        <TableRow key={employee.id}>
                          <TableCell className="py-4 pl-6 font-semibold">{employee.firstName} {employee.lastName}</TableCell>
                          <TableCell className="hidden text-right tabular-nums text-muted-foreground md:table-cell">{formatNaira(employee.pay.gross)}</TableCell>
                          <TableCell className="hidden text-right tabular-nums text-muted-foreground md:table-cell">{formatNaira(employee.pay.paye)}</TableCell>
                          <TableCell className="hidden text-right tabular-nums text-muted-foreground md:table-cell">{formatNaira(employee.pay.employeePension)}</TableCell>
                          <TableCell className="pr-6 text-right font-bold tabular-nums">{formatNaira(employee.pay.net)}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>
            </>
          ) : null}

          {error ? <Notice tone="danger" title="Check this first">{error}</Notice> : null}

          <div className="sticky bottom-0 z-10 -mx-1 flex items-center justify-between gap-2 border-t border-border bg-background px-1 py-4">
            {step === PEOPLE ? (
              <Button type="button" variant="outline" size="lg" className="max-sm:px-3" onClick={goBack}>Cancel</Button>
            ) : (
              <Button type="button" variant="outline" size="lg" className="max-sm:px-3" onClick={() => openStep(step - 1)}>Back</Button>
            )}
            <div className="flex items-center gap-2 sm:gap-3">
              {step < REVIEW ? (
                <p className="text-right text-xs text-muted-foreground sm:text-sm" aria-live="polite">
                  {chosen.length} {chosen.length === 1 ? 'person' : 'people'}
                  {chosen.length ? <>, <strong className="tabular-nums text-foreground">{formatNaira(total)}</strong>{fee > 0 ? ' with fee' : ''}</> : null}
                </p>
              ) : null}
              {step === REVIEW && can('payroll.submit') ? (
                <Button type="button" variant="outline" size="lg" className="max-sm:px-3" disabled={Boolean(saving)} onClick={() => void save('draft')}>
                  {saving === 'draft' ? 'Saving...' : 'Save as draft'}
                </Button>
              ) : null}
              <Button type="submit" size="lg" className="max-sm:px-3" disabled={!chosen.length || Boolean(saving)}>
                {step < REVIEW ? 'Continue' : saving === 'submit' ? 'Sending...' : can('payroll.submit') ? 'Send for approval' : 'Save as draft'}
              </Button>
            </div>
          </div>
        </form>
      ) : (
        <PlanNeeded />
      )}
    </PageState>
  )
}

function PeoplePicker({ people, selected, onChange }: {
  people: Employee[]
  selected: Set<string>
  onChange: (selected: Set<string>) => void
}) {
  const { navigate } = useRouter()
  const [search, setSearch] = useState('')
  const shown = useMemo(() => {
    const words = search.trim().toLowerCase()
    return people.filter((person) => `${person.firstName} ${person.lastName} ${person.email} ${person.department || ''}`.toLowerCase().includes(words))
  }, [people, search])
  const allShown = shown.length > 0 && shown.every((person) => selected.has(person.id))

  const set = (ids: string[], checked: boolean) => {
    const next = new Set(selected)
    ids.forEach((id) => (checked ? next.add(id) : next.delete(id)))
    onChange(next)
  }

  if (!people.length) {
    return (
      <Card>
        <CardContent className="grid justify-items-center gap-4 p-12 text-center">
          <p className="text-muted-foreground">There is nobody to pay yet. Add your first employee to begin.</p>
          <Button type="button" onClick={() => navigate('employees', { page: 'new' })}>Add employee</Button>
        </CardContent>
      </Card>
    )
  }

  return (
    <Card>
      <CardContent className="p-0">
        <div className="grid gap-4 p-6 sm:grid-cols-[1fr_20rem] sm:items-center">
          <h2 className="text-xl font-bold">Who are you paying?</h2>
          <label className="flex h-11 items-center gap-2 rounded-lg border border-input px-3">
            <Search size={18} className="shrink-0 text-muted-foreground" />
            <span className="sr-only">Search people</span>
            <input
              className="w-full min-w-0 bg-transparent text-sm outline-none"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              onKeyDown={(event) => event.key === 'Enter' && event.preventDefault()}
              placeholder="Search by name or department"
            />
          </label>
        </div>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-12 pl-6">
                <Checkbox
                  aria-label={search ? 'Select everyone shown' : 'Select everyone'}
                  checked={allShown}
                  onCheckedChange={(value) => set(shown.map((person) => person.id), value === true)}
                />
              </TableHead>
              <TableHead>Name</TableHead>
              <TableHead className="hidden md:table-cell">Department</TableHead>
              <TableHead className="hidden md:table-cell">Paid</TableHead>
              <TableHead className="pr-6 text-right">Take-home pay</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {shown.map((person) => {
              const checked = selected.has(person.id)
              const name = `${person.firstName} ${person.lastName}`
              return (
                <TableRow
                  key={person.id}
                  className="cursor-pointer"
                  data-state={checked ? 'selected' : undefined}
                  onClick={() => set([person.id], !checked)}
                >
                  <TableCell className="py-4 pl-6" onClick={(event) => event.stopPropagation()}>
                    <Checkbox aria-label={name} checked={checked} onCheckedChange={(value) => set([person.id], value === true)} />
                  </TableCell>
                  <TableCell className="font-semibold">{name}</TableCell>
                  <TableCell className="hidden text-muted-foreground md:table-cell">{person.department || 'Unassigned'}</TableCell>
                  <TableCell className="hidden text-muted-foreground md:table-cell">{labelFor(person.paymentFrequency)}</TableCell>
                  <TableCell className="pr-6 text-right font-bold tabular-nums">{formatNaira(person.pay.net)}</TableCell>
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
        {shown.length ? null : <p className="p-8 text-center text-sm text-muted-foreground">Nobody matches "{search}".</p>}
      </CardContent>
    </Card>
  )
}
