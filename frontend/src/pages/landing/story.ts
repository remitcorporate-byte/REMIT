export const OPENING_BALANCE = 8_450_000

export const people = [
  { name: 'Aisha Adeyemi', photo: '/landing/aisha.webp', role: 'Product designer', amount: 850_000 },
  { name: 'Tosin Ogunleye', photo: '/landing/tosin.webp', role: 'Backend engineer', amount: 950_000 },
  { name: 'Blessing Anokwuru', photo: '/landing/blessing.webp', role: 'Product manager', amount: 1_200_000 },
  { name: 'Ifeanyi Chukwu', photo: '/landing/ifeanyi.webp', role: 'Data analyst', amount: 650_000 },
]

export const RUN_TOTAL = people.reduce((sum, person) => sum + person.amount, 0)

export const chapters = [
  { title: 'Start with the money.', body: 'Fund your company wallet through Paystack. The balance you see is the balance you can pay from.' },
  { title: 'Choose who gets paid.', body: 'Pick the people and the payday. The total adds itself up from the salaries on record.' },
  { title: 'A second person signs off.', body: 'HR prepares the run and an admin releases it with a one-time code. Approval sets the money aside.' },
  { title: 'Every salary, accounted for.', body: 'Each transfer is tracked to its final answer. If one fails, the money goes back to your wallet.' },
]

const format = new Intl.NumberFormat('en-NG', { maximumFractionDigits: 0 })
export const naira = (amount: number) => `₦${format.format(Math.round(amount))}`

const clamp = (value: number) => Math.min(1, Math.max(0, value))
const between = (value: number, start: number, end: number) => clamp((value - start) / (end - start))
const ease = (value: number) => 1 - (1 - value) ** 3

export type StoryState = {
  chapter: number
  available: number
  reserved: number
  total: number
  /** 0 to 1, how far each row has arrived. */
  rows: number[]
  paid: boolean[]
  approval: number
  digits: number
  rail: number
  /** 0 to 1, how far the payroll card has joined the wallet. */
  run: number
  status: 'Draft' | 'Awaiting approval' | 'Approved' | 'Processing' | 'Paid'
}

/**
 * The whole scene as a pure function of scroll progress (0 to 1), so the
 * figures reconcile at every position and in both directions.
 */
export function storyAt(progress: number): StoryState {
  const p = clamp(progress)
  const funded = OPENING_BALANCE * ease(between(p, 0.02, 0.18))
  const rows = people.map((_, index) => ease(between(p, 0.27 + index * 0.045, 0.32 + index * 0.045)))
  const total = people.reduce((sum, person, index) => sum + (rows[index] >= 0.5 ? person.amount : 0), 0)
  const moved = RUN_TOTAL * ease(between(p, 0.67, 0.73))
  const paid = people.map((_, index) => p >= 0.82 + index * 0.035)
  const settled = people.reduce((sum, person, index) => sum + (paid[index] ? person.amount : 0), 0)
  const allPaid = paid.every(Boolean)

  return {
    chapter: p < 0.24 ? 0 : p < 0.5 ? 1 : p < 0.76 ? 2 : 3,
    available: funded - moved,
    reserved: moved - settled,
    total,
    rows,
    paid,
    approval: between(p, 0.5, 0.54) * (1 - between(p, 0.67, 0.71)),
    digits: Math.floor(between(p, 0.55, 0.65) * 6 + 0.001),
    rail: between(p, 0.77, 0.93),
    run: ease(between(p, 0.19, 0.27)),
    status: allPaid ? 'Paid' : p >= 0.77 ? 'Processing' : p >= 0.67 ? 'Approved' : p >= 0.5 ? 'Awaiting approval' : 'Draft',
  }
}
