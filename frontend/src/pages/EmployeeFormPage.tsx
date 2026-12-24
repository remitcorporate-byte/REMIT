import { FormEvent, useEffect, useState, type ReactNode } from 'react'
import { CheckCircle2 } from 'lucide-react'
import { api, formatDate, formatNaira, toDateTimeInput } from '@/api'
import { DetailList } from '@/components/DetailList'
import { PayBreakdown } from '@/components/PayBreakdown'
import { Button } from '@/components/shadcn/button'
import { Card, CardContent } from '@/components/shadcn/card'
import { Checkbox } from '@/components/shadcn/checkbox'
import { toast } from '@/components/shadcn/sonner'
import { PlusLocked } from '@/components/PlusLocked'
import { Steps } from '@/components/Steps'
import { Field } from '@/components/ui/Field'
import { Notice } from '@/components/ui/Notice'
import { PageState } from '@/components/ui/PageState'
import { useLoad } from '@/hooks/useLoad'
import { usePayPreview } from '@/hooks/usePayPreview'
import { usePlan } from '@/hooks/usePlan'
import { labelFor } from '@/labels'
import { useRouter } from '@/navigation/router'
import type { Employee } from '@/types'

const STEPS = ['Person', 'Pay', 'Bank account', 'Review']
const [PERSON, PAY, BANK, REVIEW] = [0, 1, 2, 3]
const PERIOD = { MONTHLY: 'month', BIWEEKLY: 'two weeks', WEEKLY: 'week' } as const
const LOCKED_DEDUCTIONS = [
  { title: 'Take PAYE tax', detail: 'Paymeo works out the tax and takes it from their pay.' },
  { title: 'Take pension', detail: '8% from the employee, plus 10% paid by the company.' },
]
const toKobo = (naira: string) => Math.round(Number(naira || 0) * 100)

export function EmployeeFormPage({ employeeId }: { employeeId?: string }) {
  const employee = useLoad(() => (employeeId ? api.employee(employeeId) : Promise.resolve(null)), [employeeId])
  return (
    <PageState loading={employee.loading} error={employee.error} onRetry={employee.reload}>
      <EmployeeForm employee={employee.data} />
    </PageState>
  )
}

/** Adding someone goes step by step; editing opens any part and saves from there. */
function EmployeeForm({ employee }: { employee: Employee | null }) {
  const { navigate, goBack } = useRouter()
  const banks = useLoad(api.banks)
  const { hasPlus } = usePlan()
  const showDeductions = hasPlus || Boolean(employee?.payeEnabled || employee?.pensionEnabled)
  const [step, setStep] = useState(PERSON)
  const [reached, setReached] = useState(PERSON)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [form, setForm] = useState({
    firstName: employee?.firstName || '',
    lastName: employee?.lastName || '',
    email: employee?.email || '',
    phone: employee?.phone || '',
    department: employee?.department || '',
    position: employee?.position || '',
    bankName: employee?.bankName || '',
    bankCode: employee?.bankCode || '',
    accountNumber: employee?.accountNumber || '',
    salary: employee ? String(employee.salary / 100) : '',
    paymentFrequency: employee?.paymentFrequency || ('MONTHLY' as Employee['paymentFrequency']),
    nextPaymentDate: employee?.nextPaymentDate ? toDateTimeInput(employee.nextPaymentDate) : '',
    // On Plus, new staff start with both on. People already here keep what was saved.
    payeEnabled: employee ? employee.payeEnabled : hasPlus,
    pensionEnabled: employee ? employee.pensionEnabled : hasPlus,
    annualRent: employee?.annualRent ? String(employee.annualRent / 100) : '',
    taxId: employee?.taxId || '',
    pensionProvider: employee?.pensionProvider || '',
    pensionPin: employee?.pensionPin || '',
  })
  const update = (patch: Partial<typeof form>) => setForm((current) => ({ ...current, ...patch }))
  const account = useAccountCheck(form.bankCode, form.accountNumber, employee)
  const { pay, payError } = usePayPreview({
    salary: toKobo(form.salary),
    annualRent: toKobo(form.annualRent),
    payeEnabled: form.payeEnabled,
    pensionEnabled: form.pensionEnabled,
    paymentFrequency: form.paymentFrequency,
  })
  const turningOn =
    employee && ((form.payeEnabled && !employee.payeEnabled) || (form.pensionEnabled && !employee.pensionEnabled))

  const openStep = (next: number) => {
    setError('')
    setStep(next)
    setReached((current) => Math.max(current, next))
    window.scrollTo(0, 0)
  }

  const save = async () => {
    setSaving(true)
    setError('')
    try {
      const payload = {
        ...form,
        salary: toKobo(form.salary),
        annualRent: toKobo(form.annualRent),
        nextPaymentDate: form.nextPaymentDate ? new Date(form.nextPaymentDate).toISOString() : undefined,
      }
      if (employee) {
        await api.updateEmployee(employee.id, payload)
        toast.success('Changes saved.')
        goBack()
      } else {
        const created = await api.createEmployee(payload)
        toast.success(`${form.firstName} ${form.lastName} has been added.`)
        navigate('employees', { page: created.id, replace: true })
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save this employee')
      setSaving(false)
    }
  }

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (step === BANK && !account.name) {
      setError('The bank has to confirm this account before you can continue.')
      return
    }
    if (!employee && step < REVIEW) return openStep(step + 1)
    // Editing saves from any part, so check the parts that are not on screen.
    if (!form.firstName.trim() || !form.lastName.trim() || !form.email.trim()) {
      openStep(PERSON)
      return setError('Add a first name, last name and email.')
    }
    if (!(toKobo(form.salary) > 0)) {
      openStep(PAY)
      return setError('Enter a salary.')
    }
    if (!account.name) {
      openStep(BANK)
      return setError('The bank has to confirm this account before you can save.')
    }
    void save()
  }

  const bankOptions = banks.data || []
  const savedBankMissing = form.bankCode && !bankOptions.some((bank) => bank.code === form.bankCode)

  return (
    <form className="grid max-w-5xl gap-6" onSubmit={submit}>
      <Steps
        steps={employee ? STEPS.slice(0, REVIEW) : STEPS}
        current={step}
        reachable={employee ? BANK : reached}
        onSelect={openStep}
        numbered={!employee}
      />

      {step === PERSON ? (
        <Panel title="Who are you adding?" editTitle="Personal details" editing={Boolean(employee)}>
          <div className="grid max-w-2xl gap-5 sm:grid-cols-2">
            <Field label="First name" value={form.firstName} onChange={(firstName) => update({ firstName })} required />
            <Field label="Last name" value={form.lastName} onChange={(lastName) => update({ lastName })} required />
            <Field label="Email" type="email" value={form.email} onChange={(email) => update({ email })} required />
            <Field label="Phone (optional)" type="tel" value={form.phone} onChange={(phone) => update({ phone })} />
            <Field label="Department (optional)" value={form.department} onChange={(department) => update({ department })} />
            <Field label="Position (optional)" value={form.position} onChange={(position) => update({ position })} />
          </div>
        </Panel>
      ) : null}

      {step === PAY ? (
        <Panel title="How much are they paid?" editTitle="Pay" editing={Boolean(employee)}>
          <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_22rem]">
            <div className="grid gap-5">
              <label className="field">
                <span className="field-label">Paid</span>
                <select
                  className="field-control"
                  value={form.paymentFrequency}
                  onChange={(event) => update({ paymentFrequency: event.target.value as Employee['paymentFrequency'] })}
                >
                  {(['MONTHLY', 'BIWEEKLY', 'WEEKLY'] as const).map((value) => (
                    <option key={value} value={value}>{labelFor(value)}</option>
                  ))}
                </select>
              </label>
              <Field
                label={`Salary before deductions, per ${PERIOD[form.paymentFrequency]} (₦)`}
                type="number"
                min="1"
                step="any"
                inputMode="decimal"
                value={form.salary}
                onChange={(salary) => update({ salary })}
                required
              />
              <Field
                label="Next payday (optional)"
                type="datetime-local"
                value={form.nextPaymentDate}
                onChange={(nextPaymentDate) => update({ nextPaymentDate })}
              />

              {showDeductions ? (
                <>
                  <Deduction
                    title="Take PAYE tax"
                    detail="Worked out on the yearly salary"
                    checked={form.payeEnabled}
                    onChange={(payeEnabled) => update({ payeEnabled })}
                  >
                    <Field label="Tax ID (optional)" value={form.taxId} onChange={(taxId) => update({ taxId })} autoComplete="off" />
                    <Field
                      label="Yearly rent, if they gave proof (₦)"
                      type="number"
                      min="0"
                      step="any"
                      inputMode="decimal"
                      value={form.annualRent}
                      onChange={(annualRent) => update({ annualRent })}
                    />
                  </Deduction>
                  <Deduction
                    title="Take pension"
                    detail="8% from the employee, plus 10% paid by the company"
                    checked={form.pensionEnabled}
                    onChange={(pensionEnabled) => update({ pensionEnabled })}
                  >
                    <Field label="Pension provider (optional)" value={form.pensionProvider} onChange={(pensionProvider) => update({ pensionProvider })} />
                    <Field label="Pension number (optional)" value={form.pensionPin} onChange={(pensionPin) => update({ pensionPin })} autoComplete="off" />
                  </Deduction>
                </>
              ) : (
                <PlusLocked features={LOCKED_DEDUCTIONS} inForm />
              )}
              {turningOn ? (
                <Notice tone="warning" title="This lowers what they receive">
                  Check that the salary above is the figure before deductions, not their take-home pay.
                </Notice>
              ) : null}
            </div>
            <div className="lg:sticky lg:top-6">
              {pay ? (
                <PayBreakdown pay={pay} />
              ) : payError ? (
                <Notice tone="danger" title="Could not work out the pay">{payError}</Notice>
              ) : (
                <p className="rounded-lg border border-dashed border-border p-6 text-sm text-muted-foreground">
                  Enter a salary to see their take-home pay{showDeductions ? ', tax and pension' : ''}.
                </p>
              )}
            </div>
          </div>
        </Panel>
      ) : null}

      {step === BANK ? (
        <Panel title="Where should their pay go?" editTitle="Bank account" editing={Boolean(employee)}>
          <div className="grid max-w-md gap-5">
            <label className="field">
              <span className="field-label">Bank</span>
              <select
                className="field-control"
                value={form.bankCode}
                required
                onChange={(event) => {
                  const bank = bankOptions.find((item) => item.code === event.target.value)
                  update({ bankCode: event.target.value, bankName: bank?.name || form.bankName })
                }}
              >
                <option value="" disabled>{banks.loading ? 'Loading banks...' : 'Choose a bank'}</option>
                {savedBankMissing ? <option value={form.bankCode}>{form.bankName}</option> : null}
                {bankOptions.map((bank) => (
                  <option key={bank.code} value={bank.code}>{bank.name}</option>
                ))}
              </select>
            </label>
            <Field
              label="Account number"
              inputMode="numeric"
              value={form.accountNumber}
              onChange={(value) => update({ accountNumber: value.replace(/\D/g, '').slice(0, 10) })}
              minLength={10}
              autoComplete="off"
              required
            />
            <div aria-live="polite">
              {account.name ? (
                <p className="flex items-center gap-3 rounded-lg border border-border bg-secondary/40 p-4 text-sm">
                  <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-500" aria-hidden="true" />
                  <span><span className="block text-muted-foreground">Account name</span><strong>{account.name}</strong></span>
                </p>
              ) : account.checking ? (
                <p className="text-sm text-muted-foreground">Checking with the bank...</p>
              ) : account.error ? (
                <div className="grid justify-items-start gap-3">
                  <Notice tone="danger" title="Account not confirmed">{account.error}</Notice>
                  <Button type="button" variant="outline" size="sm" onClick={account.retry}>Check again</Button>
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">The account name appears here once all 10 digits are in.</p>
              )}
            </div>
          </div>
        </Panel>
      ) : null}

      {step === REVIEW ? (
        <Panel title="Check everything before saving">
          <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_22rem]">
            <div className="grid gap-7">
              <Summary title="Person" onEdit={() => openStep(PERSON)}>
                <DetailList
                  items={[
                    ['Name', `${form.firstName} ${form.lastName}`],
                    ['Email', form.email],
                    ['Phone', form.phone],
                    ['Department', form.department],
                    ['Position', form.position],
                  ]}
                />
              </Summary>
              <Summary title="Pay" onEdit={() => openStep(PAY)}>
                <DetailList
                  items={[
                    ['Salary', `${formatNaira(toKobo(form.salary))} per ${PERIOD[form.paymentFrequency]}`],
                    ['Next payday', form.nextPaymentDate ? formatDate(new Date(form.nextPaymentDate).toISOString()) : ''],
                    ...(showDeductions
                      ? ([
                          ['PAYE tax', form.payeEnabled ? 'Taken from pay' : 'Off'],
                          ['Pension', form.pensionEnabled ? 'Taken from pay' : 'Off'],
                        ] as Array<[string, string]>)
                      : []),
                  ]}
                />
              </Summary>
              <Summary title="Bank account" onEdit={() => openStep(BANK)}>
                <DetailList items={[['Bank', form.bankName], ['Account number', form.accountNumber], ['Account name', account.name]]} />
              </Summary>
            </div>
            {pay ? <PayBreakdown pay={pay} /> : null}
          </div>
        </Panel>
      ) : null}

      {error ? <Notice tone="danger" title="Not saved yet">{error}</Notice> : null}

      <div className="flex items-center justify-between gap-3">
        {!employee && step > PERSON ? (
          <Button type="button" variant="outline" size="lg" onClick={() => openStep(step - 1)}>Back</Button>
        ) : (
          <Button type="button" variant="outline" size="lg" onClick={goBack}>Cancel</Button>
        )}
        <Button type="submit" size="lg" disabled={saving || (step === BANK && account.checking)}>
          {saving ? 'Saving...' : employee ? 'Save changes' : step === REVIEW ? 'Add employee' : 'Continue'}
        </Button>
      </div>
    </form>
  )
}

function Panel({ title, editTitle, editing = false, children }: { title: string; editTitle?: string; editing?: boolean; children: ReactNode }) {
  return (
    <Card>
      <CardContent className="grid gap-6 p-6 sm:p-8">
        <h2 className="text-xl font-bold">{editing ? editTitle : title}</h2>
        {children}
      </CardContent>
    </Card>
  )
}

function Summary({ title, onEdit, children }: { title: string; onEdit: () => void; children: ReactNode }) {
  return (
    <section>
      <div className="mb-3 flex items-center justify-between">
        <h3 className="font-bold">{title}</h3>
        <Button type="button" variant="ghost" size="sm" onClick={onEdit} aria-label={`Change ${title.toLowerCase()}`}>Change</Button>
      </div>
      {children}
    </section>
  )
}

function Deduction({ title, detail, checked, onChange, children }: {
  title: string
  detail: string
  checked: boolean
  onChange: (checked: boolean) => void
  children: ReactNode
}) {
  return (
    <div className="grid gap-4 rounded-lg border border-border p-4">
      <label className="flex cursor-pointer items-start gap-3 text-sm">
        <Checkbox className="mt-0.5" checked={checked} onCheckedChange={(value) => onChange(value === true)} />
        <span><strong className="block">{title}</strong><span className="text-muted-foreground">{detail}</span></span>
      </label>
      {checked ? <div className="grid items-end gap-4 sm:grid-cols-2">{children}</div> : null}
    </div>
  )
}

/** Confirms the account name with the bank as soon as the details are complete. */
function useAccountCheck(bankCode: string, accountNumber: string, employee: Employee | null) {
  const unchanged = Boolean(employee?.accountName) && employee?.bankCode === bankCode && employee?.accountNumber === accountNumber
  const [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState({ name: '', error: '', checking: false })

  useEffect(() => {
    if (unchanged || !bankCode || accountNumber.length !== 10) return setResult({ name: '', error: '', checking: false })
    let current = true
    setResult({ name: '', error: '', checking: true })
    const timer = setTimeout(() => {
      api
        .verifyBank({ bankCode, accountNumber })
        .then((account) => current && setResult({ name: account.account_name, error: '', checking: false }))
        .catch((err) => current && setResult({ name: '', error: err instanceof Error ? err.message : 'Could not check this account', checking: false }))
    }, 300)
    return () => {
      current = false
      clearTimeout(timer)
    }
  }, [bankCode, accountNumber, unchanged, attempt])

  return { ...result, name: unchanged ? employee?.accountName || '' : result.name, retry: () => setAttempt((value) => value + 1) }
}
