import gsap from 'gsap'

/**
 * Entrances and scroll scenes for every section except the payroll story, which
 * LandingPage renders from storyAt(). Call inside a gsap.matchMedia handler so
 * leaving it reverts everything here.
 */
export function animateSections(element: HTMLElement) {
  const all = (selector: string) => Array.from(element.querySelectorAll<HTMLElement>(selector))
  const enter = (trigger: string | HTMLElement, start: string) => ({ trigger, start, once: true })

  // Hero: quick, so nobody waits to read or click. The product window arrives with the words, not after them.
  gsap.timeline({ defaults: { ease: 'power3.out' } })
    .from('.lp-hero h1 span > span', { yPercent: 110, duration: 0.55, stagger: 0.05 })
    .from('.lp-hero > p, .lp-hero > .lp-actions, .lp-hero > .lp-paid-by', { y: 14, opacity: 0, duration: 0.4, stagger: 0.04 }, 0.12)
    .from('.lp-window-wrap', { y: 40, opacity: 0, duration: 0.55 }, 0.15)

  gsap.fromTo('.lp-window', { rotateX: 10, scale: 0.95 }, {
    rotateX: 0, scale: 1, ease: 'none',
    scrollTrigger: { trigger: '.lp-window-wrap', start: 'top 85%', end: 'top 25%', scrub: true },
  })

  // Paystack: the camera tracks along the channel, then each step draws its line in the order money moves.
  gsap.fromTo('.lp-paystack-art img', { scale: 1.2, xPercent: 5 }, {
    scale: 1.06, xPercent: -2, ease: 'none', scrollTrigger: { trigger: '.lp-paystack', start: 'top bottom', end: 'bottom top', scrub: true },
  })
  gsap.timeline({ scrollTrigger: enter('.lp-paystack ol', 'top 95%') })
    .from('.lp-paystack li i', { scaleX: 0, duration: 0.45, stagger: 0.12, ease: 'power2.out' })
    .from('.lp-paystack li', { y: 14, opacity: 0, duration: 0.4, stagger: 0.12, ease: 'power3.out' }, 0)

  // Statement: a framed photograph opens to fill the screen, then the words arrive over it.
  // Only transforms and opacity here: the graphics chip can move those without redrawing the photo.
  gsap.timeline({
    defaults: { ease: 'none' },
    scrollTrigger: { trigger: '.lp-statement', start: 'top 60%', end: 'bottom bottom', scrub: true },
  })
    .fromTo('.lp-statement-photo', { scale: 0.8 }, { scale: 1.07, duration: 0.5 }, 0)
    .fromTo('.lp-statement-shade', { opacity: 0 }, { opacity: 1, duration: 0.2 }, 0.36)
    .fromTo('.lp-statement p > span', { opacity: 0 }, { opacity: 1, duration: 0.05, stagger: { amount: 0.32 } }, 0.44)
    .to({}, { duration: 0.12 })

  // Tiles: each one acts out its own sentence.
  all('.lp-bento article').forEach((tile) => {
    gsap.from(tile, { y: 28, opacity: 0, duration: 0.45, ease: 'power3.out', scrollTrigger: enter(tile, 'top 95%') })
  })
  gsap.from('.lp-code span', { y: 16, opacity: 0, duration: 0.35, stagger: 0.05, ease: 'power3.out', scrollTrigger: enter('.lp-code', 'top 92%') })
  gsap.timeline({ scrollTrigger: enter('.lp-audit', 'top 92%') })
    .from('.lp-audit-line', { scaleY: 0, duration: 0.5, ease: 'power2.out' })
    .from('.lp-audit li', { x: 18, opacity: 0, duration: 0.35, stagger: 0.1, ease: 'power3.out' }, 0)
  gsap.timeline({ scrollTrigger: enter('.lp-phone', 'top 75%') })
    .from('.lp-phone', { y: 60, duration: 0.5, ease: 'power3.out' })
    .to('.lp-phone b', { scale: 0.94, duration: 0.1, yoyo: true, repeat: 1, ease: 'power1.inOut' }, '+=0.4')
    .fromTo('.lp-phone-done', { opacity: 0 }, { opacity: 1, duration: 0.2 })
    .from('.lp-phone-done svg', { scale: 0.6, duration: 0.35, ease: 'back.out(2)' }, '<')

  // Roles: the table arrives in one piece, then the two people in the sentence light up in turn.
  gsap.from('.lp-roles table', { y: 16, opacity: 0, duration: 0.4, ease: 'power3.out', scrollTrigger: enter('.lp-table', 'top 90%') })
  const cells = all('[data-role]')
  let lit = ''
  const light = (role: string) => {
    if (role === lit) return
    lit = role
    cells.forEach((cell) => cell.classList.toggle('is-lit', cell.dataset.role === role))
  }
  gsap.to({}, {
    scrollTrigger: {
      trigger: '.lp-table', start: 'top 55%', end: 'bottom 45%',
      onUpdate: (self) => light(self.progress < 0.5 ? 'HR' : 'Admin'),
      onLeave: () => light(''), onLeaveBack: () => light(''),
    },
  })

  // Close: the camera settles as the last line comes forward.
  gsap.fromTo('.lp-close > img', { scale: 1.2, yPercent: -4 }, {
    scale: 1.02, yPercent: 0, ease: 'none', scrollTrigger: { trigger: '.lp-close', start: 'top bottom', end: 'bottom bottom', scrub: true },
  })
  gsap.fromTo('.lp-close-copy', { scale: 0.94, opacity: 0, y: 30 }, {
    scale: 1, opacity: 1, y: 0, ease: 'none', scrollTrigger: { trigger: '.lp-close', start: 'top 80%', end: 'top 25%', scrub: true },
  })

  all('[data-rise]').forEach((node) => {
    gsap.from(node, { y: 20, opacity: 0, duration: 0.45, ease: 'power3.out', scrollTrigger: enter(node, 'top 94%') })
  })

  return () => light('')
}
