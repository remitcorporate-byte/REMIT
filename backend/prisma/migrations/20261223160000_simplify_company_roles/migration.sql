-- Company roles become OWNER, ADMIN, HR, VIEWER (and the reserved EMPLOYEE).
-- FINANCE prepared payroll, which is now HR's job, so FINANCE becomes HR. ADMIN stays and approves.
-- Someone who created a company before OWNER existed is still stored as ADMIN; they become its OWNER.
UPDATE "User" u SET "role" = 'OWNER'
FROM "Company" c
WHERE c."ownerId" = u."id" AND u."companyId" = c."id" AND u."role" = 'ADMIN';

ALTER TYPE "Role" RENAME TO "Role_old";
CREATE TYPE "Role" AS ENUM ('OWNER', 'ADMIN', 'HR', 'VIEWER', 'EMPLOYEE');
ALTER TABLE "User" ALTER COLUMN "role" DROP DEFAULT;
ALTER TABLE "User" ALTER COLUMN "role" TYPE "Role" USING (
  CASE "role"::text WHEN 'FINANCE' THEN 'HR' ELSE "role"::text END
)::"Role";
ALTER TABLE "User" ALTER COLUMN "role" SET DEFAULT 'VIEWER';
DROP TYPE "Role_old";
