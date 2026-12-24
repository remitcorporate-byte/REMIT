import { saveCookieChoice, useCookieChoice } from './cookieChoice'
import './legal.css'

/** Nigeria's 2025 data protection directive asks for this at the side or middle of the page, never the bottom. */
export function CookieNotice() {
  const choice = useCookieChoice()
  if (choice) return null
  return (
    <section className="cookie-notice" aria-labelledby="cookie-notice-title">
      <h2 id="cookie-notice-title">Cookies on Paymeo</h2>
      <p>We use one cookie to keep you signed in. With your permission, we also remember if you prefer light or dark mode. We don't use advertising or tracking cookies.</p>
      <div>
        <button type="button" onClick={() => saveCookieChoice('all')}>Accept</button>
        <button type="button" onClick={() => saveCookieChoice('necessary')}>Decline</button>
      </div>
      <a href="/cookies">Read the cookie policy</a>
    </section>
  )
}
