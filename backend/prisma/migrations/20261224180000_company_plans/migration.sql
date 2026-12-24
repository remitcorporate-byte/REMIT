CREATE TYPE "Plan" AS ENUM ('STARTER', 'PLUS');

ALTER TABLE "Company"
  ADD COLUMN "plan" "Plan" NOT NULL DEFAULT 'STARTER',
  ADD COLUMN "planPaidUntil" TIMESTAMP(3),
  ADD COLUMN "planReminder" INTEGER NOT NULL DEFAULT 0;

CREATE TABLE "PlanPayment" (
  "id" TEXT NOT NULL,
  "companyId" TEXT NOT NULL,
  "createdById" TEXT NOT NULL,
  "plan" "Plan" NOT NULL,
  "amount" INTEGER NOT NULL,
  "employees" INTEGER NOT NULL,
  "status" "TransactionStatus" NOT NULL DEFAULT 'PENDING',
  "reference" TEXT NOT NULL,
  "paidAt" TIMESTAMP(3),
  "periodStart" TIMESTAMP(3),
  "periodEnd" TIMESTAMP(3),
  "checkedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PlanPayment_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "PlanPayment_reference_key" ON "PlanPayment"("reference");
CREATE INDEX "PlanPayment_companyId_status_idx" ON "PlanPayment"("companyId", "status");
CREATE INDEX "PlanPayment_status_createdAt_idx" ON "PlanPayment"("status", "createdAt");
ALTER TABLE "PlanPayment" ADD CONSTRAINT "PlanPayment_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PlanPayment" ADD CONSTRAINT "PlanPayment_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Tax and pension belong to Plus. A company already taking them keeps them, with no
-- end date, so nobody's pay changes because plans arrived.
UPDATE "Company" SET "plan" = 'PLUS'
WHERE EXISTS (
  SELECT 1 FROM "Employee"
  WHERE "Employee"."companyId" = "Company"."id"
    AND ("Employee"."payeEnabled" OR "Employee"."pensionEnabled")
);
