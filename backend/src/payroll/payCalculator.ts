/**
 * Nigerian salary deductions under the Nigeria Tax Act 2025 (in force from
 * January 2026). Everything is in whole kobo. Tax is worked out on the year and
 * then divided back into pay periods, which is how the tax bands are defined.
 */
export type PayFrequency = 'WEEKLY' | 'BIWEEKLY' | 'MONTHLY';

export interface PayInput {
  /** Salary before deductions for one pay period. */
  salary: number;
  paymentFrequency: PayFrequency;
  payeEnabled: boolean;
  pensionEnabled: boolean;
  /** Yearly rent the employee has shown proof of. */
  annualRent?: number;
}

const NAIRA = 100;
export const PERIODS_PER_YEAR: Record<PayFrequency, number> = { WEEKLY: 52, BIWEEKLY: 26, MONTHLY: 12 };
/** `width` is how much income falls in the band; the last band has no limit. */
export const PAYE_BANDS = [
  { rate: 0, width: 800_000 * NAIRA },
  { rate: 15, width: 2_200_000 * NAIRA },
  { rate: 18, width: 9_000_000 * NAIRA },
  { rate: 21, width: 13_000_000 * NAIRA },
  { rate: 23, width: 25_000_000 * NAIRA },
  { rate: 25, width: null },
] as const;
/** Someone earning no more than the national minimum wage pays no PAYE. */
export const MINIMUM_WAGE_PER_YEAR = 70_000 * NAIRA * 12;
export const RENT_RELIEF_RATE = 20;
export const MAX_RENT_RELIEF = 500_000 * NAIRA;
export const EMPLOYEE_PENSION_RATE = 8;
export const EMPLOYER_PENSION_RATE = 10;

const percent = (amount: number, rate: number) => Math.round((amount * rate) / 100);

export function calculatePay(input: PayInput) {
  const { salary, paymentFrequency, payeEnabled, pensionEnabled, annualRent = 0 } = input;
  if (!Number.isSafeInteger(salary) || salary < 0) throw new RangeError('Salary must be a whole number of kobo');
  if (!Number.isSafeInteger(annualRent) || annualRent < 0) throw new RangeError('Annual rent must be a whole number of kobo');

  const periods = PERIODS_PER_YEAR[paymentFrequency];
  const annualGross = salary * periods;
  const annualPension = pensionEnabled ? percent(annualGross, EMPLOYEE_PENSION_RATE) : 0;
  const rentRelief = payeEnabled ? Math.min(MAX_RENT_RELIEF, percent(annualRent, RENT_RELIEF_RATE)) : 0;
  const taxExempt = annualGross <= MINIMUM_WAGE_PER_YEAR;
  const taxableIncome = payeEnabled && !taxExempt ? Math.max(0, annualGross - annualPension - rentRelief) : 0;

  let remaining = taxableIncome;
  const bands = PAYE_BANDS.map(({ rate, width }) => {
    const income = width === null ? remaining : Math.min(remaining, width);
    remaining -= income;
    return { rate, income, tax: percent(income, rate) };
  });
  const annualPaye = bands.reduce((sum, band) => sum + band.tax, 0);

  const paye = Math.round(annualPaye / periods);
  const employeePension = pensionEnabled ? percent(salary, EMPLOYEE_PENSION_RATE) : 0;
  const employerPension = pensionEnabled ? percent(salary, EMPLOYER_PENSION_RATE) : 0;
  return {
    gross: salary,
    paye,
    employeePension,
    employerPension,
    net: salary - paye - employeePension,
    annual: { periods, gross: annualGross, employeePension: annualPension, rentRelief, taxableIncome, paye: annualPaye, taxExempt, bands },
  };
}

export type PayBreakdown = ReturnType<typeof calculatePay>;
