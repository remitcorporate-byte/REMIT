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
import type { CompanyPlan, Plan } from '@/types'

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
const DAY = 24 * 60 * 60 * 1000
const dateOnly = (value: string) => new Date(value).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })

export function PlanPage() {
  const { user, setAuthenticatedUser } = useAuth()
  const { navigate } = useRouter()
  const [checking, setChecking] = useState(() => new URLSearchParams(window.location.search).get('planReference'))
  const [paymentError, setPaymentError] = useState('')
  const [busy, setBusy] = useState(false)
  const loaded = useLoad(api.plan)
  const data = loaded.data

  // Back from Paystack: confirm the payment, then show the new plan.
  useEffect(() => {
    if (!checking) return
    api
      .verifyPlanPayment(checking)
      .then((plan) => toast.success(`Payment received. You are on Plus until ${dateOnly(plan.paidUntil!)}.`))
      .catch((err) => setPaymentError(err instanceof Error ? err.message : 'Could not confirm the payment'))
      .finally(() => {
        window.history.replaceState(window.history.state, '', '/?view=plan')
        setChecking(null)
        loaded.reload()
      })
  }, [])

  // The rest of the app reads the plan from the signed-in user.
  useEffect(() => {
    if (data && user?.company && (user.company.planStatus !== data.status || user.company.planLocksOn !== data.locksOn)) {
      setAuthenticatedUser({ ...user, company: { ...user.company, plan: data.plan, planStatus: data.status, planLocksOn: data.locksOn } })
    }
  }, [data, user, setAuthenticatedUser])

  const pay = async () => {
    setBusy(true)
    try {
      const { authorizationUrl } = await api.payForPlus()
      window.location.assign(authorizationUrl)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not open Paystack')
      setBusy(false)
    }
  }

  const renewable = data && (data.status === 'GRACE' || data.status === 'ENDED' || (data.status === 'ACTIVE' && new Date(data.paidUntil!).getTime() - Date.now() < 7 * DAY))
  const plusNote = (plan: CompanyPlan) => {
    if (plan.status === 'ACTIVE') return `Paid until ${dateOnly(plan.paidUntil!)}`
    if (plan.status === 'GRACE') return `Ended on ${dateOnly(plan.paidUntil!)}. Renew by ${dateOnly(plan.locksOn!)}.`
    if (plan.status === 'ENDED') return `Ended on ${dateOnly(plan.paidUntil!)}`
    return ''
  }

  const price = (plan: Plan) => (data?.tier ? formatNaira(data.tier[plan]) : null)

  return (
    <PageState loading={Boolean(checking) || (loaded.loading && !data)} error={loaded.error} onRetry={loaded.reload}>
      {data ? (
        <div className="grid max-w-5xl gap-6">
          {paymentError ? <Notice tone="warning" title="Payment not confirmed yet">{paymentError}</Notice> : null}
          <Notice title="Starter is free for now">
            We will tell you before you have to pay for it. Plus is paid one month at a time.
          </Notice>

          <div className="grid gap-6 md:grid-cols-2">
            {PLANS.map((plan) => {
              const current = data.plan === plan.id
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
                        {price(plan.id) ? (
                          <><strong className="text-4xl font-extrabold tabular-nums">{price(plan.id)}</strong> <span className="text-sm text-muted-foreground">a month</span></>
                        ) : (
                          <strong className="text-2xl font-extrabold">Price agreed with you</strong>
                        )}
                      </p>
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
                    {plan.id === 'PLUS' && data.status !== 'OPEN' ? (
                      <div className="mt-auto grid gap-3">
                        {plusNote(data) ? <p className="text-sm font-semibold">{plusNote(data)}</p> : null}
                        {!data.tier ? (
                          <Button size="lg" onClick={() => navigate('support')}>Talk to us about your price</Button>
                        ) : data.status === 'STARTER' || renewable ? (
                          <>
                            <Button size="lg" disabled={busy} onClick={() => void pay()}>
                              {busy ? 'Opening Paystack...' : `${data.status === 'STARTER' ? 'Get Plus' : 'Renew Plus'} for ${price('PLUS')}`}
                            </Button>
                            <p className="text-xs text-muted-foreground">
                              Pay with Paystack. {data.status === 'STARTER' || data.status === 'ENDED' ? 'Plus turns on straight away and your month starts today.' : 'We add a month to your current end date.'}
                            </p>
                          </>
                        ) : null}
                      </div>
                    ) : null}
                  </CardContent>
                </Card>
              )
            })}
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Prices by company size</CardTitle>
              <CardDescription>We use the number of active employees you have on the day you pay.</CardDescription>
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

          {data.payments?.length ? (
            <Card>
              <CardHeader><CardTitle>Plan payments</CardTitle></CardHeader>
              <CardContent className="p-0 pb-2">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="pl-6">Paid</TableHead>
                      <TableHead>Covers</TableHead>
                      <TableHead className="pr-6 text-right">Amount</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.payments.map((payment) => (
                      <TableRow key={payment.id}>
                        <TableCell className="py-4 pl-6">{dateOnly(payment.paidAt)}</TableCell>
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
