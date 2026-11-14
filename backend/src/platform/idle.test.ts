import { describe, expect, it } from 'vitest'
import { platformIdleState, PLATFORM_IDLE_WARNING_MS, PLATFORM_IDLE_LIMIT_MS } from '../../../frontend/src/platform/idle'

describe('console idle state', () => {
  it('warns at 25 minutes and expires at 30 minutes', () => {
    const last = 1000
    expect(platformIdleState(last, last + PLATFORM_IDLE_WARNING_MS - 1)).toBe('active')
    expect(platformIdleState(last, last + PLATFORM_IDLE_WARNING_MS)).toBe('warning')
    expect(platformIdleState(last, last + PLATFORM_IDLE_LIMIT_MS - 1)).toBe('warning')
    expect(platformIdleState(last, last + PLATFORM_IDLE_LIMIT_MS)).toBe('expired')
  })
})
