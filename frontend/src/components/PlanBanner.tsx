import { formatDate } from '@/api'
import { useAuth } from '@/auth/AuthContext'
import { Button } from '@/components/shadcn/button'
import { Notice } from '@/components/ui/Notice'
import { useRouter } from '@/navigation/router'

/** Shown on every page once a paid plan has run out, because it affects paying people. */
export function PlanBanner() {
  const { user, can } = useAuth()
  const { view, navigate } = useRouter()
  const { planStatus, planLocksOn } = user?.company ?? {}
  if (view === 'plan' || (planStatus !== 'GRACE' && planStatus !== 'ENDED') || !can('employee.read')) return null
  const locked = planStatus === 'ENDED'
  return (
    <div className="mb-6">
      <Notice tone="warning" title="Your Plus plan has ended">
        {locked
          ? 'Tax and pension are locked. You need to renew before you can pay anyone who has them.'
          : `Renew by ${formatDate(planLocksOn!)} to keep using tax and pension.`}
        {can('company.manage') ? (
          <Button type="button" size="sm" className="mt-3 flex" onClick={() => navigate('plan')}>Renew Plus</Button>
        ) : (
          ' Ask the company owner to renew it.'
        )}
      </Notice>
    </div>
  )
}
