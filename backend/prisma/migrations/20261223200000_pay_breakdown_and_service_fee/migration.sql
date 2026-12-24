-- Deductions start switched off, so nobody already on the payroll is paid a
-- different amount until their company turns PAYE or pension on for them.
ALTER TABLE "Employee"
  ADD COLUMN "payeEnabled" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "pensionEnabled" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "annualRent" BIGINT NOT NULL DEFAULT 0,
  ADD COLUMN "taxId" TEXT,
  ADD COLUMN "pensionProvider" TEXT,
  ADD COLUMN "pensionPin" TEXT;

-- Existing runs keep a zero fee and no gross figure: they were never charged one.
ALTER TABLE "Payroll" ADD COLUMN "serviceFee" BIGINT NOT NULL DEFAULT 0;
ALTER TABLE "PayrollEmployee"
  ADD COLUMN "grossAmount" BIGINT,
  ADD COLUMN "payeAmount" BIGINT NOT NULL DEFAULT 0,
  ADD COLUMN "employeePension" BIGINT NOT NULL DEFAULT 0,
  ADD COLUMN "employerPension" BIGINT NOT NULL DEFAULT 0,
  ADD COLUMN "serviceFee" BIGINT NOT NULL DEFAULT 0;
