import { useEffect, useState } from 'react'
import { api } from '@/api'
import type { PayPreview, PaySettings } from '@/types'

/** Asks the server, so the preview always matches what payroll will pay. */
export function usePayPreview({ salary, annualRent, payeEnabled, pensionEnabled, paymentFrequency }: PaySettings) {
  const [state, setState] = useState<{ pay: PayPreview | null; payError: string }>({ pay: null, payError: '' })
  useEffect(() => {
    if (!(salary > 0)) return setState({ pay: null, payError: '' })
    let current = true
    const timer = setTimeout(() => {
      api
        .payPreview({ salary, annualRent, payeEnabled, pensionEnabled, paymentFrequency })
        .then((pay) => current && setState({ pay, payError: '' }))
        .catch((err) => current && setState({ pay: null, payError: err instanceof Error ? err.message : 'Try again shortly.' }))
    }, 300)
    return () => {
      current = false
      clearTimeout(timer)
    }
  }, [salary, annualRent, payeEnabled, pensionEnabled, paymentFrequency])
  return state
}
