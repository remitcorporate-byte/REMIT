import type { DbTransaction } from '../lib/prisma';

/**
 * Sets money aside in one statement, so two payrolls approved at the same
 * moment cannot both claim the same balance. Returns false when it is short.
 */
export async function reserveFunds(tx: DbTransaction, companyId: string, amount: number): Promise<boolean> {
  const updated = await tx.$executeRaw`
    UPDATE "Wallet" SET "reservedBalance" = "reservedBalance" + ${amount}::bigint, "updatedAt" = now()
    WHERE "companyId" = ${companyId} AND "balance" - "reservedBalance" >= ${amount}::bigint`;
  return updated === 1;
}

export async function releaseFunds(tx: DbTransaction, companyId: string, amount: number): Promise<void> {
  await tx.$executeRaw`
    UPDATE "Wallet" SET "reservedBalance" = GREATEST(0, "reservedBalance" - ${amount}::bigint), "updatedAt" = now()
    WHERE "companyId" = ${companyId}`;
}
