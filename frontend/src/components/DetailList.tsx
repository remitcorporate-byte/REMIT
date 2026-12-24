import type { ReactNode } from 'react'

/** Label and value pairs, one per line. Empty values read as "Not added". */
export function DetailList({ items }: { items: Array<[label: string, value: ReactNode]> }) {
  return (
    <dl className="divide-y divide-border text-sm">
      {items.map(([label, value]) => (
        <div key={label} className="flex items-baseline justify-between gap-6 py-3 first:pt-0 last:pb-0">
          <dt className="shrink-0 text-muted-foreground">{label}</dt>
          <dd className="min-w-0 break-words text-right font-semibold text-foreground">
            {value || <span className="font-normal text-muted-foreground">Not added</span>}
          </dd>
        </div>
      ))}
    </dl>
  )
}
