import { useAuth } from '@/auth/AuthContext'

/** The company's plan. The server makes the real check; this only decides what looks locked. */
export function usePlan() {
  const { user } = useAuth()
  const plan = user?.company?.plan ?? 'PLUS'
  return { plan, hasPlus: plan === 'PLUS' }
}
