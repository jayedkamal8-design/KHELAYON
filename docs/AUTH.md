# KHELAYON: Authentication (Google + Email verification code)

How sign-in works and what must be configured in Supabase for the email
verification-code flow to work in production.

## 1. Sign-in methods

| Method | Flow | Where |
|---|---|---|
| Google | `signInWithOAuth` → `/auth/callback` exchanges the code for a session | `/login` button (unchanged since launch) |
| Email code | `signInWithOtp` sends a 6-digit code → `/login/verify` → `verifyOtp` | `/login` email form + separate verification screen |

Both end in the same server-verified Supabase session (auth cookies, 30-day
sliding refresh via `proxy.ts`); every protected page re-checks the session on
the server with `getUser()`. Application code never creates profiles or
workspaces — the database creates one `profiles` row and one personal
workspace per auth user automatically, and Supabase enforces one auth user per
email. Signing in with the same email via Google or via code therefore can
never duplicate profiles, workspaces or memberships.

**Security properties (by design):**

- The OTP is handled only by Supabase Auth — we never store, send, compare or
  verify codes ourselves; `verifyOtp` result = a real server session.
- The same "check your email" screen is shown for every address — the UI never
  reveals whether an account exists (`shouldCreateUser: true` lets new users
  sign up by code, same as Google).
- Abuse: a 60-second resend cooldown in the UI on top of Supabase's server-side
  rate limits (per email / per IP) — see below.

## 2. Email template — sending a CODE, not only a magic link

Supabase sends the code email with the **Magic Link** template
(Dashboard → Authentication → Emails → **Magic Link**). By default that
template only shows `{{ .ConfirmationURL }}` (a link). To send a numeric
verification code as the primary content, edit the template to include
`{{ .Token }}`, for example:

```html
<h2>Your KHELAYON verification code</h2>
<p>Use this code to sign in:</p>
<p style="font-size:28px;letter-spacing:8px;font-weight:bold">{{ .Token }}</p>
<p>This code expires in a few minutes. If you didn't request it, ignore this email.</p>
```

Notes:

- `{{ .Token }}` is the 6-digit code Supabase generates — it is only available
  in this template; never try to generate codes yourself.
- Optionally keep `{{ .ConfirmationURL }}` as a secondary "or click here" link —
  it signs the user in with the same code, so it is safe to keep.
- Recommended subject: `Your KHELAYON verification code`.
- The same template serves sign-in and sign-up by code.

## 3. SMTP — required for reliable production delivery

- The **default Supabase SMTP** is for development only: very low send limits
  (a few emails per hour) and frequent spam-folder delivery. Fine on TEST.
- For production, configure **custom SMTP** (Dashboard → Authentication →
  SMTP Settings) with a real provider (Resend, Postmark, SendGrid, Amazon SES
  …) and a verified sending domain (SPF + DKIM). Without it, verification
  emails will be slow, rate-limited or lost.
- Rate limits (Dashboard → Authentication → Rate Limits) govern abuse: the
  defaults already throttle OTP sends per email and per IP. Raise them only
  with the SMTP provider's limits in mind. The app adds its own 60-second
  resend cooldown regardless.

## 4. Checklist for the founder (TEST project first)

1. Authentication → Providers: **Email** enabled (default), **Google** as-is.
2. Authentication → Emails → Magic Link template: paste the code-centric
   template from §2 (with `{{ .Token }}`).
3. (Production only) Authentication → SMTP Settings: custom SMTP + domain auth.
4. Try the 8 checks in `docs/TESTING.md` (email OTP section).

No database migrations or auth setting changes were made by this milestone —
everything above is Supabase Dashboard configuration.
