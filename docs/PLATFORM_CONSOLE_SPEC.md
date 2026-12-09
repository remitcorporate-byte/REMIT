# Paymeo Platform Console — Product & Engineering Spec (v1)

Status: approved for build. Author: product/review. Implementer: Codex. All product decisions below are final for v1; do not re-open them, implement them.

## 1. Why

Every role in Paymeo today (Owner, Admin, Finance, Viewer, Employee) is scoped to one company (`companyId`). Nobody at Paymeo can see across companies, so operating the platform (support, stuck payroll, failed transfers, abuse, growth) means querying the database by hand. The Platform Console is the internal tool Paymeo staff use to oversee and operate the whole platform. `SUPPORT_CENTRE.md` already commits to this: platform staff are *not* modelled as a company role, and the cross-company support queue is future work.

## 2. Principles (these drive every decision)

1. **Separate identity.** Staff are not `User` rows. A staff token must never work on tenant routes and a tenant token must never work on console routes.
2. **Read-first, money-never.** The console can observe everything and can suspend a company, but it can NOT move money: no funding, no payroll approval or cancellation, no transfer retries, no balance edits, no editing company data or employees. Money actions stay with company users (and Paystack).
3. **Everything staff do is audited.** Every console mutation and every view of a company's detail is written to an immutable platform audit log with who, what, which company, from which IP.
4. **Least privilege.** Three staff roles with narrow permissions, enforced on the server. The UI only hides what the server already forbids.
5. **Minimise sensitive data.** Staff see masked bank accounts (last 4 digits) and never see anything that is stored encrypted (`FIELD_ENCRYPTION_KEY` fields) in decrypted form.
6. **Additive and safe.** Only additive Prisma migrations. Existing tenant behaviour and API responses must not change, except the documented suspended-company behaviour.

## 3. Scope

### In scope (v1)
- Staff identity, login with email OTP, sessions, staff management.
- Overview dashboard of platform health and money.
- Companies list and company detail (read-only plus suspend/reactivate).
- Cross-company payroll runs view (read-only).
- Cross-company transactions and reconciliation view (read-only).
- Cross-company support queue with assignment, status, public replies and internal notes.
- Platform audit log viewer.
- Web UI at `/console` inside the existing frontend app.
- Bootstrap command to create the first Super Admin.

### Out of scope (explicitly not in v1)
- Impersonation / "log in as company" (decision: not building; too risky for a payroll product).
- Moving money, approving/cancelling payroll, retrying transfers, editing balances, editing company or employee data.
- Mobile app screens for the console (web only).
- Billing, pricing plans, invoices, feature flags, bulk email/announcements.
- TOTP/hardware MFA (v1 uses email OTP; see §5.3).
- A separate deployment or custom domain (decision: same frontend and API, route `/console`, because the free hosting plan allows only two custom domains).

## 4. Staff roles and permissions

Roles (new enum `PlatformRole`): `SUPER_ADMIN`, `SUPPORT_AGENT`, `AUDITOR`.

| Capability | SUPER_ADMIN | SUPPORT_AGENT | AUDITOR |
| --- | --- | --- | --- |
| View overview dashboard | Yes | Yes | Yes |
| List/search companies, view company detail | Yes | Yes | Yes |
| Suspend / reactivate a company | Yes | No | No |
| View cross-company payroll runs | Yes | Yes | Yes |
| View cross-company transactions and reconciliation | Yes | Yes | Yes |
| View support queue and tickets (incl. internal notes) | Yes | Yes | Yes |
| Assign ticket, change status, reply publicly, add internal note | Yes | Yes | No |
| View platform audit log | Yes | No | Yes |
| Manage staff (create, change role, deactivate, force sign-out) | Yes | No | No |

Define the policy in one authoritative file `backend/src/platform/permissions.ts` mirroring the style of `backend/src/auth/permissions.ts` (permission strings, `roleHasPermission`). Expose `can(permission)` to the frontend the same way the tenant app does.

Rules:
- There must always be at least one active `SUPER_ADMIN`. Deactivating or demoting the last one is rejected.
- A staff member cannot change their own role or deactivate themselves.

## 5. Backend

### 5.1 Data model (additive Prisma migration only)

New enums and models (names are a requirement; adjust field details sensibly):

- `PlatformRole { SUPER_ADMIN SUPPORT_AGENT AUDITOR }`
- `PlatformUser`: `id`, `email` (unique, lowercased), `firstName`, `lastName`, `password` (bcrypt, same cost as tenant users), `role PlatformRole`, `isActive` (default true), `passwordChangedAt`, `lastLoginAt`, `createdAt`, `updatedAt`, `createdById` (nullable self relation).
- `PlatformSession`: same idea as `AuthSession` (hashed rotating refresh token, family id, user agent, ip, device name, created/last used/expires/revoked). Separate table, separate relation to `PlatformUser`.
- `PlatformOneTimeCode`: hashed login code with attempts, expiry, consumed time, purpose (`LOGIN`, `SET_PASSWORD`). Separate from tenant `OneTimeCode`.
- `PlatformAuditLog`: `id`, `actorId` (PlatformUser, nullable only for system), `action` (string constant), `companyId` (nullable), `entityType`, `entityId` (nullable), `metadata Json?`, `ipAddress`, `userAgent`, `createdAt`. Indexed on `createdAt`, `actorId`, `companyId`, `action`. **Append-only**: no update or delete code paths anywhere.
- Company suspension: reuse the existing `Company.isActive` (false = suspended) and add `suspendedAt DateTime?`, `suspendedReason String?`, `suspendedById String?` (PlatformUser id). First check how `isActive` is used today (`grep -rn isActive backend/src`) and keep existing behaviour for `true`.
- Support: add to `SupportTicket` the optional `assignedToId String?` (PlatformUser). Staff replies create `SupportMessage` rows with `senderType` = the existing support/agent value, `authorUserId` null, and a new nullable `authorPlatformUserId`. Internal notes use the existing `isInternal`.
- `PlatformAuditLog` is separate from the tenant `AuditLog` (which requires a `companyId`). Company-visible events (e.g. "company suspended") must ALSO create a tenant `AuditLog` row via the existing `auditService`, so company owners can see it.

No destructive changes. Provide the migration under `backend/prisma/migrations/` and make sure `pnpm prisma migrate deploy` applies cleanly on a fresh database and on the existing seeded one.

### 5.2 Server structure

Keep to the existing conventions (Express 5, controllers/routes/services, `validate` middleware, `AppError`, `errorHandler`). Suggested layout:

```
backend/src/platform/permissions.ts
backend/src/platform/tokens.ts          (separate signing audience/secret scheme)
backend/src/middleware/platformAuth.ts  (protectPlatform, requirePlatformPermission)
backend/src/controllers/platform/*.ts
backend/src/routes/platform.routes.ts   (mounted at /api/v1/platform)
backend/src/services/platformAudit.service.ts
backend/src/services/platformMetrics.service.ts
backend/scripts/create-platform-admin.ts
```

Token separation (critical):
- Platform access tokens use a different JWT `aud` (e.g. `remit-platform`) and the tenant `verifyAccessToken` must reject them; `verifyPlatformAccessToken` must reject tenant tokens. Use `JWT_SECRET` for signing unless a `PLATFORM_JWT_SECRET` env var is set (optional; if set it is used). Add a unit test proving a tenant token is rejected by platform middleware and vice versa.
- Platform refresh cookie has a different name and `Path=/api/v1/platform` so it is never sent to tenant routes.
- Access token TTL 15 minutes (same as tenant). Refresh/session absolute lifetime **8 hours** (not 30 days) and **30 minutes idle** timeout (reject refresh if `lastUsedAt` older than 30 minutes).

### 5.3 Authentication

- `POST /api/v1/platform/auth/login` `{ email, password }` → verifies password, then emails a 6-digit OTP via the existing `email.service` (reuse the Resend path and the "never log codes in production" rule) and returns `{ challengeId }`. In non-production without a mail key, log the code like the tenant flow already does.
- `POST /api/v1/platform/auth/verify` `{ challengeId, code }` → on success creates a `PlatformSession`, returns the access token and sets the refresh cookie. OTP: hashed, 10-minute expiry, max 5 attempts, single use.
- `POST /api/v1/platform/auth/refresh`, `POST /api/v1/platform/auth/logout`, `GET /api/v1/platform/auth/me`.
- Rate limit login and verify more strictly than tenant auth (reuse `rateLimit.ts`; e.g. 5 attempts per 15 minutes per IP+email). Return identical errors for unknown email and wrong password.
- Optional env `PLATFORM_IP_ALLOWLIST` (comma-separated IPs/CIDRs). If set, every platform route (including login) returns 403 for other IPs. Unset = off. Document it in `ENV_TEMPLATE.txt`.
- Staff onboarding: Super Admin creates a staff member (email, name, role); the system emails a single-use **set-password link** (purpose `SET_PASSWORD`, 24-hour expiry) pointing at `/console/set-password?token=...`. No staff signup page. Passwords: same policy as tenant passwords.
- First Super Admin: `pnpm platform:create-admin` (script prompts for email, names and password on the terminal, or reads `PLATFORM_ADMIN_EMAIL`/`PLATFORM_ADMIN_PASSWORD` env for non-interactive use). Refuses to run if a `SUPER_ADMIN` already exists unless `--force`. Never prints the password. Add the script to `package.json`.

### 5.4 Endpoints (all under `/api/v1/platform`, all require `protectPlatform` except login/verify/refresh/set-password)

Overview
- `GET /overview` → see §6 metrics. Cache in memory for 60 seconds.

Companies
- `GET /companies?search=&status=active|suspended&page=&pageSize=&sort=` — name/email search, paginated (default 25, max 100).
- `GET /companies/:id` — profile, owner (name, email), team members (name, email, role, active), wallet (balance, reserved), counts (employees, payroll runs), last 10 payroll runs, last 10 transactions, open support tickets, tenant audit log (last 25), suspension info. Records an audit entry `COMPANY_VIEWED`.
- `POST /companies/:id/suspend` `{ reason }` (reason required, 10–500 chars) — SUPER_ADMIN. `POST /companies/:id/reactivate` `{ reason }`.

Payroll
- `GET /payrolls?companyId=&status=&from=&to=&page=` — cross-company runs with company name, status, totals, scheduled date, approver. `GET /payrolls/:id` read-only detail with employee lines (masked bank details).
- Stuck/failed highlight: a run is "attention needed" if status is FAILED, or PROCESSING for longer than `PAYROLL_PROCESSING_TIMEOUT_MS` (reuse the env/config), or has transfers in an uncertain state awaiting reconciliation.

Transactions
- `GET /transactions?companyId=&type=&status=&from=&to=&reference=&page=` — cross-company, with Paystack reference search.
- `GET /reconciliation` — transfers pending/uncertain longer than `TRANSFER_RECONCILIATION_MIN_AGE_MS` plus failed in the last 7 days. Read-only; staff cannot retry.

Support
- `GET /support/tickets?status=&assigned=me|unassigned|any&priority=&companyId=&search=&page=`; `GET /support/tickets/:id` (all messages incl. internal).
- `POST /support/tickets/:id/assign` `{ staffId|null }`, `POST /support/tickets/:id/status` `{ status }`, `POST /support/tickets/:id/reply` `{ body }` (public), `POST /support/tickets/:id/notes` `{ body }` (internal). When staff reply publicly, create the tenant-side notification using the existing notification service so the company sees it. Respect existing ticket status transitions.

Audit
- `GET /audit?actorId=&companyId=&action=&from=&to=&page=` — SUPER_ADMIN and AUDITOR only.

Staff (SUPER_ADMIN only)
- `GET /staff`, `POST /staff`, `PATCH /staff/:id` (role/active), `POST /staff/:id/sign-out` (revoke all sessions), `POST /staff/:id/resend-invite`.

All list endpoints: consistent `{ success, data, pagination }` envelope matching existing controllers. All inputs validated with the existing validation approach. No endpoint returns password hashes, token hashes, or decrypted encrypted fields. Bank account numbers are returned masked (`****1234`).

### 5.5 Suspended-company enforcement (changes tenant behaviour — keep it minimal and tested)

When `Company.isActive = false`:
- Tenant users can still sign in, read all their data, and use support, so they can see why and contact Paymeo.
- Blocked with HTTP 403 and code `COMPANY_SUSPENDED` and message "Your company account is suspended. Contact Paymeo support.": wallet funding initiation, creating/updating/approving/scheduling payroll, employee create/update/deactivate, team member changes, and processing of scheduled payroll by the scheduler/worker (skip and log, do not mark failed).
- Implement once as a middleware/guard (e.g. `requireActiveCompany`) applied to those routes and as a check in the payroll scheduler and worker. Do not sprinkle ad hoc checks.
- Existing in-flight transfers already submitted to Paystack are left alone; webhooks must keep processing normally.
- Frontend (web and mobile API clients): surface the 403 `COMPANY_SUSPENDED` message clearly. Add a persistent banner on the tenant web app when the company is suspended (user payload gains `company.isActive`). Mobile: only show the same message in the existing error handling; no new screens.

### 5.6 Audit action names (constants, exhaustive for v1)

`STAFF_LOGIN`, `STAFF_LOGIN_FAILED`, `STAFF_LOGOUT`, `STAFF_CREATED`, `STAFF_ROLE_CHANGED`, `STAFF_DEACTIVATED`, `STAFF_REACTIVATED`, `STAFF_SIGNED_OUT`, `STAFF_PASSWORD_SET`, `COMPANY_VIEWED`, `COMPANY_SUSPENDED`, `COMPANY_REACTIVATED`, `PAYROLL_VIEWED`, `TICKET_ASSIGNED`, `TICKET_STATUS_CHANGED`, `TICKET_REPLIED`, `TICKET_NOTE_ADDED`.

Each entry records actor, company (if any), entity, request IP and user agent, and a small `metadata` (e.g. suspend reason, old/new role). Audit write failures on mutations must fail the request (unlike the tenant `auditService` which swallows errors): a console action without an audit record must not succeed.

## 6. Overview metrics (definitions are part of the spec)

All money in kobo in the API, formatted in naira in the UI. "Last 30 days" = rolling 30 days from now.

- Companies: total, active, suspended, new in last 7 days, new in last 30 days.
- People: total employees (active) across companies, total tenant users.
- Money: sum of wallet `balance`, sum of reserved amounts, total completed payroll disbursed in last 30 days, total wallet deposits completed in last 30 days.
- Payroll: counts by status for runs created in last 30 days; number of runs "attention needed" (see §5.4); runs pending approval right now.
- Transfers: failed in last 7 days; pending/uncertain older than the reconciliation threshold.
- Support: open tickets, unassigned open tickets, tickets older than 48 hours still open.
- System: database connected, queue mode and connected (reuse the same logic as `/api/v1/ready`), API version/commit if available.
- A small series for charts: daily payroll disbursed and daily new companies for the last 30 days.

Use efficient aggregate queries (Prisma `groupBy`/`aggregate` or `$queryRaw` with parameters). The overview must respond well under 1 second on the seeded demo database and must not load whole tables into memory.

## 7. Frontend (web only)

Lives in the existing `frontend` app under route prefix `/console`, lazy-loaded so the tenant bundle does not grow. Reuse the design system (colors, `card`, `btn-primary`, `status-pill`, fields, tables) from `frontend/src/styles.css` and `tailwind.config.ts`. It must look like the same product: aubergine sidebar, cream background, orange primary buttons, the Paymeo grid mark.

Distinct cues so staff never confuse it with the tenant app: sidebar header reads "Platform Console", a small pill shows the staff member's role, and a thin aubergine-deep top bar.

Never link to the console from tenant navigation or the landing page. `/console` is reached by typing the URL.

Screens:
1. **Sign in** (`/console/login`): email + password, then OTP step. Clear errors, no hints about which of email/password was wrong.
2. **Set password** (`/console/set-password?token=`).
3. **Overview** (`/console`): metric cards, two small charts, an "Attention" list (stuck payroll, failed transfers, old tickets) linking to the relevant filtered view.
4. **Companies** (`/console/companies`): searchable table with status filter, pagination; row opens detail.
5. **Company detail** (`/console/companies/:id`): sections for profile, team, wallet, payroll, transactions, support, audit. Suspend/reactivate button (Super Admin only) opens a confirmation dialog requiring the reason; show a prominent red banner when suspended.
6. **Payroll** (`/console/payroll`) and run detail: filters, "attention needed" badge.
7. **Transactions** (`/console/transactions`) with a Reconciliation tab.
8. **Support** (`/console/support`): two-pane queue/thread like the tenant support page, with assignment dropdown, status control, reply box and a separate, visually distinct internal-note box.
9. **Audit log** (`/console/audit`).
10. **Staff** (`/console/staff`): table, create dialog, role change, deactivate, force sign-out.

Behaviour: separate auth context and API client for the console (own token storage in memory + the platform refresh cookie; do NOT reuse the tenant `remit_has_session` hint or tenant token). Auto sign-out after 30 minutes idle with a warning at 25. Every list has loading, empty and error states. Permission-gate UI elements with the platform `can()` helper, but rely on the server for enforcement. Responsive down to tablet; phone support is nice-to-have only.

## 8. Security requirements (acceptance-critical)

- Tenant token rejected on `/api/v1/platform/*`; platform token rejected on all tenant routes. Tests required.
- No console endpoint can create, update or delete any wallet, transaction, payroll, employee or company profile row. Only allowed writes: `PlatformUser`, `PlatformSession`, `PlatformOneTimeCode`, `PlatformAuditLog`, company suspension fields, support ticket assignment/status/messages.
- Every role/permission cell in §4 is enforced server-side and covered by a test (table-driven).
- Login brute force limited; OTP attempts limited; identical error for unknown email vs wrong password.
- Secrets and codes never logged in production. Password hashes, token hashes and encrypted fields never serialised.
- CORS and cookies: platform refresh cookie `HttpOnly`, `Secure` in production, `SameSite` consistent with the tenant cookie settings (respect `COOKIE_CROSS_SITE`), `Path=/api/v1/platform`.
- Console responses send `Cache-Control: no-store`.

## 9. Testing and verification (must all pass before reporting done)

Backend (vitest, add tests alongside the code, the repo currently has 13 tests; all existing ones must still pass):
- Token separation both directions.
- Permission matrix for all three roles over every endpoint group.
- Last-Super-Admin protection; self-demotion/self-deactivation rejected.
- OTP: expiry, attempt limit, single use.
- Audit: each mutation writes exactly one platform audit row; failure to write fails the request.
- Suspension: each blocked tenant action returns 403 `COMPANY_SUSPENDED`; reads and support still work; reactivation restores; webhooks unaffected; scheduler skips suspended companies.
- Overview aggregates match hand-computed values on a small fixture.

Commands: `cd backend && pnpm build && pnpm test`; `cd frontend && pnpm build`; `cd mobile && bun run typecheck && bun run lint` (mobile only changes for the suspended message; typecheck must still pass).

Manual/browser verification against a local database (use the local test Postgres, never the production database): create a Super Admin with the script, log in with OTP, exercise each screen with the seeded demo data (`pnpm db:seed`), suspend and reactivate a demo company and confirm the tenant web app shows the banner and is blocked from creating payroll. Capture screenshots into `ui-review/platform-console/`.

## 10. Documentation to update

- New `docs/PLATFORM_CONSOLE.md` (operator guide: bootstrap admin, roles, env vars, how suspension works, audit log, what the console deliberately cannot do).
- `ROLE_ACCESS.md`: add a section describing platform roles and pointing to the guide.
- `SUPPORT_CENTRE.md`: mark the platform-console items as delivered and describe the final design.
- `ENV_TEMPLATE.txt`: `PLATFORM_JWT_SECRET` (optional), `PLATFORM_IP_ALLOWLIST` (optional), `PLATFORM_ADMIN_EMAIL`, `PLATFORM_ADMIN_PASSWORD` (bootstrap only).
- `README.md`: one short mention and the `platform:create-admin` command.

## 11. Delivery rules for the implementer

- Work on the git branch `feat/platform-console`. Make small logical commits on that branch.
- **Do not push, do not deploy, do not touch `main`, do not run migrations against any database except the local test Postgres** (`127.0.0.1:55434`, db `paymeo_test`). The production Render service deploys `main` automatically and runs `prisma migrate deploy` on every deploy.
- Do not change production configuration, DNS, or any `.env` outside the repo templates.
- Do not add third-party dependencies unless clearly necessary; if you do, list them in the final summary with the reason.
- Do not weaken or delete any existing test. Existing tenant API responses stay byte-compatible except `company.isActive` added to the user payload.
- Finish with a summary listing: files added/changed, migration name, endpoints, test counts, commands run and their results, screenshots location, and anything you chose to defer.

## 12. Acceptance checklist

- [ ] Migration is additive and applies on fresh and seeded DBs.
- [ ] `platform:create-admin` works; refuses a second run without `--force`.
- [ ] Staff login with OTP works end to end; sessions expire (8h absolute, 30m idle).
- [ ] All endpoints in §5.4 exist with the permissions in §4.
- [ ] Console cannot mutate money, payroll, employees or company profiles (verified by test).
- [ ] Suspension blocks and unblocks exactly the actions in §5.5.
- [ ] Every console mutation and company view is in the platform audit log.
- [ ] All 10 screens in §7 work and match the Paymeo brand.
- [ ] Backend build and tests, frontend build, mobile typecheck and lint all pass.
- [ ] Docs in §10 updated; screenshots captured.
