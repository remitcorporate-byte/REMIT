import type { ReactNode } from 'react'
import { AlertTriangle, CheckCircle2 } from 'lucide-react'
import { clsx } from 'clsx'

const TONES = {
  info: 'border-mint-200 bg-mint-50 text-mint-700',
  warning: 'border-amber-300 bg-amber-50 text-amber-900',
  danger: 'border-red-200 bg-red-50 text-red-800',
}

export function Notice({ title, children, tone = 'info' }: {
  title: string
  children: ReactNode
  tone?: 'info' | 'warning' | 'danger'
}) {
  const Icon = tone === 'info' ? CheckCircle2 : AlertTriangle

  return (
    <div className={clsx('flex gap-3 rounded-lg border p-3 text-sm', TONES[tone])}>
      <Icon size={18} />
      <div>
        <strong>{title}</strong>
        <p className="mt-1">{children}</p>
      </div>
    </div>
  )
}
