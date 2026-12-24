import { formatNairaExact } from '@/api'
import type { PayPreview } from '@/types'

const PERIOD_LABEL: Record<number, string> = { 12: 'month', 26: 'two weeks', 52: 'week' }

/** Where one salary goes: take-home pay, tax and pension, then how the year was worked out. */
export function PayBreakdown({ pay }: { pay: PayPreview }) {
  const period = PERIOD_LABEL[pay.annual.periods]
  const share = (amount: number) => `${(amount / pay.gross) * 100}%`
  return (
    <div className="grid gap-4 rounded-lg border border-border bg-secondary/40 p-4 text-sm">
      <div>
        <span className="text-xs font-semibold text-muted-foreground">Take-home pay per {period}</span>
        <strong className="block text-2xl font-extrabold tabular-nums text-foreground">{formatNairaExact(pay.net)}</strong>
      </div>
      <div className="flex h-2 gap-0.5 overflow-hidden rounded-full" aria-hidden="true">
        <span className="bg-primary" style={{ width: share(pay.net) }} />
        <span className="bg-amber-500" style={{ width: share(pay.paye) }} />
        <span className="bg-emerald-500" style={{ width: share(pay.employeePension) }} />
      </div>
      <dl className="grid gap-1.5">
        <Line label="Salary before deductions" value={pay.gross} />
        <Line dot="bg-amber-500" label="PAYE tax" value={-pay.paye} />
        <Line dot="bg-emerald-500" label="Employee pension (8%)" value={-pay.employeePension} />
        {pay.employerPension > 0 ? (
          <div className="mt-1 border-t border-border pt-2">
            <Line label="Company adds to pension (10%)" value={pay.employerPension} />
          </div>
        ) : null}
      </dl>
      {pay.annual.taxExempt && pay.paye === 0 ? (
        <p className="text-xs text-muted-foreground">At or below the national minimum wage, so no PAYE is due.</p>
      ) : null}
      <details>
        <summary className="cursor-pointer text-xs font-semibold text-primary">How the year is worked out</summary>
        <dl className="mt-2 grid gap-1.5">
          <Line label="Salary for the year" value={pay.annual.gross} />
          <Line label="Pension relief" value={-pay.annual.employeePension} />
          <Line label="Rent relief" value={-pay.annual.rentRelief} />
          <Line label="Taxable income" value={pay.annual.taxableIncome} />
          {pay.annual.bands
            .filter((band) => band.income > 0)
            .map((band) => (
              <Line key={band.rate} label={`${band.rate}% of ${formatNairaExact(band.income)}`} value={band.tax} />
            ))}
          <Line label="PAYE for the year" value={pay.annual.paye} />
        </dl>
      </details>
    </div>
  )
}

function Line({ label, value, dot }: { label: string; value: number; dot?: string }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <dt className="flex items-center gap-2 text-muted-foreground">
        {dot ? <span className={`h-2 w-2 shrink-0 rounded-full ${dot}`} aria-hidden="true" /> : null}
        {label}
      </dt>
      <dd className="whitespace-nowrap font-semibold tabular-nums text-foreground">{formatNairaExact(value || 0)}</dd>
    </div>
  )
}
