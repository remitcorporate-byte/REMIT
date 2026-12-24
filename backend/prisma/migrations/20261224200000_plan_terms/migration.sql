ALTER TABLE "PlanPayment"
  ADD COLUMN "months" INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN "discountPercent" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "convertedAt" TIMESTAMP(3);

CREATE TABLE "PlanDiscount" (
  "months" INTEGER NOT NULL,
  "percent" INTEGER NOT NULL,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PlanDiscount_pkey" PRIMARY KEY ("months"),
  CONSTRAINT "PlanDiscount_percent_check" CHECK ("percent" BETWEEN 0 AND 50)
);
INSERT INTO "PlanDiscount" ("months", "percent") VALUES (3, 5), (6, 10), (12, 15);

-- Starter now has to be paid for. Companies already here were told it was free and
-- that we would warn them first, so they get 30 days before it matters.
UPDATE "Company" SET "planPaidUntil" = (NOW() AT TIME ZONE 'UTC') + INTERVAL '30 days'
WHERE "plan" = 'STARTER' AND "planPaidUntil" IS NULL;
