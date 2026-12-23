import gsap from 'gsap'
import { naira } from './story'

/**
 * Entrances and scroll scenes for every section except the payroll story, which
 * LandingPage renders from storyAt(). Call inside a gsap.matchMedia handler so
 * leaving it reverts everything here.
 */
export function animateSections(element: HTMLElement) {
  const all = (selector: string) => Array.from(element.querySelectorAll<HTMLElement>(selector))
  const enter = (trigger: string, start = 'top 72%') => ({ trigger, start, once: true })

  // Hero: the headline rises out of its own line, then the product fills itself in.
  gsap.timeline({ defaults: { ease: 'power4.out' } })
    .from('.lp-hero h1 span > span', { yPercent: 110, duration: 1.1, stagger: 0.09 })
    .from('.lp-hero > p, .lp-hero > .lp-actions, .lp-hero > .lp-paid-by', { y: 24, opacity: 0, duration: 0.9, stagger: 0.1 }, 0.35)
    .from('.lp-window-wrap', { y: 90, opacity: 0, duration: 1.3 }, 0.45)
    .from('.lp-decision, .lp-figures > div, .lp-window li', { y: 18, opacity: 0, duration: 0.7, stagger: 0.06 }, 0.8)
    .from('.lp-decision > b', { scale: 0.6, opacity: 0, duration: 0.6, ease: 'back.out(2)' }, 1.5)

  gsap.fromTo('.lp-window', { rotateX: 14, scale: 0.92 }, {
    rotateX: 0, scale: 1, ease: 'none',
    scrollTrigger: { trigger: '.lp-window-wrap', start: 'top 85%', end: 'top 12%', scrub: 0.4 },
  })

  // Paystack: the camera tracks along the channel, then each step draws its line in the order money moves.
  gsap.fromTo('.lp-paystack-art img', { scale: 1.3, xPercent: 7 }, {
    scale: 1.06, xPercent: -2, ease: 'none', scrollTrigger: { trigger: '.lp-paystack', start: 'top bottom', end: 'bottom top', scrub: 0.5 },
  })
  gsap.timeline({ scrollTrigger: enter('.lp-paystack ol', 'top 88%') })
    .from('.lp-paystack li i', { scaleX: 0, duration: 0.8, stagger: 0.4, ease: 'power2.inOut' })
    .from('.lp-paystack li h3, .lp-paystack li p', { y: 22, opacity: 0, duration: 0.7, stagger: 0.2, ease: 'power3.out' }, 0.25)

  // Statement: a framed photograph opens to fill the screen, then the words arrive over it.
  gsap.timeline({
    defaults: { ease: 'none' },
    scrollTrigger: { trigger: '.lp-statement', start: 'top 60%', end: 'bottom bottom', scrub: 0.4 },
  })
    .fromTo('.lp-statement-photo', { clipPath: 'inset(16% 14% 16% 14% round 36px)' }, { clipPath: 'inset(0% 0% 0% 0% round 0px)', duration: 0.5 }, 0)
    .fromTo('.lp-statement-photo img', { scale: 1.25 }, { scale: 1, duration: 1 }, 0)
    .fromTo('.lp-statement-shade', { opacity: 0 }, { opacity: 1, duration: 0.2 }, 0.42)
    .fromTo('.lp-statement p > span', { opacity: 0 }, { opacity: 1, duration: 0.05, stagger: { amount: 0.32 } }, 0.52)
    .to({}, { duration: 0.1 })

  // Tiles: each one acts out its own sentence.
  gsap.from('.lp-bento article', {
    y: 70, opacity: 0, scale: 0.97, duration: 1, stagger: 0.09, ease: 'power3.out', scrollTrigger: enter('.lp-bento', 'top 82%'),
  })
  gsap.from('.lp-code span', {
    rotateX: -95, y: 26, opacity: 0, duration: 0.7, stagger: 0.13, ease: 'back.out(1.6)', transformPerspective: 700, scrollTrigger: enter('.lp-code', 'top 88%'),
  })
  all('.lp-tile-photo img').forEach((image) => {
    gsap.fromTo(image, { yPercent: -7, scale: 1.18 }, {
      yPercent: 7, scale: 1.04, ease: 'none',
      scrollTrigger: { trigger: image.parentElement!, start: 'top bottom', end: 'bottom top', scrub: 0.5 },
    })
  })
  const refund = element.querySelector<HTMLElement>('[data-refund]')
  if (refund) {
    const amount = { value: 0 }
    gsap.to(amount, {
      value: 650_000, duration: 1.4, ease: 'power3.out', scrollTrigger: enter('.lp-refund', 'top 85%'),
      onUpdate: () => { refund.textContent = `+${naira(amount.value)}` },
    })
  }
  gsap.timeline({ scrollTrigger: enter('.lp-audit', 'top 88%') })
    .from('.lp-audit-line', { scaleY: 0, duration: 1.2, ease: 'power2.inOut' })
    .from('.lp-audit li', { x: 34, opacity: 0, duration: 0.6, stagger: 0.32, ease: 'power3.out' }, 0.1)
  gsap.timeline({ scrollTrigger: enter('.lp-phone', 'top 70%') })
    .from('.lp-phone', { y: 150, duration: 1.2, ease: 'power3.out' })
    .to('.lp-phone b', { scale: 0.92, duration: 0.14, yoyo: true, repeat: 1, ease: 'power1.inOut' }, '+=0.35')
    .fromTo('.lp-phone-done', { opacity: 0 }, { opacity: 1, duration: 0.35 })
    .from('.lp-phone-done svg', { scale: 0.3, duration: 0.6, ease: 'back.out(2.4)' }, '<')

  // Roles: rows rule themselves in, ticks draw, then the two people in the sentence light up in turn.
  gsap.timeline({ scrollTrigger: enter('.lp-table', 'top 78%') })
    .from('.lp-roles tbody tr', { opacity: 0, y: 22, duration: 0.6, stagger: 0.08, ease: 'power3.out' })
    .from('.lp-roles .lucide-check path', { strokeDasharray: 24, strokeDashoffset: 24, duration: 0.5, stagger: 0.04, ease: 'power2.out' }, 0.3)
  const cells = all('[data-role]')
  const light = (role: string) => cells.forEach((cell) => cell.classList.toggle('is-lit', cell.dataset.role === role))
  gsap.to({}, {
    scrollTrigger: {
      trigger: '.lp-table', start: 'top 55%', end: 'bottom 45%',
      onUpdate: (self) => light(self.progress < 0.5 ? 'HR' : 'Admin'),
      onLeave: () => light(''), onLeaveBack: () => light(''),
    },
  })

  // Close: the camera settles as the last line comes forward.
  gsap.fromTo('.lp-close > img', { scale: 1.35, yPercent: -6 }, {
    scale: 1.02, yPercent: 0, ease: 'none', scrollTrigger: { trigger: '.lp-close', start: 'top bottom', end: 'bottom bottom', scrub: 0.5 },
  })
  gsap.fromTo('.lp-close-copy', { scale: 0.82, opacity: 0, y: 60 }, {
    scale: 1, opacity: 1, y: 0, ease: 'none', scrollTrigger: { trigger: '.lp-close', start: 'top 55%', end: 'bottom 98%', scrub: 0.4 },
  })

  all('[data-rise]').forEach((node) => {
    gsap.from(node, { y: 44, opacity: 0, duration: 1, ease: 'power3.out', scrollTrigger: { trigger: node, start: 'top 88%', once: true } })
  })

  return () => {
    light('')
    if (refund) refund.textContent = `+${naira(650_000)}`
  }
}
