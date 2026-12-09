# Paymeo Platform Console

The internal console is available at `/console`. Staff sign in with a separate account and an email code. Tenant accounts cannot access it, and staff accounts cannot access tenant routes.

## Bootstrap

Set the backend `DATABASE_URL` and `DIRECT_URL` to the intended database, apply migrations, then run `cd backend && pnpm platform:create-admin`. The script prompts for email, first name, last name, and password. For noninteractive use set `PLATFORM_ADMIN_EMAIL`, `PLATFORM_ADMIN_FIRST_NAME`, `PLATFORM_ADMIN_LAST_NAME`, and `PLATFORM_ADMIN_PASSWORD`. It refuses a second Super Admin unless `--force` is passed. Keep bootstrap credentials out of persistent runtime configuration.

Staff use `/console/login`. A six-digit code is emailed after password verification and expires in ten minutes. Five wrong attempts exhaust it. A session lasts at most eight hours and expires after 30 minutes of inactivity. The console warns at 25 minutes. Super Admins create staff in the Staff screen; invitations contain a single-use set-password link valid for 24 hours.

## Roles

`SUPER_ADMIN` can view everything, manage staff and support, and suspend or reactivate companies. `SUPPORT_AGENT` can view operational data and manage support. `AUDITOR` can view operational data and the platform audit log. The server enforces these permissions in `backend/src/platform/permissions.ts`.

## Configuration

`PLATFORM_JWT_SECRET` optionally uses a separate signing key. Platform JWTs always use a distinct audience. `PLATFORM_IP_ALLOWLIST` optionally limits every platform endpoint, including login, to comma-separated IPv4 addresses or CIDR ranges. Unset means no IP restriction. The platform refresh cookie is HttpOnly and scoped to `/api/v1/platform`; production sets Secure. `COOKIE_CROSS_SITE` applies as for tenant cookies.

## Suspension

Suspending a company requires a reason. Tenant users can still sign in, read data, and contact support. Funding, payroll changes, employee changes, team changes, and company profile changes return `COMPANY_SUSPENDED`. Scheduled processing skips suspended companies. Existing Paystack webhooks continue processing. Reactivation restores the blocked actions.

## Audit and limits

The platform audit log records staff actions, company detail views, actor, company, IP, user agent, and small metadata. Company suspension and reactivation also appear in the company audit log. Staff cannot move money, edit wallets, employees, payrolls, or company profiles, retry transfers, or impersonate tenant users. Bank details shown in payroll lines are masked.
