import { describe, expect, it } from 'vitest';
import { calculatePay } from './payCalculator';

const N = 100;
const full = { paymentFrequency: 'MONTHLY' as const, payeEnabled: true, pensionEnabled: true };

describe('calculatePay', () => {
  it('matches the WorkHub example: 120,000 a month with the full rent relief', () => {
    const pay = calculatePay({ ...full, salary: 120_000 * N, annualRent: 2_500_000 * N });
    expect(pay).toMatchObject({ paye: 310 * N, employeePension: 9_600 * N, employerPension: 12_000 * N, net: 110_090 * N });
    expect(pay.annual).toMatchObject({ rentRelief: 500_000 * N, taxableIncome: 824_800 * N, paye: 3_720 * N });
  });

  it('matches the WorkHub example: 5 million a month reaches the top band', () => {
    const pay = calculatePay({ ...full, salary: 5_000_000 * N, annualRent: 5_000_000 * N });
    expect(pay.annual).toMatchObject({ rentRelief: 500_000 * N, taxableIncome: 54_700_000 * N, paye: 11_605_000 * N });
    expect(pay.paye).toBe(96_708_333);
  });

  it('gives no rent relief without rent, and 20% of a small rent', () => {
    expect(calculatePay({ ...full, salary: 250_000 * N }).annual.rentRelief).toBe(0);
    expect(calculatePay({ ...full, salary: 250_000 * N, annualRent: 600_000 * N }).annual.rentRelief).toBe(120_000 * N);
  });

  it('takes no tax up to the minimum wage, then taxes above it', () => {
    const noPension = { ...full, pensionEnabled: false };
    expect(calculatePay({ ...noPension, salary: 70_000 * N })).toMatchObject({ paye: 0, net: 70_000 * N });
    // 72,000 x 12 = 864,000; 15% of the 64,000 above 800,000 is 9,600 a year.
    expect(calculatePay({ ...noPension, salary: 72_000 * N }).paye).toBe(800 * N);
  });

  it('spreads the year over weekly and two-weekly pay', () => {
    const weekly = calculatePay({ ...full, paymentFrequency: 'WEEKLY', salary: 90_000 * N });
    expect(weekly.annual.gross).toBe(4_680_000 * N);
    // 4,680,000 - 374,400 = 4,305,600: 330,000 + 18% of 1,305,600 = 565,008 a year.
    expect(weekly.annual.paye).toBe(565_008 * N);
    expect(weekly.paye).toBe(Math.round((565_008 * N) / 52));
    expect(calculatePay({ ...full, paymentFrequency: 'BIWEEKLY', salary: 90_000 * N }).annual.gross).toBe(2_340_000 * N);
  });

  it('pays the full salary when deductions are off', () => {
    expect(calculatePay({ salary: 500_000 * N, paymentFrequency: 'MONTHLY', payeEnabled: false, pensionEnabled: false, annualRent: 1_000_000 * N }))
      .toMatchObject({ paye: 0, employeePension: 0, employerPension: 0, net: 500_000 * N });
  });

  it('always adds back up to the salary, and band income to taxable income', () => {
    for (const salary of [1, 7_000_001, 12_345_678, 99_999_999, 1_234_567_891]) {
      for (const paymentFrequency of ['WEEKLY', 'BIWEEKLY', 'MONTHLY'] as const) {
        const pay = calculatePay({ ...full, paymentFrequency, salary, annualRent: 33_333_333 });
        expect(pay.net + pay.paye + pay.employeePension).toBe(salary);
        expect(pay.net).toBeGreaterThan(0);
        expect(pay.annual.bands.reduce((sum, band) => sum + band.income, 0)).toBe(pay.annual.taxableIncome);
      }
    }
  });

  it('refuses amounts that are not whole kobo', () => {
    expect(() => calculatePay({ ...full, salary: 10.5 })).toThrow(RangeError);
    expect(() => calculatePay({ ...full, salary: 100, annualRent: -1 })).toThrow(RangeError);
  });
});
