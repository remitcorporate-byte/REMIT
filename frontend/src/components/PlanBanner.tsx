import { formatDate } from '@/api'
import { useAuth } from '@/auth/AuthContext'
import { Button } from '@/components/shadcn/button'
import { Notice } from '@/components/ui/Notice'
import { useRouter } from '@/navigation/router'

/** Shown on every page while the plan needs attention, because it affects paying people. */
export function PlanBanner() {
  const { user, can } = useAuth()
  const { view, page, navigate } = useRouter()
  const { planStatus, planLocksOn } = user?.company ?? {}
  const needsPlan = planStatus === 'UNPAID' || planStatus === 'ENDED'
  if (view === 'plan' || (!needsPlan && planStatus !== 'GRACE') || !can('employee.read')) return null
  // This page already asks for a plan.
  if (needsPlan && view === 'payrolls' && page === 'new') return null
  const text = {
    UNPAID: ['Choose a plan to start paying people', 'You can set up your company and add employees first.', 'See plans'],
    GRACE: ['Your plan has ended', `Renew by ${formatDate(planLocksOn!)} to keep paying people.`, 'Renew your plan'],
    ENDED: ['Your plan has ended', 'You need to renew before you can prepare a payroll.', 'Renew your plan'],
  }[planStatus as 'UNPAID' | 'GRACE' | 'ENDED']
  return (
    <div className="mb-6">
      <Notice tone={planStatus === 'UNPAID' ? 'info' : 'warning'} title={text[0]}>
        {text[1]}
        {can('company.manage') ? (
          <Button type="button" size="sm" className="mt-3 flex" onClick={() => navigate('plan')}>{text[2]}</Button>
        ) : (
          ' Ask the company owner to do this.'
        )}
      </Notice>
    </div>
  )
}
