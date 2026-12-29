# KHELAYON: Production infrastructure & cutover runbook

**Status: the live site (khelayon-web.vercel.app) currently runs against the TEST Supabase
project. This document is the plan to separate them. Nothing here has been executed yet —
every step needs a human with dashboard access, and production migrations need explicit
founder approval.**

## 0. Why this cannot be skipped

- The TEST project contains development junk (test users, "Test Cup" tournaments, the
  milestone access-test leftovers). Real launch data must not share a database with experiments.
- Legacy migrations were applied by hand in the SQL editor, so TEST and production could drift.
  The new automated workflow is in `docs/DATABASE_WORKFLOW.md`; its first apply still requires
  the reviewed legacy baseline and explicit TEST verification described in `docs/SUPABASE_SETUP.md`.
- **The repository does not contain the complete schema history.** Milestone 1 (profiles,
  organizations, memberships, tournaments, roles, audit logs) is in `supabase/migrations/`
  (restored 2026-12-18), but the tables created by milestones 2–5 (`entries`, `teams`,
  `team_members`, `participants`, `payments`, `matches`, fixtures/results tables, …) were run
  from chat-delivered SQL in early December and never committed. The **TEST database is
  therefore the schema baseline**, and production is bootstrapped from a dump of it — not by
  replaying the migrations folder.

## 1. Create the production Supabase project

1. In Supabase: **New project** (same region as TEST, e.g. `ap-southeast-1`/Singapore for Dhaka
   latency), strong generated database password (store it in a password manager; never in chat).
2. Note the **Project URL** and **anon/publishable key** (Settings → API).
3. Enable the same auth providers as TEST (Authentication → Providers): Google OAuth + Email
   (magic link / OTP). Add the production redirect URLs (step 3).

## 2. Capture the schema baseline from TEST

On a machine with `psql`/`pg_dump` and the TEST database connection string (Dashboard →
Settings → Database → Connection string, **use the direct connection for a one-off dump**):

```bash
pg_dump "$TEST_DB_URL" \
  --schema-only \
  --no-owner --no-privileges \
  --schema=public --schema=storage \
  --exclude-schema=storage.objects \
  -f khelayon_schema_baseline.sql
```

Notes:
- `--schema-only` copies **no data** — test users and test tournaments never reach production.
- `storage.objects` is excluded because object *policies* are recreated by the app migrations;
  bucket rows (`storage.buckets`) are kept so the `avatars` / `orgs` / `tournaments` / banners
  buckets exist. After the load, verify bucket policies in the dashboard (step 5).
- **Review the file before loading it.** It is the definitive shape of the database; if anything
  in it surprises you, TEST has drifted from the docs and must be reconciled first.
- Store a copy of this file outside git if it feels sensitive; a schema-only dump contains no
  user data and is safe to keep, but it is not required in the repository.

Load into production (production connection string):

```bash
psql "$PROD_DB_URL" -f khelayon_schema_baseline.sql
```

Then verify (run in the production SQL editor):

```sql
select table_name from information_schema.tables
 where table_schema = 'public' order by 1;
-- expect: organizations, tournaments, entries, teams, team_members, participants,
-- payments, matches, group_fixtures, platform_admins, plans, subscriptions, ...
```

## 3. Environment variables (Vercel)

| Variable | Where | Notes |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | browser + server | production project URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | browser + server | the publishable/anon key of production |
| `SUPABASE_SECRET_KEY` (if used by any server action) | server only | never `NEXT_PUBLIC_*`, never in git |
| `ADMIN_BOOTSTRAP_SECRET` | server only, temporary | only while running the one-time admin bootstrap (docs/ADMIN_LAUNCH.md), then remove |
| `NEXT_PUBLIC_SITE_URL` (if introduced) | browser | `https://khelayon-web.vercel.app` or the final domain |
| `BREVO_API_KEY` | server only | Brevo SMTP API key (Settings → SMTP & API → API keys). Enables scorekeeper invitation emails |
| `BREVO_SENDER_EMAIL` | server only | a sender address **verified in Brevo** (Settings → Senders & IP). Without it no email is sent and the UI stays link-only |
| `BREVO_SENDER_NAME` | server only | optional display name (default `KHELAYON`) |

### Email delivery (Brevo)

- The app emails scorekeeper invitation links through Brevo's transactional API
  (`api.brevo.com/v3/smtp/email`). The API key is read only in server code
  (`web/src/lib/brevo.ts`); it is never sent to the browser and never logged.
- **Honesty rule:** the UI says an invitation was emailed only after Brevo
  accepted the message (HTTP 2xx). If the key/sender is missing or the send
  fails, the UI says exactly that and always keeps the copyable one-time link.
- Verify in Brevo: sender address confirmed (SPF/DKIM for your domain), then
  send yourself a test invitation and check the message arrives and the link
  works.
- If `BREVO_API_KEY`/`BREVO_SENDER_EMAIL` are absent, the feature degrades to
  link-only delivery — nothing breaks.

- Vercel → Project → Settings → Environment Variables: set them for **Production** (and
  Preview as needed), then redeploy.
- Supabase → Authentication → URL Configuration: Site URL = `https://khelayon-web.vercel.app`,
  and the same URL under Additional Redirect URLs (plus any preview URLs you trust).
- Google Cloud Console OAuth client: add `https://khelayon-web.vercel.app` to **Authorized
  JavaScript origins** and `https://khelayon-web.vercel.app/auth/v1/callback` to **Authorized
  redirect URIs**.

## 4. Data policy

**Do not copy TEST rows into production.** The only data worth copying by hand:
- `plans` rows (pricing) — these are configuration; copy deliberately after review, or set them
  up again in the Super Admin pricing screen.
- Storage objects for the **real** organization's branding once it exists — uploaded fresh
  through the app, never copied from TEST.

Create the production Super Admin with the one-time bootstrap in docs/ADMIN_LAUNCH.md.

## 5. Post-cutover verification (must pass before announcement)

1. Sign up with a fresh email (magic link) → personal workspace appears, exactly once.
2. Google sign-in round trip.
3. Create tournament → banner upload works → publish → public page + QR render with the
   production URL.
4. Register a team with members + logo → confirmation shows reference + payment info.
5. Approve the registration → status updates.
6. `/admin` refuses a normal account; the bootstrap account can open it.
7. From an incognito window: no draft tournaments, no phone numbers, no emails visible.
8. Error monitoring: check Vercel → Deployments → Functions logs after each step.

## 6. Backups & recovery

- Supabase → Database → Backups: confirm the automatic daily backup is on (Pro plan) or
  schedule a weekly `pg_dump --data-only` cron on a trusted machine if on Free.
- Keep the latest `khelayon_schema_baseline.sql` — it rebuilds an empty environment in minutes.
- Recovery drill (before launch): spin a scratch project, load the baseline, confirm the app
  boots against it.

## 7. Rollback plan

- **App:** Vercel → Deployments → promote the previous deployment (instant).
- **Schema:** migrations are additive; a bad migration is rolled forward with a fix migration
  (the project's standing practice), not rolled back. Never run destructive SQL on production
  without a backup taken the same hour.
