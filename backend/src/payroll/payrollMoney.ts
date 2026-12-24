import config from '../config';
import { calculatePay, type PayFrequency } from './payCalculator';

type PayableEmployee = {
  id: string;
  salary: number;
  paymentFrequency: PayFrequency;
  payeEnabled: boolean;
  pensionEnabled: boolean;
  annualRent: number;
};

/** What one employee's line in a payroll run is worth, fixed when the draft is saved. */
export function payrollLine(employee: PayableEmployee) {
  const pay = calculatePay(employee);
  return {
    employeeId: employee.id,
    amount: pay.net,
    grossAmount: pay.gross,
    payeAmount: pay.paye,
    employeePension: pay.employeePension,
    employerPension: pay.employerPension,
    serviceFee: config.payroll.feePerEmployeeKobo,
  };
}

/** What paying these people takes out of the wallet: take-home pay plus Paymeo's fee. */
export const walletCost = (rows: Array<{ amount: number; serviceFee: number }>) =>
  rows.reduce((sum, row) => sum + row.amount + row.serviceFee, 0);
