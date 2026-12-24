import { useEffect } from 'react'
import { ArrowLeft } from 'lucide-react'
import { ThemeToggle } from '../theme/ThemeContext'
import { saveCookieChoice, useCookieChoice } from './cookieChoice'
import { EFFECTIVE_DATE, legalDocuments, type LegalPath } from './documents'
import { LegalLinks } from './LegalLinks'
import '../pages/landing.css'
import './legal.css'

const anchor = (title: string) => title.toLowerCase().replace(/[^a-z]+/g, '-')

function CookieSettings() {
  const choice = useCookieChoice()
  return (
    <section className="legal-choice" aria-labelledby="your-choice">
      <h2 id="your-choice">Your choice</h2>
      <p role="status">{choice === 'all' ? 'You accepted. We remember light or dark mode on this device.' : choice === 'necessary' ? 'You declined. We save only what is needed for sign-in and this choice.' : 'You haven’t chosen yet. We save only what is needed.'}</p>
      <div>
        <button type="button" aria-pressed={choice === 'all'} onClick={() => saveCookieChoice('all')}>Accept</button>
        <button type="button" aria-pressed={choice === 'necessary'} onClick={() => saveCookieChoice('necessary')}>Decline</button>
      </div>
    </section>
  )
}

export function LegalPage({ path }: { path: LegalPath }) {
  const { title, intro, sections } = legalDocuments[path]

  useEffect(() => {
    document.title = `${title} | Paymeo`
    // The page is drawn after the browser has already looked for the #section in the address.
    if (window.location.hash) document.getElementById(window.location.hash.slice(1))?.scrollIntoView()
  }, [title])

  return (
    <div className="landing legal">
      <header className="legal-top">
        <a className="lp-brand" href="/"><img src="/paymeo-mark.svg" alt="" width={28} height={28} />Paymeo</a>
        <div><a className="legal-home" href="/"><ArrowLeft size={17} aria-hidden="true" /> Home</a><ThemeToggle variant="landing" /></div>
      </header>
      <main>
        <div className="legal-head">
          <h1>{title}</h1>
          <p>{intro}</p>
          <small>In effect from {EFFECTIVE_DATE}</small>
        </div>
        <nav className="legal-contents" aria-label="On this page">
          <ol>{sections.map((section) => <li key={section.title}><a href={`#${anchor(section.title)}`}>{section.title}</a></li>)}</ol>
        </nav>
        <article>
          {path === '/cookies' && <CookieSettings />}
          {sections.map((section) => (
            <section key={section.title} id={anchor(section.title)}>
              <h2>{section.title}</h2>
              {section.body}
            </section>
          ))}
        </article>
      </main>
      <footer className="lp-footer"><p>Paymeo is run by Apex Ledger Concept.</p><LegalLinks className="lp-legal" /></footer>
    </div>
  )
}
