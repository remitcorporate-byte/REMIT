import { Lock } from 'lucide-react'
import { useAuth } from '@/auth/AuthContext'
import { Badge } from '@/components/shadcn/badge'
import { Button } from '@/components/shadcn/button'
import { useRouter } from '@/navigation/router'

/** Plus features shown to a Starter company: visible, but locked, with a way to get them. */
export function PlusLocked({ features, inForm = false }: {
  features: Array<{ title: string; detail: string }>
  /** Opens the plan in a new tab, so nothing typed on this page is lost. */
  inForm?: boolean
}) {
  const { can } = useAuth()
  const { navigate } = useRouter()
  return (
    <section className="grid gap-4 rounded-lg border border-dashed border-border bg-secondary/40 p-4" aria-label="Plus plan features">
      <ul className="grid gap-4">
        {features.map(({ title, detail }) => (
          <li key={title} className="flex items-start gap-3 text-sm">
            <Lock className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            <span className="min-w-0 flex-1">
              <strong className="block">{title}</strong>
              <span className="text-muted-foreground">{detail}</span>
            </span>
            <Badge variant="default">Plus</Badge>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4 text-sm">
        <p>You need the Plus plan to use {features.length > 1 ? 'these' : 'this'}.</p>
        {can('company.manage') ? (
          <Button type="button" size="sm" onClick={() => (inForm ? window.open('/?view=plan', '_blank', 'noopener') : navigate('plan'))}>See the Plus plan</Button>
        ) : (
          <p className="text-muted-foreground">Ask the company owner to move to Plus.</p>
        )}
      </div>
    </section>
  )
}
