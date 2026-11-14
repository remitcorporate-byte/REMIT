export const PLATFORM_IDLE_WARNING_MS = 25 * 60 * 1000
export const PLATFORM_IDLE_LIMIT_MS = 30 * 60 * 1000

export function platformIdleState(lastActivityAt: number, now: number): 'active' | 'warning' | 'expired' {
  const elapsed = now - lastActivityAt
  if (elapsed >= PLATFORM_IDLE_LIMIT_MS) return 'expired'
  if (elapsed >= PLATFORM_IDLE_WARNING_MS) return 'warning'
  return 'active'
}
