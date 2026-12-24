import { useEffect, useState } from 'react'

/** 'all' also lets us remember light or dark mode. 'necessary' keeps only what sign-in needs. */
export type CookieChoice = 'all' | 'necessary'

export const THEME_KEY = 'paymeo-theme'
const CHOICE_KEY = 'paymeo-cookie-choice'
const CHANGED = 'paymeo:cookie-choice'

export function readCookieChoice(): CookieChoice | null {
  try {
    const stored = window.localStorage.getItem(CHOICE_KEY)
    return stored === 'all' || stored === 'necessary' ? stored : null
  } catch {
    return null
  }
}

export function saveCookieChoice(choice: CookieChoice) {
  try {
    window.localStorage.setItem(CHOICE_KEY, choice)
    if (choice === 'necessary') window.localStorage.removeItem(THEME_KEY)
  } catch {
    // Storage is blocked, so nothing optional can be saved either.
  }
  window.dispatchEvent(new CustomEvent<CookieChoice>(CHANGED, { detail: choice }))
}

export function useCookieChoice() {
  const [choice, setChoice] = useState(readCookieChoice)
  useEffect(() => {
    const onChange = (event: Event) => setChoice((event as CustomEvent<CookieChoice>).detail)
    window.addEventListener(CHANGED, onChange)
    return () => window.removeEventListener(CHANGED, onChange)
  }, [])
  return choice
}
