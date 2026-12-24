import { Lock } from 'lucide-react'
import { useAuth } from '@/auth/AuthContext'
import { Button } from '@/components/shadcn/button'
import { Card, CardContent } from '@/components/shadcn/card'
import { useRouter } from '@/navigation/router'

/** Takes the place of the payroll form until the company has a plan. */
export function PlanNeeded() {
  const { user, can } = useAuth()
  const { navigate } = useRouter()
  const ended = user?.company?.planStatus === 'ENDED'
  return (
    <Card>
      <CardContent className="grid justify-items-center gap-4 p-12 text-center">
        <Lock className="h-8 w-8 text-muted-foreground" aria-hidden="true" />
        <h2 className="text-xl font-bold">{ended ? 'Your plan has ended' : 'Choose a plan to pay people'}</h2>
        {can('company.manage') ? (
          <>
            <p className="max-w-md text-muted-foreground">
              {ended ? 'Renew it to prepare payrolls again. Your records are safe.' : 'The price depends on how many employees you have. You can add them before you pay.'}
            </p>
            <Button type="button" size="lg" onClick={() => navigate('plan')}>{ended ? 'Renew your plan' : 'See plans'}</Button>
          </>
        ) : (
          <p className="max-w-md text-muted-foreground">Ask the company owner to {ended ? 'renew it' : 'choose one'} on the Plan page.</p>
        )}
      </CardContent>
    </Card>
  )
}
