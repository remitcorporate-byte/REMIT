import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Check, ChevronRight, Menu, Minus, X } from 'lucide-react'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { ThemeToggle } from '../theme/ThemeContext'
import { animateSections } from './landing/motion'
import { ProductStage } from './landing/ProductStage'
import { chapters, naira, people, RUN_TOTAL, storyAt } from './landing/story'
import { LegalLinks } from '../legal/LegalLinks'
import './landing.css'

type AuthMode = 'login' | 'register'

const statement = 'Salaries are the one payment nobody forgives you for getting wrong. So every naira has a status, an owner, and a record.'

const roles = ['Owner', 'Admin', 'HR', 'Viewer']
const permissions: Array<[string, boolean[]]> = [
  ['Manage employees', [true, false, true, false]],
  ['Fund the wallet', [true, false, true, false]],
  ['Prepare payroll', [true, false, true, false]],
  ['Approve payroll', [true, true, false, false]],
  ['Decide who has access', [true, false, false, false]],
  ['View reports', [true, true, true, true]],
]

const audit = [
  ['Amaka prepared January payroll', '09:12'],
  ['Ibrahim approved the run', '09:40'],
  ['4 transfers confirmed', '09:43'],
]

const paystackSteps = [
  ['Money in', 'Your company funds its wallet on Paystack checkout, by card, bank transfer or USSD. Card details stay with Paystack.'],
  ['Accounts checked', 'Paystack looks up the name on each bank account, so you can see who you are about to pay.'],
  ['Salaries out', 'Every salary leaves as its own Paystack transfer, with a reference you can trace to its final status.'],
]

function Brand() {
  return <span className="lp-brand"><img src="/paymeo-mark.svg" alt="" width={28} height={28} />Paymeo</span>
}

/** Decorative photography: the text beside it carries the meaning. */
function Photo({ name, width, height, sizes }: { name: string; width: number; height: number; sizes: string }) {
  return <img src={`/landing/${name}.webp`} srcSet={`/landing/${name}-760.webp 760w, /landing/${name}.webp ${width}w`} sizes={sizes} width={width} height={height} alt="" loading="lazy" decoding="async" />
}

export function LandingPage({ onAuth }: { onAuth: (mode: AuthMode) => void }) {
  const root = useRef<HTMLDivElement>(null)
  const menuButton = useRef<HTMLButtonElement>(null)
  const [menuOpen, setMenuOpen] = useState(false)
  const [scrolled, setScrolled] = useState(false)

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  useEffect(() => {
    if (!menuOpen) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      setMenuOpen(false)
      menuButton.current?.focus()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [menuOpen])

  useLayoutEffect(() => {
    gsap.registerPlugin(ScrollTrigger)
    const element = root.current
    if (!element) return
    const media = gsap.matchMedia(element)

    // Without motion, or on screens too short to pin, the CSS shows every chapter stacked in its final state.
    media.add('(prefers-reduced-motion: no-preference) and (min-height: 600px)', () => {
      element.classList.add('has-motion')
      const find = <T extends HTMLElement = HTMLElement>(selector: string) => element.querySelector<T>(selector)!
      const findAll = (selector: string) => Array.from(element.querySelectorAll<HTMLElement>(selector))

      const restoreSections = animateSections(element)

      const nodes = {
        available: find('[data-available]'), reserved: find('[data-reserved]'), total: find('[data-total]'),
        status: find('[data-status]'), rail: find('[data-rail]'), approval: find('[data-approval]'),
        wallet: find('[data-wallet]'), joins: findAll('[data-joins]'),
        people: findAll('[data-person]'), marks: findAll('[data-person-status]'),
        digits: findAll('[data-digit]'), chapters: findAll('[data-chapter]'),
      }
      // Most scroll steps change only one or two things. Writing just those keeps each frame cheap.
      const written = new Map<HTMLElement, Record<string, string>>()
      const changed = (node: HTMLElement, key: string, value: string) => {
        const seen = written.get(node) ?? {}
        if (seen[key] === value) return false
        written.set(node, { ...seen, [key]: value })
        return true
      }
      const text = (node: HTMLElement, value: string) => { if (changed(node, 'text', value)) node.textContent = value }
      const style = (node: HTMLElement, key: 'opacity' | 'transform', value: string) => { if (changed(node, key, value)) node.style[key] = value }
      const toggle = (node: HTMLElement, name: string, on: boolean) => { if (changed(node, name, String(on))) node.classList.toggle(name, on) }

      const render = (progress: number) => {
        const state = storyAt(progress)
        text(nodes.available, naira(state.available))
        text(nodes.reserved, naira(state.reserved))
        text(nodes.total, naira(state.total))
        text(nodes.status, state.status)
        if (changed(nodes.status, 'tone', state.status)) nodes.status.dataset.tone = state.status
        style(nodes.rail, 'transform', `scaleY(${state.rail})`)
        const apart = 1 - state.run
        style(nodes.wallet, 'transform', `translateY(${apart * 150}%) scale(${1 + apart * 0.05})`)
        nodes.joins.forEach((node) => {
          style(node, 'opacity', String(state.run))
          style(node, 'transform', `translateY(${apart * 60}px)`)
        })
        style(nodes.approval, 'opacity', String(state.approval))
        style(nodes.approval, 'transform', `translate(-50%, -50%) scale(${0.96 + state.approval * 0.04})`)
        nodes.people.forEach((node, index) => {
          style(node, 'opacity', String(state.rows[index]))
          style(node, 'transform', `translateY(${(1 - state.rows[index]) * 18}px)`)
        })
        nodes.marks.forEach((node, index) => toggle(node, 'is-paid', state.paid[index]))
        nodes.digits.forEach((node, index) => style(node, 'opacity', index < state.digits ? '1' : '0'))
        nodes.chapters.forEach((node, index) => toggle(node, 'is-active', index === state.chapter))
      }
      render(0)
      const playhead = { value: 0 }
      gsap.to(playhead, {
        value: 1, ease: 'none', onUpdate: () => render(playhead.value),
        scrollTrigger: { trigger: '.lp-story', start: 'top top', end: 'bottom bottom', scrub: true },
      })

      return () => {
        element.classList.remove('has-motion')
        restoreSections()
        const final = storyAt(1)
        nodes.available.textContent = naira(final.available)
        nodes.reserved.textContent = naira(final.reserved)
        nodes.total.textContent = naira(final.total)
        nodes.status.textContent = final.status
        nodes.status.dataset.tone = final.status
        nodes.marks.forEach((node) => node.classList.add('is-paid'))
        ;[nodes.wallet, nodes.rail, nodes.approval, ...nodes.joins, ...nodes.people, ...nodes.digits].forEach((node) => node.removeAttribute('style'))
      }
    })

    // Web fonts change text height, which moves every trigger below it.
    let live = true
    void document.fonts?.ready.then(() => { if (live) ScrollTrigger.refresh() })
    return () => { live = false; media.revert() }
  }, [])

  // The photos are small. Fetch and decode them once the page has settled, so none is blank or stutters when it scrolls in.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      root.current?.querySelectorAll<HTMLImageElement>('img[loading="lazy"]').forEach((image) => {
        image.loading = 'eager'
        void image.decode().catch(() => undefined)
      })
    }, 1200)
    return () => window.clearTimeout(timer)
  }, [])

  const goTo = (id: string) => {
    setMenuOpen(false)
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    document.getElementById(id)?.scrollIntoView({ behavior: calm ? 'auto' : 'smooth' })
  }

  const links = [['product', 'Product'], ['how-it-works', 'How it works'], ['paystack', 'Paystack'], ['security', 'Security']]

  return (
    <div className="landing" ref={root}>
      <header className={`lp-nav${scrolled || menuOpen ? ' is-solid' : ''}`}>
        <div className="lp-nav-inner">
          <button className="lp-home" aria-label="Paymeo, back to top" onClick={() => goTo('product')}><Brand /></button>
          <nav aria-label="Main navigation">{links.map(([id, label]) => <button key={id} onClick={() => goTo(id)}>{label}</button>)}</nav>
          <div className="lp-nav-actions">
            <ThemeToggle variant="landing" />
            <button className="lp-signin" onClick={() => onAuth('login')}>Sign in</button>
            <button className="lp-pill is-small" onClick={() => onAuth('register')}>Get started</button>
            <button ref={menuButton} className="lp-menu" aria-label={menuOpen ? 'Close menu' : 'Open menu'} aria-expanded={menuOpen} aria-controls="lp-mobile-menu" onClick={() => setMenuOpen(!menuOpen)}>
              {menuOpen ? <X size={22} /> : <Menu size={22} />}
            </button>
          </div>
        </div>
        {menuOpen && (
          <nav id="lp-mobile-menu" className="lp-mobile" aria-label="Mobile navigation">
            {links.map(([id, label]) => <button key={id} onClick={() => goTo(id)}>{label}</button>)}
            <button onClick={() => onAuth('login')}>Sign in</button>
          </nav>
        )}
      </header>

      <main>
        <section className="lp-hero" id="product">
          <h1 aria-label="Payday, handled.">{['Payday,', 'handled.'].map((word) => <span key={word} aria-hidden="true"><span>{word}</span></span>)}</h1>
          <p>Fund the wallet, approve the run, and watch every salary land.</p>
          <div className="lp-actions">
            <button className="lp-pill" onClick={() => onAuth('register')}>Get started</button>
            <button className="lp-link" onClick={() => goTo('how-it-works')}>See how it works <ChevronRight size={18} /></button>
          </div>
          <button className="lp-paid-by" onClick={() => goTo('paystack')}>Payments run on <strong>Paystack</strong></button>
          <div className="lp-window-wrap" aria-hidden="true">
            <div className="lp-window">
              <aside><Brand />{['Home', 'Approvals', 'Money', 'People', 'Payroll', 'Activity'].map((item, index) => <span key={item} className={index === 0 ? 'is-active' : ''}>{item}</span>)}</aside>
              <div className="lp-window-main">
                <div className="lp-decision">
                  <div><small>Waiting for you</small><strong>{naira(RUN_TOTAL)}</strong><span>January payroll, 4 people, prepared by Amaka</span></div>
                  <b>Review</b>
                </div>
                <div className="lp-figures">
                  <div><small>Available</small><strong>{naira(8_450_000)}</strong></div>
                  <div><small>Reserved</small><strong>{naira(0)}</strong></div>
                  <div><small>Next payday</small><strong>25 January</strong></div>
                </div>
                <ul>{people.map((person) => <li key={person.name}><img src={person.photo} alt="" width={34} height={34} /><span>{person.name}</span><small>{person.role}</small><strong>{naira(person.amount)}</strong></li>)}</ul>
              </div>
            </div>
          </div>
        </section>

        <section className="lp-story" id="how-it-works" aria-label="How it works">
          <div className="lp-story-sticky">
            <div className="lp-chapters">
              {chapters.map((chapter, index) => (
                <article key={chapter.title} data-chapter className={index === 0 ? 'is-active' : ''}>
                  <h2>{chapter.title}</h2><p>{chapter.body}</p>
                </article>
              ))}
            </div>
            <ProductStage />
          </div>
        </section>

        <section className="lp-paystack" id="paystack">
          <div className="lp-paystack-art"><Photo name="paystack" width={1344} height={756} sizes="max(100vw, 178vh)" /></div>
          <div className="lp-paystack-copy">
            <h2 data-rise>Every naira moves{' '}<br />on Paystack.</h2>
            <p data-rise>Paymeo runs the payroll. Paystack collects the money and sends the salaries.</p>
          </div>
          <ol>{paystackSteps.map(([title, body]) => <li key={title}><i aria-hidden="true" /><h3>{title}</h3><p>{body}</p></li>)}</ol>
        </section>

        <section className="lp-statement">
          <div className="lp-statement-sticky">
            <div className="lp-statement-photo">
              <Photo name="team" width={1344} height={756} sizes="max(100vw, 178vh)" />
              <div className="lp-statement-shade" />
            </div>
            <p>{statement.split(' ').map((word, index) => <span key={index}>{word} </span>)}</p>
          </div>
        </section>

        <section className="lp-tiles" id="security">
          <h2 data-rise>Built for the careful part.</h2>
          <div className="lp-bento">
            <article>
              <div><h3>Approval takes a code.</h3><p>Releasing a run needs a one-time code sent to the approver's email. A password alone is not enough.</p></div>
              <div className="lp-code" aria-hidden="true">{['4', '0', '9', '2', '7', '1'].map((digit, index) => <span key={index}>{digit}</span>)}</div>
            </article>
            <article>
              <div><h3>Who did what, and when.</h3><p>Every decision leaves a line in the activity log.</p></div>
              <ul className="lp-audit" aria-hidden="true"><i className="lp-audit-line" />{audit.map(([text, time]) => <li key={text}><span>{text}</span><time>{time}</time></li>)}</ul>
            </article>
            <article className="lp-tile-image">
              <div><h3>Set aside means set aside.</h3><p>Approved payroll is reserved, so it cannot be promised twice.</p></div>
              <div className="lp-tile-photo"><Photo name="reserve" width={1152} height={864} sizes="(max-width: 860px) 100vw, 540px" /></div>
            </article>
            <article className="lp-tile-image is-warm">
              <div><h3>Failed is not lost.</h3><p>If a bank rejects a transfer, the money returns to your wallet with its own record.</p></div>
              <div className="lp-tile-photo"><Photo name="return" width={1152} height={864} sizes="(max-width: 860px) 100vw, 540px" /></div>
              <div className="lp-refund" aria-hidden="true"><strong>+{naira(650_000)}</strong><small>Returned to wallet</small></div>
            </article>
            <article className="lp-tile-phone">
              <div><h3>Approve from anywhere.</h3><p>The Paymeo mobile app puts the decision in your pocket. Check who is being paid, see that the wallet covers it, and release the run.</p></div>
              <div className="lp-phone" aria-hidden="true">
                <img src="/landing/phone.webp" alt="" loading="lazy" decoding="async" width={436} height={936} />
                <div className="lp-phone-screen">
                  <small>Waiting for you</small><strong>{naira(RUN_TOTAL)}</strong><span>January payroll, 4 people</span>
                  <ul>{people.map((person) => <li key={person.name}><img src={person.photo} alt="" width={28} height={28} />{person.name}<em>{naira(person.amount)}</em></li>)}</ul>
                  <b>Approve</b>
                  <div className="lp-phone-done"><Check size={34} strokeWidth={2.6} /><strong>Approved</strong><span>{naira(RUN_TOTAL)} set aside</span></div>
                </div>
              </div>
            </article>
          </div>
        </section>

        <section className="lp-roles">
          <h2 data-rise>Everyone sees only{' '}<br />what they should.</h2>
          <p data-rise>HR prepares the payroll. An admin approves it.</p>
          <div className="lp-table" tabIndex={0} role="region" aria-label="Permissions by role">
            <table>
              <thead><tr><th scope="col">Can they</th>{roles.map((role) => <th scope="col" key={role} data-role={role}>{role}</th>)}</tr></thead>
              <tbody>
                {permissions.map(([label, values]) => (
                  <tr key={label}><th scope="row">{label}</th>{values.map((allowed, index) => (
                    <td key={roles[index]} data-role={roles[index]}>{allowed ? <Check size={19} aria-hidden="true" /> : <Minus size={16} aria-hidden="true" />}<span className="lp-sr">{allowed ? 'Yes' : 'No'}</span></td>
                  ))}</tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="lp-close">
          <Photo name="closing" width={1344} height={756} sizes="max(100vw, 178vh)" />
          <div className="lp-close-copy">
            <h2>Make the next payday{' '}<br />the easy one.</h2>
            <div className="lp-actions">
              <button className="lp-pill" onClick={() => onAuth('register')}>Get started</button>
              <button className="lp-link" onClick={() => onAuth('login')}>Sign in <ChevronRight size={18} /></button>
            </div>
          </div>
        </section>
      </main>

      <footer className="lp-footer"><Brand /><p>Payroll for Nigerian companies. Payments are processed by Paystack.</p><LegalLinks className="lp-legal" /></footer>
    </div>
  )
}
