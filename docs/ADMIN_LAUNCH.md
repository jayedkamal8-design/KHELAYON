# KHELAYON: Super Admin — launch & bootstrap runbook

How to make **your own existing account** the first Super Admin, exactly once, and how the admin
area is protected. No email is hardcoded anywhere and no admin account is ever created by the app —
the account must already exist (you sign in with it).

## 1. One-time setup (in order)

1. **Set the deployment secret.** In Vercel → Project → Settings → Environment Variables add
   `ADMIN_BOOTSTRAP_SECRET` = a long random string (e.g. `openssl rand -hex 24`), for the
   Production environment. Deploy/redeploy so it is live. The secret exists **only** on the
   server: it is never rendered into any page, never sent to the browser, and must never be pasted
   into chat, issues or commits.
2. **Run the pending migrations on the TEST Supabase project first** (SQL editor, in filename
   order) — see TESTING.md for the exact list. Then, after TEST passes, run them on the
   Production project.
3. **Sign in** to the site with your normal account.
4. **Open `/admin-setup`.** The page shows the exact account that will be promoted (display name,
   email, user id) and asks for:
   - the setup secret (`ADMIN_BOOTSTRAP_SECRET` value — compared server-side, constant-time), and
   - the word `GRANT` typed into the confirmation box.
5. Press **“Make this account Super Admin.”** You land in `/admin`.
6. **Remove `ADMIN_BOOTSTRAP_SECRET`** from Vercel and redeploy (optional but recommended).

## 2. Why this is one-time and cannot be abused

- The grant runs `admin_bootstrap_grant(your_user_id)` (SECURITY DEFINER). It **refuses outright if
  any row exists in `platform_admins`** — the route is permanently dead after the first admin, even
  if the secret is still configured.
- It only accepts the user id of the **signed-in** account (checked against `auth.uid()`), so a
  stolen secret alone cannot promote someone else while you are not signed in as them.
- There is no UI or API for an ordinary user to claim admin. Membership lives only in the
  `platform_admins` table.

## 3. Adding more Super Admins later

The bootstrap cannot run again by design. Additional admins are granted only from the Supabase SQL
editor (project owner access):

```sql
select public.grant_platform_admin('second-admin@example.com');
```

Revoke with `select public.revoke_platform_admin('second-admin@example.com');` (both are audited).

## 4. The admin area

All routes under `/admin` are gated server-side (layout + every action + every RPC checks
`is_platform_admin()`); non-admins are redirected and get nothing from the API layer.

| Section | What it does |
|---|---|
| Overview | Real totals and recent activity (no invented metrics) |
| Users (All / Organizers / Players tabs) | Search, profiles & roles, suspend/restore, grant/revoke Premium |
| Organizations | Every workspace with owner, members, tournament counts |
| Tournaments | All tournaments, organizer email search, detail + archive/delete with safeguards |
| Subscriptions | Every subscription row with owner and status |
| Pricing & plans | Plan editor, promo/pricing controls |
| Storage usage | Media-bucket totals by class, per-plan limits, what storage costs (below) |
| Reports & moderation | User-filed profile/match reports; resolve/dismiss (audited) |
| Activity log | Audit trail of admin + platform actions |
| Platform settings | Bootstrap state, how to grant further admins, where the knobs live |

## 5. Storage: what increasing capacity actually means

Binaries live in Supabase **Storage** (bucket `media`); PostgreSQL stores only paths/metadata.
Supabase bills every GB-month of storage (Pro includes an allowance, currently 50 GB, then
per-GB overage) — **raising plan limits is not free capacity**. Practical controls already in
place: banners are capped at 1600×900 WebP with 640×360 thumbnails for cards, replaced/deleted
files are cleaned up automatically, uploads are quota-checked per plan (`plan_limits.storage_mb`),
and storage policies force each upload into its own tournament's folder. Adjust per-plan limits in
SQL (`plan_limits.storage_mb`) after looking at `/admin/storage`, not by raising the bucket.
