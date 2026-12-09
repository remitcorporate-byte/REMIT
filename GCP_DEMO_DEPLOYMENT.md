# Temporary GCP demo deployment

This Paymeo deployment is hosted in the existing `quedium-eap-staging` project
and is isolated under the `paymeo-demo-*` resource prefix.

## Live services

- Web: `https://paymeo-demo-web-885118931429.us-central1.run.app`
- Web alternate Cloud Run URL: `https://paymeo-demo-web-lan6d2dq6a-uc.a.run.app`
- API: `https://paymeo-demo-api-885118931429.us-central1.run.app`
- API readiness: `https://paymeo-demo-api-885118931429.us-central1.run.app/api/v1/ready`

The API `FRONTEND_URL` CORS setting must contain both web origins as a comma-separated value because Cloud Run serves the same frontend from both hostnames.

The API uses the existing Supabase database, Paystack mock mode, and the
in-process payroll queue. It runs with one minimum and one maximum Cloud Run
instance with CPU throttling disabled so the scheduler can continue between
requests. This is a temporary demo topology, not the production Redis/BullMQ
worker topology.

## GCP resources

- Cloud Run service: `paymeo-demo-api`
- Cloud Run service: `paymeo-demo-web`
- Artifact Registry repository: `paymeo-demo`
- Runtime service account: `paymeo-demo-run`
- Web service account: `paymeo-demo-web`
- Secret Manager secrets:
  - `paymeo-demo-database-url`
  - `paymeo-demo-jwt-secret`
  - `paymeo-demo-paystack-secret`
  - `paymeo-demo-paystack-public`

Cloud Build uses the project compute identity
`885118931429-compute@developer.gserviceaccount.com`, which was explicitly
granted `roles/cloudbuild.builds.builder` for these source builds.

## Database migration state

All seven Prisma migrations were applied to the live Supabase database before
deployment. Migrations used Supabase's session pooler on port `5432`; the
application continues to use the transaction pooler URL on port `6543`.

## Remove after the demo

Run these commands only when the demo is finished:

```powershell
gcloud.cmd run services delete paymeo-demo-api --project=quedium-eap-staging --region=us-central1 --quiet
gcloud.cmd run services delete paymeo-demo-web --project=quedium-eap-staging --region=us-central1 --quiet
gcloud.cmd artifacts repositories delete paymeo-demo --project=quedium-eap-staging --location=us-central1 --quiet
gcloud.cmd secrets delete paymeo-demo-database-url --project=quedium-eap-staging --quiet
gcloud.cmd secrets delete paymeo-demo-jwt-secret --project=quedium-eap-staging --quiet
gcloud.cmd secrets delete paymeo-demo-paystack-secret --project=quedium-eap-staging --quiet
gcloud.cmd secrets delete paymeo-demo-paystack-public --project=quedium-eap-staging --quiet
gcloud.cmd iam service-accounts delete paymeo-demo-run@quedium-eap-staging.iam.gserviceaccount.com --project=quedium-eap-staging --quiet
gcloud.cmd iam service-accounts delete paymeo-demo-web@quedium-eap-staging.iam.gserviceaccount.com --project=quedium-eap-staging --quiet
```

After confirming the existing Quedium build pipeline does not use the compute
identity, the temporary builder grant can also be removed:

```powershell
gcloud.cmd projects remove-iam-policy-binding quedium-eap-staging --member="serviceAccount:885118931429-compute@developer.gserviceaccount.com" --role="roles/cloudbuild.builds.builder" --condition=None
```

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
