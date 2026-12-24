import { useEffect, useState } from 'react'
import { Check, Clock } from 'lucide-react'
import { api, formatNaira } from '@/api'
import { useAuth } from '@/auth/AuthContext'
import { Badge } from '@/components/shadcn/badge'
import { Button } from '@/components/shadcn/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/shadcn/card'
import { toast } from '@/components/shadcn/sonner'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/shadcn/table'
import { Notice } from '@/components/ui/Notice'
import { PageState } from '@/components/ui/PageState'
import { useLoad } from '@/hooks/useLoad'
import { useRouter } from '@/navigation/router'
import { cn } from '@/lib/utils'
import type { CompanyPlan, Plan, PlanOffer } from '@/types'

const PLANS: Array<{ id: Plan; name: string; summary: string; features: string[]; soon?: string[] }> = [
  {
    id: 'STARTER',
    name: 'Starter',
    summary: 'Pay your people on time.',
    features: ['Employee records', 'Payroll with a second person approving', 'Salaries paid through Paystack', 'Payslips', 'A role for each person on your team'],
  },
  {
    id: 'PLUS',
    name: 'Plus',
    summary: 'Salaries, plus tax and pension.',
    features: ['Everything in Starter', 'PAYE tax worked out for each person', 'Pension worked out for each person', 'Tax and pension on payslips', 'Lists to send to the tax office and pension providers'],
    soon: ['Invoices in your own style', 'Monthly spending report', 'Year-end tax return', 'Pension certificate records'],
  },
]
const nameOf = (plan: Plan) => PLANS.find((item) => item.id === plan)!.name
const termName = (months: number) => (months === 1 ? '1 month' : months === 12 ? '1 year' : `${months} months`)
const dateOnly = (value: string) => new Date(value).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })

export function PlanPage() {
  const { user, setAuthenticatedUser } = useAuth()
  const { navigate } = useRouter()
  const [checking, setChecking] = useState(() => new URLSearchParams(window.location.search).get('planReference'))
  const [paymentError, setPaymentError] = useState('')
  const [busy, setBusy] = useState<Plan | null>(null)
  const [months, setMonths] = useState(1)
  const loaded = useLoad(api.plan)
  const data = loaded.data

  // Back from Paystack: confirm the payment, then show the new plan.
  useEffect(() => {
    if (!checking) return
    api
      .verifyPlanPayment(checking)
      .then((plan) => toast.success(`Payment received. You are on ${nameOf(plan.plan)}${plan.paidUntil ? ` until ${dateOnly(plan.paidUntil)}` : ''}.`))
      .catch((err) => setPaymentError(err instanceof Error ? err.message : 'Could not confirm the payment'))
      .finally(() => {
        window.history.replaceState(window.history.state, '', '/?view=plan')
        setChecking(null)
        loaded.reload()
      })
  }, [])

  // The rest of the app reads the plan from the signed-in user.
  useEffect(() => {
    if (data && user?.company && (user.company.plan !== data.plan || user.company.planStatus !== data.status || user.company.planLocksOn !== data.locksOn)) {
      setAuthenticatedUser({ ...user, company: { ...user.company, plan: data.plan, planStatus: data.status, planLocksOn: data.locksOn, hasPlus: data.hasPlus } })
    }
  }, [data, user, setAuthenticatedUser])

  const offer = data?.offers.find((item) => item.months === months)

  const pay = async (plan: Plan) => {
    if (!offer) return
    setBusy(plan)
    try {
      const { authorizationUrl } = await api.payForPlan({ plan, months, amount: offer[plan] })
      window.location.assign(authorizationUrl)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not open Paystack')
      setBusy(null)
      loaded.reload()
    }
  }

  return (
    <PageState loading={Boolean(checking) || (loaded.loading && !data)} error={loaded.error} onRetry={loaded.reload}>
      {data ? (
        <div className="grid max-w-5xl gap-6">
          {paymentError ? <Notice tone="warning" title="Payment not confirmed yet">{paymentError}</Notice> : null}
          <PlanSummary data={data} />

          {offer && data.status !== 'OPEN' ? (
            <fieldset>
              <legend className="mb-3 text-sm font-bold">How long do you want to pay for?</legend>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {data.offers.map((item) => (
                  <label
                    key={item.months}
                    className={cn(
                      'flex min-h-16 cursor-pointer flex-col justify-center rounded-lg border bg-card px-4 py-2 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring',
                      item.months === months ? 'border-primary ring-1 ring-primary' : 'border-border hover:border-primary/50',
                    )}
                  >
                    <input type="radio" name="months" className="sr-only" checked={item.months === months} onChange={() => setMonths(item.months)} />
                    <span className="font-bold">{termName(item.months)}</span>
                    {item.percent ? <span className="text-sm font-semibold text-emerald-600 dark:text-emerald-400">Save {item.percent}%</span> : null}
                  </label>
                ))}
              </div>
            </fieldset>
          ) : null}

          <div className="grid gap-6 md:grid-cols-2">
            {PLANS.map((plan) => {
              const current = data.plan === plan.id && data.status !== 'UNPAID'
              const saving = offer && data.tier ? data.tier[plan.id] * months - offer[plan.id] : 0
              return (
                <Card key={plan.id} className={current ? 'border-primary ring-1 ring-primary' : ''}>
                  <CardContent className="flex h-full flex-col gap-6 p-6 sm:p-8">
                    <div>
                      <div className="flex items-center justify-between gap-3">
                        <h2 className="text-xl font-bold">{plan.name}</h2>
                        {current ? <Badge variant="default">Your plan</Badge> : null}
                      </div>
                      <p className="mt-1 text-sm text-muted-foreground">{plan.summary}</p>
                      <p className="mt-5">
                        {offer ? (
                          <><strong className="text-4xl font-extrabold tabular-nums">{formatNaira(offer[plan.id])}</strong> <span className="text-sm text-muted-foreground">{months === 1 ? 'a month' : `for ${termName(months)}`}</span></>
                        ) : (
                          <strong className="text-2xl font-extrabold">Price agreed with you</strong>
                        )}
                      </p>
                      {saving > 0 ? <p className="mt-1 text-sm font-semibold text-emerald-600 dark:text-emerald-400">You save {formatNaira(saving)}</p> : null}
                      <p className="mt-1 text-sm text-muted-foreground">
                        For your {data.employees} {data.employees === 1 ? 'employee' : 'employees'}
                      </p>
                    </div>
                    <ul className="grid gap-3 text-sm">
                      {plan.features.map((feature) => (
                        <li key={feature} className="flex gap-3">
                          <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" aria-hidden="true" />{feature}
                        </li>
                      ))}
                    </ul>
                    {plan.soon ? (
                      <div>
                        <h3 className="text-sm font-bold">Coming soon</h3>
                        <ul className="mt-3 grid gap-3 text-sm text-muted-foreground">
                          {plan.soon.map((feature) => (
                            <li key={feature} className="flex gap-3">
                              <Clock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />{feature}
                            </li>
                          ))}
                        </ul>
                      </div>
                    ) : null}
                    <div className="mt-auto"><PlanAction plan={plan.id} data={data} offer={offer} busy={busy} onPay={pay} onSupport={() => navigate('support')} /></div>
                  </CardContent>
                </Card>
              )
            })}
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Prices by company size</CardTitle>
              <CardDescription>We use the number of active employees you have on the day you pay. Paying for several months at once keeps that price until they end.</CardDescription>
            </CardHeader>
            <CardContent className="p-0 pb-2">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="pl-6">Employees</TableHead>
                    <TableHead className="text-right">Starter a month</TableHead>
                    <TableHead className="pr-6 text-right">Plus a month</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.tiers.map((tier) => {
                    const yours = data.tier?.to === tier.to
                    return (
                      <TableRow key={tier.to} className={yours ? 'bg-primary/5 font-bold' : ''}>
                        <TableCell className="py-4 pl-6"><span className="flex flex-wrap items-center gap-x-3 gap-y-1">{tier.from} to {tier.to}{yours ? <Badge variant="default">You</Badge> : null}</span></TableCell>
                        <TableCell className="text-right tabular-nums">{formatNaira(tier.STARTER)}</TableCell>
                        <TableCell className="pr-6 text-right tabular-nums">{formatNaira(tier.PLUS)}</TableCell>
                      </TableRow>
                    )
                  })}
                  <TableRow className={data.tier ? '' : 'bg-primary/5 font-bold'}>
                    <TableCell className="py-4 pl-6"><span className="flex flex-wrap items-center gap-x-3 gap-y-1">Over {data.tiers[data.tiers.length - 1].to}{data.tier ? null : <Badge variant="default">You</Badge>}</span></TableCell>
                    <TableCell className="text-right">Agreed with you</TableCell>
                    <TableCell className="pr-6 text-right">Agreed with you</TableCell>
                  </TableRow>
                </TableBody>
              </Table>
            </CardContent>
          </Card>

          {data.payments.length ? (
            <Card>
              <CardHeader><CardTitle>Plan payments</CardTitle></CardHeader>
              <CardContent className="p-0 pb-2">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="pl-6">Paid</TableHead>
                      <TableHead>Plan</TableHead>
                      <TableHead>Covers</TableHead>
                      <TableHead className="pr-6 text-right">Amount</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.payments.map((payment) => (
                      <TableRow key={payment.id}>
                        <TableCell className="py-4 pl-6">{dateOnly(payment.paidAt)}</TableCell>
                        <TableCell>{nameOf(payment.plan)}, {termName(payment.months)}</TableCell>
                        <TableCell>{dateOnly(payment.periodStart)} to {dateOnly(payment.periodEnd)}</TableCell>
                        <TableCell className="pr-6 text-right font-bold tabular-nums">{formatNaira(payment.amount)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          ) : null}
        </div>
      ) : null}
    </PageState>
  )
}

/** Where the company stands today, in one line. */
function PlanSummary({ data }: { data: CompanyPlan }) {
  const name = nameOf(data.plan)
  const until = data.paidUntil ? dateOnly(data.paidUntil) : ''
  switch (data.status) {
    case 'UNPAID':
      return <Notice title="Choose a plan to start paying people">You can add employees first. Your price depends on how many you have.</Notice>
    case 'OPEN':
      return <Notice title="You are on Plus">Paymeo gave your company Plus with no end date, so there is nothing to pay.</Notice>
    case 'ACTIVE':
      return data.payments.length
        ? <Notice title={`${name} is paid until ${until}`}>It does not renew by itself. You can add more time whenever you like.</Notice>
        : <Notice title={`${name} is free until ${until}`}>After that, you need to pay for a plan to keep paying people. If you pay now, your time is added after the free days.</Notice>
    case 'GRACE':
      return <Notice tone="warning" title={`${name} ended on ${until}`}>Renew by {dateOnly(data.locksOn!)} to keep paying people.</Notice>
    case 'ENDED':
      return <Notice tone="warning" title={`${name} ended on ${until}`}>Pay for a plan to prepare payrolls again. Your records are safe.</Notice>
  }
}

function PlanAction({ plan, data, offer, busy, onPay, onSupport }: {
  plan: Plan
  data: CompanyPlan
  offer?: PlanOffer
  busy: Plan | null
  onPay: (plan: Plan) => void
  onSupport: () => void
}) {
  if (data.status === 'OPEN') return null
  if (!offer) return plan === 'PLUS' ? <Button size="lg" className="w-full" onClick={onSupport}>Talk to us about your price</Button> : null
  const renewing = data.plan === plan && (data.status === 'ACTIVE' || data.status === 'GRACE')
  const upgrading = plan === 'PLUS' && data.plan === 'STARTER' && data.status === 'ACTIVE'
  if (plan === 'STARTER' && data.plan === 'PLUS' && data.status === 'ACTIVE') {
    return <p className="text-sm text-muted-foreground">You can move to Starter when Plus ends on {dateOnly(data.paidUntil!)}.</p>
  }
  const action = renewing ? (data.status === 'ACTIVE' ? 'Add' : 'Renew for') : upgrading ? 'Move to Plus for' : `Get ${nameOf(plan)} for`
  const note = renewing
    ? 'This time is added to your current end date.'
    : upgrading && data.payments.some((payment) => payment.plan === 'STARTER')
      ? 'Plus starts today. Starter time you paid for and have not used becomes extra Plus time.'
      : 'Your plan starts as soon as you pay, and today becomes your billing date.'
  return (
    <div className="grid gap-3">
      <Button size="lg" variant={plan === 'PLUS' || renewing ? 'default' : 'outline'} disabled={busy !== null} onClick={() => onPay(plan)}>
        {busy === plan ? 'Opening Paystack...' : `${action} ${action === 'Add' ? `${termName(offer.months)} for ` : ''}${formatNaira(offer[plan])}`}
      </Button>
      <p className="text-xs text-muted-foreground">{note}</p>
    </div>
  )
}
