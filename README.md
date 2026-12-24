# Paymeo

Paymeo is a Nigerian payroll platform that funds company wallets and pays employees through Paystack.

Internal staff use the [Platform Console](docs/PLATFORM_CONSOLE.md) at `/console`. Bootstrap its first Super Admin with `cd backend && pnpm platform:create-admin`.

## Stack

- **Backend:** Node.js, Express 5, Prisma, PostgreSQL, BullMQ, Redis, and Paystack.
- **Web app:** React 19 with Vite and TypeScript.
- **Mobile app:** Expo React Native.

Payroll processing is durable: the API schedules work through BullMQ, Redis-backed workers process transfers, and Paystack references are reconciled after uncertain network responses.

## Install and run

There is no root `package.json`. Install each package separately:

```bash
cd backend
pnpm install
pnpm prisma generate
pnpm dev
```

```bash
cd frontend
pnpm install
pnpm dev
```

```bash
cd mobile
bun install
bunx expo start
```

Configure the backend from [`ENV_TEMPLATE.txt`](ENV_TEMPLATE.txt), including PostgreSQL, Paystack, Redis when using Redis queue mode, `JWT_SECRET`, and a base64 encoded 32-byte `FIELD_ENCRYPTION_KEY`. Authentication uses 15-minute access tokens and hashed, rotating refresh sessions. Set `JWT_ACCESS_TTL`, `REFRESH_TOKEN_TTL_DAYS`, `COOKIE_CROSS_SITE`, `APP_URL`, `BREVO_API_KEY`, `EMAIL_FROM`, and `REQUIRE_APPROVAL_OTP`; production requires Brevo so reset and payroll approval codes are never logged.

## Checks

```bash
cd backend && pnpm build && pnpm test
cd ../frontend && pnpm build
```

To run the auth session and OTP end-to-end checks against a disposable local
Postgres, start Postgres on any local port and point both Prisma URLs at it:

```bash
cd backend
export DATABASE_URL='postgresql://postgres:password@127.0.0.1:55434/paymeo_test?schema=public'
export DIRECT_URL="$DATABASE_URL"
pnpm prisma migrate deploy && pnpm prisma generate && pnpm build
NODE_ENV=test PORT=5055 DATABASE_URL="$DATABASE_URL" DIRECT_URL="$DATABASE_URL" \
JWT_SECRET=local-test-secret FIELD_ENCRYPTION_KEY=BwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwc= \
USE_PAYSTACK_MOCK=true PAYSTACK_SECRET_KEY=sk_test_local_only PAYROLL_QUEUE_MODE=in-process \
AUTH_RATE_LIMIT_MAX=500 GENERAL_RATE_LIMIT_MAX=5000 REQUIRE_APPROVAL_OTP=true \
JWT_ACCESS_TTL=15m APP_URL=http://localhost:5173 SERVER_LOG=/tmp/remit-auth-e2e-server.log \
node dist/server.js > /tmp/remit-auth-e2e-server.log 2>&1 &
until curl -fsS http://127.0.0.1:5055/api/v1/health >/dev/null; do sleep 1; done
pnpm run test:auth-e2e
```

The existing local integration runner can include this check with
`AUTH_E2E=true bash scripts/test-local-supabase.sh` (and accepts its usual
`DATABASE_URL` and `PORT` overrides).

Operational deployment and support notes remain in the root documentation files. Historical architecture documents are in [`docs/archive`](docs/archive/).

## Paymeo custom domain

Production web: https://paymeo.app. API base: https://api.paymeo.app/api/v1.
Set `FRONTEND_URL=https://paymeo.app` (comma-separated with `https://www.paymeo.app` if used),
`APP_URL=https://paymeo.app`, and `EMAIL_FROM=Paymeo <no-reply@paymeo.app>`.
Set frontend `VITE_API_URL=https://api.paymeo.app/api/v1` at build time and mobile
`EXPO_PUBLIC_API_URL=https://api.paymeo.app/api/v1`; keep localhost values for development.

Add the apex and API custom domains to your hosting services and use their supplied
DNS records: A/AAAA or ALIAS/ANAME for the apex as supported by your DNS provider,
CNAME for `api` and optionally `www` pointing to the host-provided targets.
Wait for managed TLS certificates before switching traffic. Do not guess IP addresses.
For Cloud Run, use supported domain mapping or an HTTPS load balancer and its DNS targets.

Use `COOKIE_CROSS_SITE=false`: HTTPS web and API are different origins but the same
site. The production refresh cookie is Secure, HttpOnly, SameSite=Lax, scoped to
`/api/v1/auth` on the API host; no shared cookie Domain is required. Requests must
include credentials and CORS must allow the exact web origin. If retaining unrelated
hosting domains, set `COOKIE_CROSS_SITE=true` (SameSite=None; Secure).

Verify paymeo.app in Brevo and publish the DNS records Brevo supplies at their
specified names. `RESEND_API_KEY` still works as a fallback until `BREVO_API_KEY` is set. Merge SPF policies where necessary rather than publishing
duplicate SPF records. Verify the domain before using the production sender.
