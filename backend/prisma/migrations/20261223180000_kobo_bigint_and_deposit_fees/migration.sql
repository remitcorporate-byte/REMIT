-- INTEGER kobo columns overflow just above NGN 21.4 million.
ALTER TABLE "Wallet" ALTER COLUMN "balance" SET DATA TYPE BIGINT, ALTER COLUMN "reservedBalance" SET DATA TYPE BIGINT;
ALTER TABLE "Employee" ALTER COLUMN "salary" SET DATA TYPE BIGINT;
ALTER TABLE "Payroll" ALTER COLUMN "totalAmount" SET DATA TYPE BIGINT;
ALTER TABLE "PayrollEmployee" ALTER COLUMN "amount" SET DATA TYPE BIGINT;
ALTER TABLE "Transaction" ALTER COLUMN "amount" SET DATA TYPE BIGINT, ADD COLUMN "fee" BIGINT NOT NULL DEFAULT 0;

-- Saved recipients may point at an account the employee has since changed, or
-- belong to Paystack test mode. Payroll recreates them from the bank details.
UPDATE "Employee" SET "paystackRecipientCode" = NULL;
