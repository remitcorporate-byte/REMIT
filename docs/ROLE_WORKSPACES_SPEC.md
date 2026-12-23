# Distinct role workspaces, and a new HR role

Product owner's request: logging in as each role must feel like a different job. Owner must not look like Admin, HR must not look like Admin. Today four roles share one layout with swapped banners and metrics, and Owner and Admin have nearly the same permissions. Distinctness must come from what the role does: different permissions, menu, home content, order and primary action. Not from recolouring the same page.

## DECISION CHANGE, supersedes anything you find in the code
The company roles are OWNER, ADMIN, HR, VIEWER and the reserved EMPLOYEE. FINANCE no longer exists. HR prepares payroll and looks after people. ADMIN is the manager or general manager who decides payroll: approves or cancels, prepares nothing. OWNER is the account holder and can do everything.

The backend is DONE. Do not change anything under `backend/`. Read `backend/src/auth/permissions.ts` and `ROLE_ACCESS.md` for the truth. API facts: `/company/dashboard`, `/company/stats`, `/company`, `/auth/me` return null for fields the role may not see; `/team` rows include `lastActiveAt`. Only OWNER manages the team, and may assign ADMIN, HR or VIEWER. HR never sees an Approve control. ADMIN never sees Prepare, Add employee, Fund wallet or Team. HR and ADMIN cannot call `/team`. An owner cannot approve a run they prepared while someone else can approve, and the API returns 400 with a message; the UI must say who can approve instead of offering a button that fails.

## Web (`frontend/src`)
Split `DashboardPage.tsx` into one home per role under `frontend/src/pages/home/`. Share primitives (Card, table, metric), never a page template. Delete the banner that describes the role to the user, and the `fallbackTrends` fake data. Each role has its own menu order, labels and landing content, defined per role in the navigation config and still filtered by permission.
- **Admin, "Approvals"** (rewrite `AdminHome.tsx`; the approval panel now in `OwnerHome.tsx` belongs here): a decision desk with one job. The run waiting for a decision is one large panel: amount, people, payday, who prepared it, whether the wallet covers it, change against the last completed run, and a Review button that opens the run with Approve and Cancel. More waiting runs queue below. Calm "Nothing needs you today" state otherwise, showing the next payday. Then recently decided runs and any failed transfers. Menu: Home, Approvals, Payroll, People, Transactions, Activity, Support, Settings.
- **Owner, "Overview"** (rework `OwnerHome.tsx` so it no longer opens with the approval panel): the company at a glance. Lead with money position (available, reserved, next payday) and six-month cash movement with a legend, then payroll cost by department, people count, who has access (from `/team`, with Invite teammate), and recent sensitive actions in plain English. Runs waiting for approval are one compact row linking to Approvals. If no active ADMIN exists, that row says the owner approves. Menu: Home, Money, People, Payroll, Approvals, Team, Activity, Support, Settings.
- **HR, "People and pay"** (rewrite `HrHome.tsx`): a working desk, denser than Owner. Order: (1) "Next payday" strip: date, people, total, wallet available, shortfall if any, with primary action Prepare payroll and secondary Fund wallet; (2) two columns: a pipeline of runs by stage (Draft, Awaiting approval, Scheduled, Processing, Failed) with the next action on each, beside a "Needs fixing" list (missing department or position, missing bank details, failed transfers); (3) people: headcount, joiners this month, by department, Add employee. Runs HR prepared show "Waiting for approval". Menu: Home, Employees, Payroll, Wallet, Transactions, Support, Settings.
- **Viewer, "Reports"**: a quiet report: period summary, payroll history table, transactions table, exports at the top. No action buttons that change anything. Menu: Home, Payroll history, Transactions, Support, Settings.

Remove every FINANCE reference from company-role code, types, labels, navigation and copy in web and mobile.

Team, Approvals and Activity become real views, moved out of Settings (Settings keeps profile, company, password, sessions). Settings shows only sections the role may use. The global "Run payroll" header button goes; each home has its own primary action. The team invite form offers only roles that user may assign.

Fix while you are in these files:
- Dismissing or leaving blank the approval-code prompt currently shows "Payroll approved." It must not. Replace `window.prompt` with a proper dialog.
- Light-mode status pills are all grey: Tailwind purges the dynamic `.status-*` classes in `@layer components`. Make them survive the production build.
- Audit actions, statuses and roles must be shown as human words, never `LOGIN_SUCCESS` or `PENDING_APPROVAL`. Remove developer copy such as "Updates the /company backend resource".

### Component library: shadcn/ui
The web app has only hand-made components today. Set up shadcn/ui for Tailwind 3 and React 19: `components.json`, `@/` alias in tsconfig and vite config, `cn` helper, CSS variables. Map its tokens (background, card, primary, muted, border, ring, destructive, plus success and warning) to the existing Paymeo palette for light and for `:root[data-theme="dark"]`; do not ship the default shadcn look, and do not let its base styles change the landing page or `/console`. Components live in `frontend/src/components/shadcn/`. Use them for everything on the role homes, Team, Approvals, Activity and Settings: Button, Card, Badge, Table, Dialog, AlertDialog, Select, Input, Label, DropdownMenu, Tabs, Tooltip, Skeleton, InputOTP (approval code), Sonner (toasts), Checkbox, Sheet. Replace `window.confirm` and `window.prompt` on the pages you touch. Only add components that are used.

## Mobile (`mobile/`)
Same split: per-role tab bar, home and quick actions, using the same names and priorities. Do not show the balance hero to a role without `wallet.read`. Replace FINANCE with HR in types, labels and the team screen, with the same assignable-role rules. Remove the hard-coded 0.67 approval progress bar.

## Look
Keep the Paymeo brand, tokens and both themes. Vary structure and density, not hue. Give each role a home that is recognisable from its layout alone in a thumbnail. No em dashes in copy.

## Done when
`frontend`: `npm run build`. `mobile`: `npx tsc --noEmit`, `npx expo lint`. All pass, and you have re-read the diff against each line here. A database is not available in your sandbox; say what you could not run. Do not commit or push. Do not touch LandingPage, `landing.css`, payroll transfer jobs, or deployment files.
