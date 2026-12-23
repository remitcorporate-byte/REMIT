# Landing page redesign: Apple-inspired, payments-serious

The founder has asked for an Apple-inspired landing page, animation included. Take the craft of an Apple product page (restraint, scale, one idea per screen, scroll-driven product storytelling). Do NOT copy Apple's assets, copy, icons, product imagery or trademarks. It must still read as a serious Nigerian payroll company that moves other people's salaries.

## Scope
- Rewrite `frontend/src/pages/LandingPage.tsx` and `frontend/src/pages/landing.css`. Split into components under `frontend/src/pages/landing/` if useful.
- `frontend/src/App.tsx`: only change allowed is lazy-loading LandingPage so GSAP is not shipped to signed-in users. The `onAuth(mode)` contract stays.
- No new dependencies. GSAP + ScrollTrigger, lucide-react and Manrope are already there. No backend, mobile or signed-in app changes. No commits, no pushes.

## Visual language
- One idea per viewport, lots of empty space, centred type. Backgrounds alternate white, `#f5f7fa`, and one deep navy section. No gradient panels behind everything; the brand gradient may appear once, as the line money travels along.
- Manrope. Headlines clamp(2.75rem, 7vw, 6.5rem), weight 650-700, letter-spacing about -0.035em. Today's -0.07em makes "Every time." read as "Everytime."; do not repeat that. Body 1.125-1.35rem, muted slate, max 38ch-ish lines. Tabular numerals for all money.
- Buttons: pill shaped, one solid blue primary per section, secondary is a plain blue text link with a chevron. No floating shadows or hover lift.
- Large radii (24-28px) on tiles, hairline borders or none, very soft shadow on the product window only.
- No eyebrow labels above headings, no 01/02/03 numbering, no emoji, no em dashes in copy.
- Light and dark theme both finished (`:root[data-theme="dark"]`). Dark is near-black navy, not grey.

## Page
1. **Nav**: sticky, 52px, translucent with backdrop blur, hairline appears after scrolling. Logo, Product / How it works / Security, theme toggle, "Sign in" as text, small pill "Get started". Working mobile menu (Escape closes it, focus handled).
2. **Hero**: centred. H1 "Payday, handled." Sub: "Fund the wallet, approve the run, and watch every salary land." Primary "Get started" -> register, text link "See how it works". Below it a large product window, built in DOM not an image, resembling the real Paymeo dashboard. It starts slightly scaled down and tilted back (perspective, about 14deg) and flattens to full size as you scroll. The first viewport must show the headline, CTA and the top of the window at 1440x900 and 390x844.
3. **Scroll story** (`#how-it-works`, the centrepiece): a tall section with a sticky stage. One product surface persists and transforms, scrubbed to scroll, through four chapters. The copy crossfades beside it (desktop) or above it (mobile).
   - Fund: "Start with the money." The wallet balance counts from ₦0 to ₦8,450,000.
   - Prepare: "Choose who gets paid." Employee rows arrive one by one, the run total adds up to exactly ₦3,650,000 from the four rows (850,000 + 950,000 + 1,200,000 + 650,000).
   - Approve: "A second person signs off." Six code digits fill in, then the run turns Approved. ₦3,650,000 visibly moves from Available to Reserved, leaving ₦4,800,000 available.
   - Paid: "Every salary, accounted for." A line of light travels from the wallet to each employee, each row flips from Processing to Paid in turn, Reserved drains to ₦0, and the final balance is ₦4,800,000.
   Figures must reconcile at every scroll position, forwards and backwards.
4. **Statement**: one large sentence whose words go from faint to full ink as you scroll: "Salaries are the one payment nobody forgives you for getting wrong. So every naira has a status, an owner, and a record."
5. **Tiles** (`#security`): asymmetric bento, 5 tiles, each with a small purposeful DOM visual: approval codes by email; funds reserved on approval; failed transfers refunded to the wallet; an audit trail of who did what; the mobile app for approving on the go.
6. **Roles** (deep navy): "Everyone sees only what they should." Accessible table. Today's page is wrong. Use exactly this matrix (it matches the role split being built in parallel on feat/role-workspaces, so do not compare it with the permissions file on this branch). Columns Owner, Admin, HR, Finance, Viewer. Approve payroll: Owner, Finance. Prepare payroll: Owner, Finance. Fund the wallet: Owner, Finance. Manage employees: Owner, HR. Manage team access: Owner, Admin. View reports: Owner, Admin, Finance, Viewer. On a phone the whole table must fit or scroll with a visible cue, never be silently cut off.
7. **Close**: "Make the next payday the easy one." Get started, Sign in. Then a small quiet footer. Drop the raw API health JSON link.

## Honesty
Never claim anything the product lacks: no PAYE, pension or tax, no customer logos, testimonials, user counts, uptime, licences, "bank-grade", instant settlement, or multi-step "2 of 3" approvals. Name Paystack only as the payment provider.

## Motion
- Scrubbed to scroll, 60fps: animate transform and opacity only. Use CSS `position: sticky` for the stage rather than ScrollTrigger pin. Text easing is calm, no bounce, no parallax confetti.
- All GSAP inside `gsap.context` / `gsap.matchMedia` and reverted on unmount; correct under React StrictMode, resize and theme toggle.
- `prefers-reduced-motion`: no scrubbing or sticky travel. All four chapters render as normal stacked, fully visible, final-state content.
- Content must never stay invisible if a trigger does not fire. No layout shift, no horizontal overflow at 320, 390, 768, 1024, 1440, 1920.

## Accessibility
Semantic headings with one h1, real buttons, visible focus, 44px touch targets, 4.5:1 text contrast in both themes. The decorative product scene is aria-hidden, with the same story in real text.

## Done when
`npm run build` in `frontend/` passes, and you have re-read the diff against every line above. Report what you changed and anything not met.
