# KHELAYON: Release checklist — controlled public launch

Prepared 2026-12-18 (final stabilization pass). Every "passed" item below was executed and its
output inspected; everything else is explicitly not done.

## 1. Completed features (implemented + reviewed in this pass)

- [x] **Authentication:** Google sign-in, Supabase email magic-link/OTP, callback + redirect
      handling (`/login/verify`, safe next-path handling), 30-day sliding sessions, logout.
- [x] **Organizer workflow:** personal workspace on signup (DB trigger), tournament create/edit/
      publish, banner studio, public URL + QR, entries list/approve/reject/waitlist, manual +
      paste entries, squads/rosters, fixtures (round robin, single elimination, groups +
      qualifiers, custom groups + custom matches), results (football/cricket/badminton quick
      entry, walkovers, retirements, penalty shootouts, result correction), standings,
      match centre + live console, CSV export, payment records, settings.
- [x] **Participant workflow:** discover published tournaments, register individual/pair/team,
      create a team with roster + optional logo, real registration reference, confirmation page
      with status + organizer-configured payment instructions (or "no payment required" /
      "not provided yet"), duplicate-registration prevention.
- [x] **Payment configuration:** Free/Paid, fee + currency, multiple methods (bKash/Nagad/
      Rocket/bank/cash/other) with account type + instructions, payment-required-before-approval.
- [x] **Super Admin:** one-time bootstrap (server-enforced, refuses after first admin), user +
      tournament search, subscriptions grant/revoke, pricing + 30-day promo, storage usage,
      audit trail. Admin actions run through SECURITY DEFINER RPCs.
- [x] **Brand identity:** original logo + logo-derived palette (PR #33).

## 2. Tests actually passed (run 2026-12-18, output inspected)

| Gate | Result |
| --- | --- |
| `npm test` (node --test) | **70/70** — validation, registration/roster rules, payment config, standings + tie-breakers, result rules (football/cricket/badminton), fixture generation invariants, QR round-trip + safe URLs, auth OTP classification, CSV export, static DB-policy regression suite |
| `tsc --noEmit` | **0 errors** |
| `eslint src tests` | **0 problems** (the previous 12-error baseline is fixed) |
| `next build` | **clean** — all routes generate |
| Migration SQL (pglast) | all committed migrations parse |

**Not run (no live DB / browser in the build sandbox):** the live SQL access-rule scripts in
`supabase/tests/`, real-device QR scans, browser E2E. These are listed in §6.

## 3. Security checks completed

- [x] No secrets / `service_role` in frontend code (enforced by `migrationPolicy.test.ts`).
- [x] Every SECURITY DEFINER function pins `search_path` (enforced by test).
- [x] `public_registration` exposes no phone numbers or emails (enforced by test).
- [x] Admin RPCs never granted to `anon`/`public` (enforced by test).
- [x] Organizer actions scoped through `getOwnTournament` (cross-org access rejected server-side).
- [x] Storage: uploads restricted to the caller's own folder (`avatars/{uid}`, `orgs/{uid}`,
      `tournaments/{uid}`); public reads limited to published-tournament paths.
- [x] Duplicate registrations serialize on an advisory lock (enforced by test).

## 4. Migrations — TEST project

- [x] Applied through `20261226000000_team_registration_payment.sql` (all boxes, incl. the
      drop-first fix for the 8-arg `register_online` wrapper).

## 5. Migrations still pending

- [ ] **Production:** nothing applied yet — bootstrap from the TEST schema dump first
      (`docs/PRODUCTION.md` §2), then only future migrations.
- [ ] Repository migration history is **incomplete by construction** (milestones 2–5 DDL was
      never committed; recovered 0001/0002 restore the milestone-1 baseline). Documented in
      `docs/PRODUCTION.md` §0.

## 6. Manual checks required (before/with launch)

- [ ] Real-device QR scan → registration round trip (TEST, then production).
- [ ] Full organizer journey in a browser on mobile width: create → publish → approve →
      fixtures → result → standings.
- [ ] Google OAuth + magic-link round trips on the production domain.
- [ ] Payment instructions appear exactly as configured; a no-logo team shows no placeholder.
- [ ] `supabase/tests/*.sql` scripts re-run on TEST (they are the only live RLS checks).
- [ ] Backup enabled on the production project (or scheduled dump).

## 7. Production configuration required

See `docs/PRODUCTION.md` — new Supabase project, schema baseline dump, Vercel env vars,
OAuth redirect URLs, admin bootstrap, backup policy.

## 8. Known limitations (launch scope)

- Detailed live scoring: football has a full event console; **cricket and badminton use quick
  result entry** (scores/outcomes/games), not ball-by-ball or rally-by-rally consoles. The UI
  must not claim otherwise.
- Notifications are not implemented (no email/push for approval or payment status changes).
- Payment **verification is manual** (organizer records payments in the dashboard); nothing is
  auto-marked as paid.
- The live site remains on the TEST database until `docs/PRODUCTION.md` is executed.
- Link-only scorekeeper mode (future) must stay scoped and revocable — see KNOWN_ISSUES.md.
