# Runbook – tester deployment

Operating the tester site during the testing phase. Production launch steps (own Supabase project, verified email domain, legal review) are still open M8 items; see `docs/mvp/DOD.md`.

## Where things are

| What | Where |
|---|---|
| Code | GitHub `Vencanja/vencanja-frontend`, branch `main` (the only branch). |
| Hosting | Vercel team `fbrg141s-projects`, project `uspomena` (root `apps/web`, Node 24, functions in `fra1`). Every push to `main` deploys https://uspomena-kohl.vercel.app. |
| Database, auth, photos | Supabase project `uspomena-staging` (eu-central-1, free plan). |
| Email | Resend, test mode (sender `onboarding@resend.dev`) until a domain is verified. |
| Variables | Vercel → uspomena → Settings → Environment Variables (Production and Preview share the staging values). The full list is in `docs/mvp/ENVIRONMENT.md` §4.1. |

Never paste secret values into chat, issues or commits.

## Health check

`GET https://uspomena-kohl.vercel.app/api/health` → `{"ok":true,"db":"ok"}`. `db:"error"` means the database variables are missing or wrong for that environment.

## Redeploy

- Normal: push to `main`.
- Without a code change (e.g. after changing a variable): Vercel → Deployments → latest → **Redeploy**. Variables apply only to new deployments.

## Logs

Vercel → uspomena → Logs. The Hobby plan keeps runtime logs for **1 hour**, so look up a tester's diagnostic/trace ID soon after the report. Logs are JSON with `requestId` and `traceId`; secrets, tokens and emails are redacted.

## Daily cleanup job

Vercel Cron calls `GET /api/cron/daily` at 01:00 UTC (production only). It sends the 30-day deletion warnings, deletes events past their deletion date (Storage, then database), removes unfinished uploads older than 24 hours and old rate-limit rows. Manual run:

```bash
curl -X POST -H "Authorization: Bearer $CRON_SECRET" https://uspomena-kohl.vercel.app/api/cron/daily
```

The response lists the counts (`warned`, `purged`, …). `401` means a wrong or missing secret.

## Accounts

**Confirm a tester whose confirmation email never arrived** (Supabase → SQL Editor, staging):

```sql
update auth.users set email_confirmed_at = now() where email = 'tester@example.com' and email_confirmed_at is null;
```

**Make someone superadmin** (they must have signed up first; a superadmin uses `/admin` instead of an event):

```sql
update public.profiles set role = 'superadmin' where email = 'owner@example.com';
```

Alternatively `npm run admin:create -- --email <email>` with the staging variables and `ALLOW_ADMIN_CREATE=1` (the script refuses hosted targets without it).

**Reset a password:** superadmin → `/admin` → the account → reset password (shows a new password once).

## Email settings (Supabase → Authentication)

- **URL Configuration:** Site URL `https://uspomena-kohl.vercel.app`; redirect URLs include `https://uspomena-kohl.vercel.app/**`.
- **Hooks → Send Email (HTTPS):** `https://uspomena-kohl.vercel.app/api/hooks/auth-email`. Its secret is `SUPABASE_AUTH_HOOK_SECRET` in Vercel, stored **without** the `v1,` prefix.
- **Providers → Email → Confirm email:** off while Resend has no verified domain (testers sign in right after signup). Turn it back on once a domain is verified.

**Verify a domain (real emails for everyone):** Resend → Domains → add the domain → set the DNS records it shows (SPF, DKIM) → verify. Then set `EMAIL_FROM=Uspomena <noreply@your-domain>` in Vercel, optionally `EMAIL_ALLOWLIST` (comma-separated testers; empty = everyone), redeploy, and turn "Confirm email" back on.

**When Resend is down:** signups and resets fail at the email step (the hook answers an error and Supabase rolls the signup back). Photos-ready notifications report the recipients as failed and stay pending; send them again later from the dashboard.

## Rotating a secret

1. Create the new value at the provider (Supabase API keys, Resend API keys, a new random `CRON_SECRET`, a new Send Email hook secret).
2. Update it in Vercel (Production and Preview), redeploy, check `/api/health` and a signup.
3. Revoke the old value at the provider.

## Database changes

Schema changes go through Drizzle migrations in `packages/api/db/migrations` only. Apply to staging with `DIRECT_URL=<session pooler URL> npm run db:migrate` (port 5432, not the 6543 transaction pooler). Migrations must stay backward compatible with the deployed code (expand first, contract in a later release). Never run `dev:reset` or `db:seed` against staging.

## Backups

The free Supabase plan has no point-in-time recovery. Before a risky migration, export the data (Supabase → Database → Backups, or `pg_dump` with the session pooler URL). Restore drills belong to M8.
