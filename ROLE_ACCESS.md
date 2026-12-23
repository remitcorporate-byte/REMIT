# Paymeo Role and Permission Architecture

## Platform staff

Platform staff are separate from company users. `SUPER_ADMIN` can manage staff, suspend companies, manage support, and view the platform audit log. `SUPPORT_AGENT` can view platform operations and manage support. `AUDITOR` can view operations and the audit log. See [Platform Console](docs/PLATFORM_CONSOLE.md) for the full operator guide and permission boundary.

## Workspace structure

Each company role has a distinct workspace tailored to its job:

- **Owner ("Overview")**: the account holder. Full permissions, including team access and company settings, so a one-person company can still run everything.
- **Admin ("Approvals")**: the manager or general manager who decides payroll. Sees each run, the people in it and whether the wallet covers it, then approves or cancels. Cannot prepare payroll, fund the wallet, edit employees, or manage the team.
- **HR ("People and pay")**: employees, bank details, wallet funding, and preparing payroll. Cannot approve payroll. No team access, company settings, system health, or activity log.
- **Viewer ("Reports")**: reads and exports payroll history and transactions. No mutations, employee records, team list, or system health.
- **Employee**: reserved for a future employee portal (`notification.read` only).

```text
backend/src/auth/
  permissions.ts              Authoritative role-to-permission policy

frontend/src/auth/
  AuthContext.tsx             Current server-refreshed user and can(permission)
  Can.tsx                     Declarative permission boundary

frontend/src/navigation/
  appNavigation.ts            Per-role navigation order and labels, filtered by permission

frontend/src/pages/home/
  OwnerHome.tsx               Overview home
  AdminHome.tsx               Approvals home
  HrHome.tsx                  People and pay home
  ViewerHome.tsx              Reports home
```

## Operational roles

HR prepares, Admin approves. There is no Finance role: in the small companies Paymeo targets, HR does that work. Existing Finance users become HR in the `simplify_company_roles` migration; existing Admins stay Admin.

| Capability | Owner | Admin | HR | Viewer | Employee |
| --- | --- | --- | --- | --- | --- |
| Manage company, team, system health | Yes | No | No | No | No |
| Activity log | Yes | Yes | No | No | No |
| Read employees | Yes | Yes, account numbers masked | Yes | No | No |
| Manage employees, verify bank details | Yes | No | Yes | No | No |
| See wallet | Yes | Yes | Yes | No | No |
| Fund wallet | Yes | No | Yes | No | No |
| Prepare, submit, retry payroll | Yes | No | Yes | No | No |
| Approve payroll | Yes | Yes | No | No | No |
| Cancel payroll | Yes | Yes | Yes | No | No |
| Read and export payroll and transactions | Yes | Yes | Yes | Yes | No |
| Open, reply to, close support tickets | Yes | Yes | Yes | Read only | No |
| Notifications | Yes | Yes | Yes | Yes | Yes |

## Enforcement

- The backend is authoritative and checks permissions on every protected route.
- Team management target rules are enforced in `backend/src/controllers/team.controller.ts`:
  - `OWNER` may invite or assign `ADMIN`, `HR` or `VIEWER`. Nobody may change an owner or themselves.
- Separation of duties in `approvePayroll` derives eligible approver roles from `getRolesWithPermission('payroll.approve')` (`OWNER`, `ADMIN`). The person who prepared a run may approve it only when nobody else in the company can.
- Financial and people fields are scoped in API responses (`/company/dashboard`, `/company`, `/company/stats`, `/auth/me`, employee account numbers, payroll detail):
  - Wallet balances are returned only with `wallet.read`.
  - Recent transactions, deposit/payout totals, and monthly trends are returned only with `transaction.read`.
  - Department salary totals are returned only with `employee.read`.
  - Full employee account numbers are returned only with `employee.manage`; other roles receive them masked to the last 4 digits.
  - Payroll detail omits employee email and salary for roles without `employee.read`.
- Deposit, transfer, and payroll notifications go to active users holding `wallet.read`.
- Login, registration, and `/auth/me` return the user's effective permissions.

## Adding a capability

1. Add the permission to `backend/src/auth/permissions.ts`.
2. Assign it to the appropriate roles.
3. Protect the backend route with `authorizePermission(...)`.
4. Add the matching frontend and mobile `Permission` type.
5. Update `appNavigation.ts` or wrap controls with `<Can>`.
6. Extend `backend/src/auth/permissions.test.ts` and `backend/scripts/test-role-permissions.ts`.
