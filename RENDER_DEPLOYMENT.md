# Paymeo Render Deployment

The repository contains a Render Blueprint at `render.yaml` for:

- `remit-web`: React/Vite static site
- `paymeo-api`: Express API
- `paymeo-payroll-worker`: BullMQ payroll worker

The API and worker use paid `starter` instances. A background worker cannot use
Render's free instance type, and a payroll API should not spin down between
requests.

## Before creating the Blueprint

1. Push the deployment commit to the GitHub repository Render will connect to.
2. Rotate the Redis credential that was shared during local testing.
3. Set that Redis database's eviction policy to `noeviction`, as BullMQ
   requires.
4. Keep the Supabase project and Paystack credentials available.

## Blueprint secret values

Render prompts for values marked `sync: false`.

### API (`paymeo-api`)

- `FRONTEND_URL`: the final static-site origin, for example
  `https://paymeo.app` (no trailing slash)
- `DATABASE_URL`: Supabase pooled runtime connection string
- `DIRECT_URL`: Supabase direct/session connection string used by Prisma
  migrations
- `PAYSTACK_SECRET_KEY`: Paystack secret key
- `PAYSTACK_PUBLIC_KEY`: matching Paystack public key
- `REDIS_URL`: the rotated TLS Redis connection string

`JWT_SECRET` is generated independently by Render.

### Worker (`paymeo-payroll-worker`)

Set `DATABASE_URL`, `DIRECT_URL`, `PAYSTACK_SECRET_KEY`,
`PAYSTACK_PUBLIC_KEY`, and `REDIS_URL` to the same values used by the API.
The worker does not serve HTTP traffic.

### Frontend (`remit-web`)

- `VITE_API_URL`: the deployed API base URL, for example
  `https://api.paymeo.app/api/v1`

Because Vite embeds this value at build time, redeploy the static site after
changing it.

## Create and verify

1. In Render, choose **New > Blueprint** and connect the GitHub repository.
2. Select `render.yaml`, review the two paid `starter` services, enter the
   prompted values, and apply the Blueprint.
3. Confirm `GET https://api.paymeo.app/api/v1/health` returns HTTP 200.
4. Confirm `GET https://api.paymeo.app/api/v1/ready` reports both the database and
   queue as connected.
5. Open the static-site URL and perform a login.
6. Configure Paystack's webhook URL:
   `https://api.paymeo.app/api/v1/webhooks/paystack`.
7. Run a test-mode payroll and confirm the API queues it and
   `paymeo-payroll-worker` completes it exactly once.

Do not switch Paystack to live mode until the readiness endpoint, webhook
signature validation, and a test-mode payroll all pass on Render.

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

Verify paymeo.app in Resend and publish the SPF and DKIM records supplied by Resend
at their specified names. Merge SPF policies where necessary rather than publishing
duplicate SPF records. Verify the domain before using the production sender.
