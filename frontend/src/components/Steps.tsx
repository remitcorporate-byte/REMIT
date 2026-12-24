import { Check } from 'lucide-react'
import { cn } from '@/lib/utils'

/** Where you are in a multi-step page. Steps up to `reachable` can be opened directly. */
export function Steps({ steps, current, reachable, onSelect, numbered = true }: {
  steps: string[]
  current: number
  reachable: number
  onSelect: (index: number) => void
  numbered?: boolean
}) {
  return (
    <nav aria-label="Steps">
      <ol className="flex gap-3 overflow-x-auto overflow-y-hidden border-b border-border sm:gap-6">
        {steps.map((step, index) => {
          const active = index === current
          const done = numbered && index < current
          return (
            <li key={step} className="shrink-0">
              <button
                type="button"
                disabled={index > reachable}
                aria-current={active ? 'step' : undefined}
                onClick={() => onSelect(index)}
                className={cn(
                  'flex items-center gap-2 border-b-2 px-1 pb-3 pt-1 text-sm font-semibold transition-colors disabled:cursor-default',
                  active ? 'border-primary text-foreground' : 'border-transparent text-muted-foreground enabled:hover:text-foreground',
                )}
              >
                {numbered ? (
                  <span
                    className={cn(
                      'grid h-6 w-6 place-items-center rounded-full text-xs',
                      active || done ? 'bg-primary text-primary-foreground' : 'bg-secondary text-muted-foreground',
                    )}
                  >
                    {done ? <Check className="h-3.5 w-3.5" aria-label="Done" /> : index + 1}
                  </span>
                ) : null}
                <span className={numbered && !active ? 'sr-only sm:not-sr-only' : undefined}>{step}</span>
              </button>
            </li>
          )
        })}
      </ol>
    </nav>
  )
}
