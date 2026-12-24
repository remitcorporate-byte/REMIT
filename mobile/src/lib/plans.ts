import type { CompanyPlan, Plan } from '@/src/types/api';

export const PLANS: { id: Plan; name: string; summary: string; features: string[]; soon?: string[] }[] = [
  {
    id: 'STARTER',
    name: 'Starter',
    summary: 'Pay your people on time.',
    features: ['Employee records', 'Payroll with a second person approving', 'Salaries paid through Paystack', 'Payslips', 'A role for each person on your team'],
  },
  {
    id: 'PLUS',
    name: 'Plus',
    summary: 'Salaries, plus tax and pension.',
    features: ['Everything in Starter', 'PAYE tax worked out for each person', 'Pension worked out for each person', 'Tax and pension on payslips', 'Lists to send to the tax office and pension providers'],
    soon: ['Invoices in your own style', 'Monthly spending report', 'Year-end tax return', 'Pension certificate records'],
  },
];

export const planName = (plan: Plan) => PLANS.find((item) => item.id === plan)!.name;
export const termName = (months: number) => (months === 1 ? '1 month' : months === 12 ? '1 year' : `${months} months`);

/** Where the company stands today, in one line and one sentence. */
export function planSummary(data: CompanyPlan, date: (value: string) => string): { title: string; text: string; warning?: boolean } {
  const name = planName(data.plan);
  const until = data.paidUntil ? date(data.paidUntil) : '';
  switch (data.status) {
    case 'UNPAID':
      return { title: 'Choose a plan to start paying people', text: 'You can add employees first. Your price depends on how many you have.' };
    case 'OPEN':
      return { title: 'You are on Plus', text: 'Paymeo gave your company Plus with no end date, so there is nothing to pay.' };
    case 'ACTIVE':
      return data.payments.length
        ? { title: `${name} is paid until ${until}`, text: 'It does not renew by itself. You can add more time whenever you like.' }
        : { title: `${name} is free until ${until}`, text: 'After that, you need to pay for a plan to keep paying people. If you pay now, your time is added after the free days.' };
    case 'GRACE':
      return { title: `${name} ended on ${until}`, text: `Renew by ${date(data.locksOn!)} to keep paying people.`, warning: true };
    case 'ENDED':
      return { title: `${name} ended on ${until}`, text: 'Pay for a plan to prepare payrolls again. Your records are safe.', warning: true };
  }
}

/** What can be done with a plan now: a button with a short note, or only the note. */
export function planAction(plan: Plan, months: number, data: CompanyPlan, date: (value: string) => string): { button?: string; note: string } {
  if (plan === 'STARTER' && data.plan === 'PLUS' && data.status === 'ACTIVE') {
    return { note: `You can move to Starter when Plus ends on ${date(data.paidUntil!)}.` };
  }
  const same = data.plan === plan;
  if (same && data.status === 'ACTIVE') return { button: `Add ${termName(months)}`, note: 'This time is added to your current end date.' };
  if (same && data.status === 'GRACE') return { button: `Renew for ${termName(months)}`, note: 'This time is added to your current end date.' };
  if (plan === 'PLUS' && data.plan === 'STARTER' && data.status === 'ACTIVE') {
    return {
      button: 'Move to Plus',
      note: data.payments.some((payment) => payment.plan === 'STARTER')
        ? 'Plus starts today. Starter time you paid for and have not used becomes extra Plus time.'
        : 'Plus starts as soon as you pay, and today becomes your billing date.',
    };
  }
  return { button: `Get ${planName(plan)}`, note: 'Your plan starts as soon as you pay, and today becomes your billing date.' };
}
