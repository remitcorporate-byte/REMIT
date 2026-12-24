import { useAuth } from '@/auth/AuthContext'

/** What the company's plan allows. The server makes the real check; this only decides what looks locked. */
export function usePlan() {
  const { user } = useAuth()
  const { hasPlus = true, planStatus } = user?.company ?? {}
  return { hasPlus, canPay: planStatus !== 'UNPAID' && planStatus !== 'ENDED' }
}
