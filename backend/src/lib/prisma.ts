import { PrismaClient } from '@prisma/client';

/**
 * Supabase's transaction pooler (port 6543) shares server connections between
 * clients, so Prisma must run in pgbouncer mode or it fails with
 * `prepared statement "sN" already exists` (Postgres 42P05). Add the flag
 * automatically when the URL targets that pooler and does not already set it.
 */
export function runtimeDatabaseUrl(raw: string | undefined): string | undefined {
  if (!raw) return raw;
  const usesTransactionPooler = /@[^/?]*:6543\//.test(raw);
  if (!usesTransactionPooler || /[?&]pgbouncer=/.test(raw)) return raw;
  const separator = raw.includes('?') ? '&' : '?';
  const limit = /[?&]connection_limit=/.test(raw) ? '' : '&connection_limit=5';
  return `${raw}${separator}pgbouncer=true${limit}`;
}

/** One Prisma client per process, shared by API handlers and workers. */
const client = new PrismaClient({
  datasourceUrl: runtimeDatabaseUrl(process.env.DATABASE_URL),
});

/**
 * Money is stored as BIGINT kobo and read as a plain number, so it stays usable
 * in arithmetic and JSON. Numbers are exact to about NGN 90 trillion.
 * Aggregates (`_sum`) bypass this and still return bigint.
 */
export const prisma = client.$extends({
  result: {
    wallet: {
      balance: { needs: { balance: true }, compute: (row) => Number(row.balance) },
      reservedBalance: { needs: { reservedBalance: true }, compute: (row) => Number(row.reservedBalance) },
    },
    employee: {
      salary: { needs: { salary: true }, compute: (row) => Number(row.salary) },
      annualRent: { needs: { annualRent: true }, compute: (row) => Number(row.annualRent) },
    },
    payroll: {
      totalAmount: { needs: { totalAmount: true }, compute: (row) => Number(row.totalAmount) },
      serviceFee: { needs: { serviceFee: true }, compute: (row) => Number(row.serviceFee) },
      /** What the wallet must cover: everyone's take-home pay plus the fee. */
      totalDebit: { needs: { totalAmount: true, serviceFee: true }, compute: (row) => Number(row.totalAmount) + Number(row.serviceFee) },
    },
    payrollEmployee: {
      amount: { needs: { amount: true }, compute: (row) => Number(row.amount) },
      grossAmount: { needs: { grossAmount: true }, compute: (row) => (row.grossAmount === null ? null : Number(row.grossAmount)) },
      payeAmount: { needs: { payeAmount: true }, compute: (row) => Number(row.payeAmount) },
      employeePension: { needs: { employeePension: true }, compute: (row) => Number(row.employeePension) },
      employerPension: { needs: { employerPension: true }, compute: (row) => Number(row.employerPension) },
      serviceFee: { needs: { serviceFee: true }, compute: (row) => Number(row.serviceFee) },
    },
    transaction: {
      amount: { needs: { amount: true }, compute: (row) => Number(row.amount) },
      fee: { needs: { fee: true }, compute: (row) => Number(row.fee) },
    },
  },
});

export type DbTransaction = Parameters<Parameters<typeof prisma.$transaction>[0]>[0];
export default prisma;
