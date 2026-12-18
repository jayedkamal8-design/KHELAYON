# KHELAYON: Authentication (Google + Email magic link)

How sign-in works and what needs to be configured in Supabase. The email flow
uses **Supabase's native magic link** with the **default email service** — no
custom SMTP, no custom domain, and no email-template editing required.

## 1. Sign-in methods

| Method | Flow | Where |
|---|---|---|
| Google | `signInWithOtp`-independent `signInWithOAuth` → `/auth/callback` exchanges the code for a session | `/login` button (unchanged since launch) |
| Email link | `signInWithOtp` (native magic link, default template) → user clicks the emailed link → `/auth/callback` exchanges the code for a session | `/login` email form → "Check your inbox" screen |

Both methods end in the same place: `/auth/callback` calls
`exchangeCodeForSession` server-side and the session lands in the standard
auth cookies (30-day sliding refresh). Application code never sees or trusts
the emailed token.

## 2. Why no template / SMTP configuration

`signInWithOtp` sends Supabase's built-in **Magic Link** email as-is: the
email contains a "Confirm sign-up"/sign-in button built from
`{{ .ConfirmationURL }}`. Clicking it performs the verification at Supabase
and lands on `/auth/callback`. We therefore do **not** need `{{ .Token }}`,
a custom template, custom SMTP, or a purchased domain — the flow works out of
the box on the default email service.

The app-side UX matches this flow: "Send sign-in link" → "Check your inbox and
click the sign-in link to continue." → resend link with a 60-second cooldown.

## 3. Known limits of the default email service (accepted for launch)

- **Rate limit**: a few emails per hour per address (Supabase project cap).
  The app maps `over_request_rate_limit` to a friendly "too many requests"
  message and enforces its own 60s resend cooldown on top.
- **Deliverability**: mail is sent from a Supabase-owned domain and may land
  in spam folders occasionally.
- **Not customizable**: sender name/address and template text are fixed.

**Optional later upgrade (not required):** configuring custom SMTP in
Authentication → Providers → SMTP unlocks template editing (show a code via
`{{ .Token }}`), a branded sender, and reliable production deliverability.
Nothing in the app needs to change if/when that is done.

## 4. `?next=` — intended destination (for public tournament registration)

A user who starts signing in from a tournament registration page must land
back there afterwards. Entry points link to `/login?next=/t/<slug>/…` and the
value is preserved through the whole flow:

- `/login` passes it into `emailRedirectTo` (`/auth/callback?next=…`) and
  into Google's `redirectTo`.
- `/auth/callback` honours it after the session exchange.
- Validation (`web/src/lib/safeNext.ts`): **same-origin relative paths only** —
  absolute URLs, `//host`, backslash tricks and control characters are
  rejected (open-redirect safe), falling back to `/dashboard`.

## 5. Error handling

| Case | Behaviour |
|---|---|
| Expired or already-used link | Supabase bounces to `/auth/callback?error_code=otp_expired` → `/login?error=expired` with "That sign-in link expired or was already used. Send a new one to continue." |
| Invalid link | Same path with `error=invalid` wording |
| Resend too soon | Button disabled with a 60s countdown |
| Supabase rate limit | Friendly "too many requests" message (`describeOtpError`) |
| Network failure | Friendly "network problem" message |
| Wrong email type | Never reveals whether an address has an account — every address gets the identical "Check your inbox" confirmation |

Security invariants: no custom passwordless auth, no self-stored or
self-compared codes, server-verified session only, secrets server-side,
authorization/RLS unchanged, no app-side profile or workspace creation (DB
automation is idempotent — same email = same account, so Google + email can
never duplicate profiles or memberships).

## 6. Founder checklist

1. **TEST project first** (always).
2. Authentication → **URL Configuration**: set the Site URL to the real site
   and add every deployed origin (production + previews) to the Redirect URLs
   allow-list. **This is the only required setting.**
3. Walk the matrix in `docs/TESTING.md`.
