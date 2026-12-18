# KHELAYON: Testing

**Status (2026-12-18):** the application has a 70-test automated suite (`web/tests/`,
`npm test`) covering validation, registration/roster rules, payment configuration, standings
and tie-breakers, result rules for football/cricket/badminton, fixture generation invariants,
QR round-trip and safe URL building, auth OTP error classification, CSV export, and a static
database-policy regression suite (SECURITY DEFINER `search_path`, RLS enablement, secret scan,
public-reader privacy, admin grant hygiene). Gates: `tsc --noEmit` 0 errors, `eslint src tests`
0 problems, `next build` clean. The live SQL access-rule scripts in `supabase/tests/` are run
by hand on the TEST project (see the log below) — the only checks that need a real database.
Browser E2E and real-device QR scans are manual (release checklist §6).

## Principles
- A feature is not finished until it is tested and the result is inspected.
- A test is reported as passed only if it was actually run and the output checked.
- Anything that could not be run is listed as **unverified** in KNOWN_ISSUES.md.

## Planned test types
1. **Rule tests:** fixture generation, standings, tie-breakers, progression. Cricket rules are tested separately.
2. **Permission tests:** each role can do only what it should, checked on the server.
3. **Database access tests:** users cannot read or change data outside their scope.
4. **Manual walkthroughs:** step-by-step checks, especially registration and scoring.
5. **Mobile checks:** public pages and scoring on small screens.
6. **Pilot:** a real tournament with real organizers.

## Test log
### 2026-12-06: Milestone 1 database access rules (TEST Supabase project)
- **What was run:** migrations 20261206000000 (tables, rules) and 20261206000100 (grants), then `milestone1_access_tests.sql`.
- **First run:** failed with "permission denied for table organizations". Cause: the first migration did not grant table permissions to signed-in users. Fixed by migration 0002.
- **Second run:** the results table was hidden because the script ended with ROLLBACK. Script corrected.
- **Final result:** 13 of 13 checks PASS (setup, plus 12 access checks): users only see their own workspace; creators become tournament owner; another user cannot see drafts, create tournaments in someone else's workspace, grant themselves roles, rename others' tournaments or write to audit_logs; visitors see published tournaments only.
- **Limits of this test:** run in SQL with simulated roles, not through a real app login. Not covered yet: organization membership changes, deleting role assignments, updates by managers, organization renaming, the create_organization function, public-field restrictions. Not yet run on any live project.


### 2026-12-08: Website to test database connection
- **What was run:** local `npm run build` (found one error, fixed), then Vercel deployment.
- **Result:** the live home page displayed "Database connected (1 published tournaments)", matching the one published test tournament left by the access tests. Reported by the founder; not independently checked.
- **Limits:** only a public read of published tournaments was exercised. No sign-in, no writes, no automated tests yet.

### 2026-12-10: Tournament details (migration 0004), TEST Supabase project
- **What was run:** `20261210000000_tournament_details.sql`, then `milestone2_tournament_tests.sql`.
- **Result:** 15 of 15 checks PASS on the first run (setup; valid creation with all new fields; rejection of football with pair entries, unknown format, negative fee, deadline after start, over-long description, padded name; owner can edit; another user cannot edit or create in someone else's workspace; the unfiltered published-tournament read is visible to others while a workspace-filtered list is not; creation and edits write audit entries).
- **Limits:** SQL with simulated roles, not through the website. The website does not use the new fields yet. Not run on any live project.

### 2026-12-11 to 12-13: registration, fixtures and results
- **Registration (migration 0005, milestone3_registration_tests.sql, 30 checks):** reported by the founder as passing on the TEST project, along with the registration screens. Not independently verified by Claude.
- **Fixtures (migration 0006, milestone4_fixtures_tests.sql, 29 checks):** reported by the founder as passing on the TEST project, along with the fixtures screens. Not independently verified by Claude.
- **Results (migration 0007, milestone5_results_tests.sql, 30 checks):** written, NOT YET RUN.
- **Offline logic checks run by Claude (no database, no browser):** 31 on tournament validation and formatting; 43 on payment status, entry and payment validation; 484 on the fixture generator (round robin and knockout for 2 to 33 entries, determinism, byes, bracket links); 16 on fixture display; 66 on result rules, retirements, standings for all three sports and result text (re-run in full after fixing the retirement scoring bug).
- **Type checks:** all batches type-check against stubbed framework types. Real `npm run build` runs were done by the founder, not by Claude.
- **Limits:** SQL tests simulate users inside the database. There are no automated browser tests. Mobile and visual checks are manual.

### 2026-12-14: live scoring (batch F)
- **Migration 0008 and milestone6_live_tests.sql (39 checks):** written, NOT YET RUN.
- **Offline checks run by Claude:** 41 on football live logic (score from events, own goals, cards, substitutions, clock and added time, period transitions, extra time, shootouts, finishing into a result); 9 on the live data loader. All passed (one expected value in a test was wrong by one minute and was corrected; the code was right).
- **Type check:** the whole project, with batch F, type-checks against stubbed framework types.

### 2026-12-14: lineups, match settings, on-field rules (batch G, migration 0009)
- **What was run:** nothing on the database yet. Migration `20261215000000_lineups_and_match_settings.sql` and `supabase/tests/20261215000000_milestone7_lineups_tests.sql` (42 checks, 00-41) were written and parse-checked with pglast (top-level SQL: 29 statements; all five plpgsql function bodies parse).
- **First run:** NOT YET RUN. On the TEST project, in order: paste migration 0009 (expect "Success. No rows returned"), then run the M7 script (needs `alice@khelayon.test` and `bob@khelayon.test`; it cleans `M7 test%` data first; the last statement prints the results table). Expect 42 rows, all PASS. Do not re-run `milestone6_live_tests.sql` after 0009.
- **Limits:** parse-checked only. Column names, RPC signatures and the `public_live_match` payload were verified against the web code and the test script, not against a live database. The claim lock inside event recording is not covered by this test (see KNOWN_ISSUES).

### 2026-12-14: milestone 7 result and batch G web checks
- **M7 result:** the founder ran migration 0009 and the M7 script on the TEST project and reported "nothing failed" — 42 of 42 checks PASS (reported, not independently verified here; no run log pasted).
- **Batch G web checks:** `tsc --noEmit` passes; eslint on the touched files adds no new errors (the 3 remaining are the pre-existing setState-in-effect pattern). `next build` could not run in this environment because fonts.googleapis.com is unreachable (network restriction); run it before deploying, as with previous batches.
- **Not covered:** browser walkthrough of tap scoring, share and goal alerts (manual, mobile too); the scoring-claim lock inside add_match_event remains untested (see KNOWN_ISSUES).

### 2026-12-15: batch H paste entry
- **What was run:** `tsc --noEmit` clean; eslint clean on `bulkEntry.ts`, the paste page/form/action and the entries page.
- **Result:** code written, NOT YET exercised in a browser. Manual walkthrough pending: paste a multi-column block, a single column of names, a row with an error, a duplicate of an existing entry.
- **Limits:** no automated tests; the server re-validates everything the preview shows.

### 2026-12-15: match schedule + bulk squad paste
- **What was run:** `tsc --noEmit` clean; eslint on all touched files → 0 new errors (6 pre-existing in untouched PaymentForm/ResultForm/LiveConsole/live page); migration 0010 parsed with pglast (`parse_sql` + `parse_plpgsql` bodies).
- **Result:** code written, NOT YET exercised in a browser; migration NOT YET RUN. After running 0010 on TEST: generate fixtures with a start time, check the fixtures list shows times, edit one match's time, then paste a squad list (including a deliberate duplicate) on a team entry.
- **Limits:** no automated tests; the server re-validates what the previews show.

### 2026-12-15: group stage (groups + qualifiers) — migration 0011
- **What was run:** `tsc --noEmit` clean; eslint on all touched files → 0 new errors (2 pre-existing: EditTournamentForm setState-in-effect, live/page.tsx Date.now); migration 0011 parsed with pglast (`parse_sql` + `parse_plpgsql` body).
- **Result:** code written, NOT YET exercised in a browser; migration NOT YET RUN. After running 0011 on TEST: create a tournament with format "Group stage" (Edit → Group settings: groups 2–8, qualifiers 1 or 2), generate fixtures, check matchdays carry Group badges and the knockout shows "Winner of Group A", confirm all group results, press "Fill the knockout from the group tables", then check the standings page shows one table per group.
- **Limits:** no automated tests; group tables and the advance step reuse the same `computeStandings` tie-breakers as the standings page. Public pages (`/t/[slug]`) do not show group labels yet (DB-side `public_fixtures` unchanged).

### 2026-12-15: global dashboard pages (sidebar box made workable)
- **What was run:** `tsc --noEmit` clean; eslint clean (0 problems) on the new pages, shared loader, layout and overview.
- **Result:** code written, NOT YET exercised in a browser. After deploy: sidebar "Across all tournaments" links open Fixtures / Match centre / Standings; Overview "Across all tournaments" cards do the same (mobile path).
- **Limits:** no automated tests; match rows use the same `SAVED_MATCH_COLUMNS`/`entryName` as the tournament pages.

### 2026-12-15: FIX — group-stage tournament creation rejected by the DB
- **Reported:** "The tournament could not be saved. Please try again" when creating a tournament with the Group stage format. Root cause: `tournaments.format` has a check constraint allowing only `single_elimination`/`round_robin` (documented in DATABASE.md §"New tournaments columns"), so inserting format `groups` fails with a check violation (23514), which the create action maps to that generic message.
- **Fix:** migration 0012 drops the old whitelist (by name and by any check mentioning the old values) and re-adds it with `groups`; `createTournament` now also `console.error`s the real code/message for Vercel logs.
- **Gates:** migration parsed with pglast (`parse_sql`). NOT YET RUN — run on TEST, then production.

### 2026-12-15: edit-save failure logging + sporty loader
- **Reported:** "Your changes could not be saved. You may not have permission to edit this tournament." on Edit → Save (source: `updateTournament` generic DB-error path). The edit page itself loads (it selects `TOURNAMENT_COLUMNS` including `group_count`), so the columns exist — the UPDATE itself is rejected or RLS-filtered. Real reason unknown until seen in logs: `updateTournament` now `console.error`s code + message ("updateTournament failed:") for Vercel.
- **Loader:** new `components/Loading.tsx` — bouncing, spinning accent ball (`kh-ball` keyframes in globals.css, reduced-motion safe) — replaced the plain "Loading..." Suspense fallback on 17 pages.
- **Gates:** `tsc --noEmit` clean; eslint on `src/app` + Loading → 9 errors, ALL pre-existing (EditTournamentForm, PaymentForm, NewEntryForm, ResultForm, LiveConsole ×2, live/page, NewTournamentForm), 0 new.
- **Open:** waiting on the Vercel log line (or a retry that succeeds).

### 2026-12-15: FIX — group settings save denied by column grants (migration 0013)
- **Root cause of "Your changes could not be saved. You may not have permission to edit this tournament.":** the base schema grants SELECT/UPDATE on `tournaments` **column by column** — proven by migration 0009, which had to add explicit `grant select/update (match_minutes, ...)` for the same reason. Migration 0011 added `group_count`/`qualify_per_group` without grants, so the edit page (SELECT) loads but the UPDATE that sets those columns is permission-denied (42501).
- **Fix:** migration 0013 grants select/update on both columns to `authenticated` (same pattern as 0009). Parsed with pglast. NOT YET RUN.
- **Prediction to verify:** editing a non-groups tournament already saves; groups saves work after 0013. If not, the Vercel `updateTournament failed:` line (live since PR #8) carries the real reason.

### 2026-12-15: FIX — group fixture creation bypasses create_fixtures (migration 0014)
- **Reported:** "The fixtures could not be saved. You may not have permission to create fixtures." (the non-23505 path of `createFixtures`). All four earlier migrations are provably in (the fixtures page renders, which selects their columns), so the failure is inside `create_fixtures()` itself — most likely it rejects group payloads (knockout slots have null entries AND null sources until the groups finish) or whitelists formats. Its source is not in this repo.
- **Fix:** migration 0014 adds `create_group_fixtures(p_tournament, p_matches)` — our own SECURITY DEFINER function with the same validations (assigned role/creator, refuses existing fixtures, entries must be approved and belong), inserting group labels + qualifier codes directly and resolving source references in a second pass; audited `fixtures.create`. The action routes format `groups` to it (labels/qualifiers travel in the payload, so the post-create `set_match_slots` step is gone), surfaces P0001 messages verbatim, and logs the real rpc error to Vercel.
- **Gates:** pglast (`parse_sql` + plpgsql body) OK; tsc clean; eslint clean. NOT YET RUN.

### 2026-12-15: custom fixtures (groups + manual matches) + loader v2 — migration 0015
- **What was run:** `tsc --noEmit` clean; eslint clean (0 problems) on fixtures page/actions/cards, fixtureGenerator, tournamentMeta, Loading; migration 0015 parsed with pglast (`parse_sql` + plpgsql body).
- **Custom fixtures:** `tournaments.custom_groups` jsonb map (grants included — 0013 rule) + `add_custom_match(home, away, label, group)` (same-label rounds join, else next round; approved-entries check; audited `match.custom_add`). UI: CustomGroupsCard (per-entry A–H selects, save/clear) drives the preview and creation; AddMatchCard (home/away/label/group) on both the preview and saved branches. Generator honours `customGroups` (actual letters preserved for badges/qualifier codes).
- **Loader v2:** ball rolling across a dashed pitch strip + stepped ellipsis (`kh-roll`/`kh-dots`, reduced-motion safe) replaces the bounced ball.
- **Result:** NOT YET RUN / deployed. ⚠️ `TOURNAMENT_COLUMNS` now selects `custom_groups` — **run migration 0015 BEFORE merging this PR** or every tournament page breaks with a missing-column error.


## 2026-12-19: group fixtures save (0014 + 0016)

| # | Step | Expected |
|---|------|----------|
| 1 | Run migrations 0014 (optional, dropped by 0016), 0015, 0016 on TEST | No errors |
| 2 | Fixtures page → create group fixtures | Fixtures appear (group table + qualifiers) — no toast |
| 3 | If any error occurs | Toast shows the **real** SQL message (no more generic permission wording) |
| 4 | Custom groups → Save groups → create | Preview keeps your letters (A, C, …) on badges and A1/B2 codes |
| 5 | Add Match → save | New match appears under its round label |


## 2026-12-19: Batch L — skeletons, pagination, session persistence
| # | Step | Expected |
|---|------|----------|
| 1 | Sign in, close the browser completely, reopen later (within 30 days) | Still signed in |
| 2 | Navigate dashboard → tournaments → detail | Skeleton shimmer while data loads |
| 3 | Entries with >20 entries | "Showing 1–20 of N", page numbers, prev/next; summary still totals ALL entries |
| 4 | Change "Per page" to 50 | List re-renders, ?size=50 in URL |
| 5 | ?page=999 on a list | Clamps to the last page (no empty screen) |

## 2026-12-14 · Live scoring corrections (PR #21 + P0) — run on TEST

Migration: `20261220000000_result_edit_and_goal_cancel.sql` (TEST first). Requires two accounts: the tournament owner/manager and a second person as scorekeeper.

| # | Steps | Expected |
|---|-------|----------|
| 1 | Kick off a football match, tap Goal (home) → pick a scorer | Player picker stays open while "Saving match event…" shows; closes only after the save; score updates immediately with NO page refresh |
| 2 | Immediately tap Goal again (quick double attempt) | Buttons are disabled while saving — each goal is stored exactly once (check the timeline count) |
| 3 | Kill the network mid-save (dev tools offline) | The picker stays open with an error message; retry works |
| 4 | In the picker, choose the no-scorer option | Goal recorded as "Unknown player" |
| 5 | Open the same live page in a second browser as a read-only viewer | Score updates appear within ~5 seconds without refreshing |
| 6 | As the scorer (has control) | The page does NOT auto-poll (actions are never interrupted) |
| 7 | Cancel a specific goal (not the last event) via "Cancel goal" + reason | Struck-through in the timeline with the reason; score recalculates immediately everywhere (live, fixtures, results, standings, public page); audit_logs row `match_event.cancelled` |
| 8 | As the scorekeeper only (no manager role) try "Cancel goal" | No button (or server refusal: "Only the tournament owner or a manager can cancel events") |
| 9 | Try to cancel via the API as another organizer | Rejected server-side |
| 10 | Save a football result → open the match page | Form shows the current score ("Edit result"); save a correction | The SAME result row is updated (no duplicates); match returns to "waiting for confirmation"; fixtures/results/standings/public update |
| 11 | Confirm the result, then try to edit | Form is replaced by: "This result is confirmed… reopen it first"; Reopen → edit → re-confirm works |
| 12 | With a later-round knockout match already started, edit the feeder result after reopen | Refused: "A later round match that depends on this result has already started…" |
| 13 | Undo last event as scorekeeper (regression) | Still works exactly as before |

## 2026-12-21 · Platform admin & launch promotion (migration 0026) — run on TEST

Setup: run `20261221000000_admin_subscriptions_promo.sql`, then `select public.grant_platform_admin('your-test-admin@email');` in the SQL editor. Keep one non-admin test account.

| # | Steps | Expected |
|---|-------|----------|
| 1 | Sign in as the granted admin, open /admin | Overview with real numbers |
| 2 | Open /admin as the non-admin account | Redirected to /dashboard — no admin data |
| 3 | Try `select admin_platform_stats()` from the non-admin session (SQL/proxy) | "Not allowed" |
| 4 | Admin users search by name/email/ID + tournaments search/filter | Correct results, pagination works |
| 5 | Grant Premium (30 days) to a user, then revoke | Plan badge updates; audit rows `admin.subscription_granted` / `_revoked` with before/after |
| 6 | Activate the promotion (Pricing → save with active + window) | EVERY existing account shows Premium + expiry; /pricing shows the banner |
| 7 | Register a brand-new account during the window | It lands on Premium immediately (no per-user row created) |
| 8 | Set the promo end to now (or wait) | All accounts return to their own plan (Free by default); nothing deleted, nothing charged |
| 9 | Free organizer with 2 active tournaments tries a 3rd | Refused server-side with a clear upgrade message |
| 10 | Suspend a user, have them try to create a tournament | Refused ("This account is suspended"); restore works |
| 11 | Edit a plan price in /admin/pricing | /pricing reflects it; `admin.plan_updated` audit has before/after |
| 12 | Create a tournament, then delete it from Settings → Danger zone (type the name) | Deleted + redirected to the list; `tournament.deleted` audit; no orphaned fixtures/entries |
| 13 | Record a payment on an entry, then try to delete the tournament | Refused with "financial records must be kept" — archive works instead |
| 14 | User without the tournament tries delete_tournament via RPC | Rejected |

## 2026-12-22 · Tournament deletion, admin access, banners (migration 0028) — run on TEST

Run `20261222000000_admin_tournament_search_organizer.sql` after 0026/0027. Setup: one admin (`grant_platform_admin`), two organizers (A owns the test tournament).

| # | Steps | Expected |
|---|-------|----------|
| 1 | Organizer A: Settings → Danger zone → Delete (type the name) | Deleted, redirected to the tournament list, `tournament.deleted` audit row |
| 2 | Organizer B: call delete_tournament on A's tournament | Rejected ("Only the tournament owner…") |
| 3 | With payment records on an entry, try to delete | Refused — "financial records must be kept"; Archive works |
| 4 | Signed-out / ordinary user opens /admin routes | Redirected away; admin RPCs return "Not allowed" |
| 5 | Admin: users search + tournaments search (name, sport, ORGANIZER email) | Correct results with pagination |
| 6 | Admin: tournament detail page | Entries, fixtures+scores, organizer/workspace, moderation + delete with reason |
| 7 | Admin suspend/restore + delete actions | `admin.*` / `tournament.deleted` audit rows with reason + before/after |
| 8 | Create Tournament step 3 → pick an image | 16:9 preview appears ("Uploading…"), stored in your own media folder |
| 9 | Edit Tournament → replace banner, then Remove banner (save) | Public page, Explore card and workspace overview update; old file cleaned up best-effort |
| 10 | Try to save another user's media URL as bannerUrl (crafted form) | Rejected — "banner could not be verified" |
| 11 | Tournament without a banner | Default branded KHELAYON banner everywhere; all pages keep working |
| 12 | Open public page + share preview (WhatsApp/Twitter card) | Banner shows cropped 16:9; og:image is the banner |


### 2026-12-14: banner studio, storage & Super Admin bootstrap (migration 20261223000000 — NOT YET RUN)

**Run order on the TEST Supabase project** (SQL editor, filename order): `20261220000000`,
`20261221000000`, `20261221000001`, `20261222000000`, then `20261223000000`. If the storage-policy
statements fail with 42501, the migration prints the rules to set in Dashboard → Storage → Policies
(see DATABASE.md §12). Gates before TEST: `tsc` 0 errors, `eslint` no new errors vs the 9-error
baseline, `next build` exit 0, smoke 200s on /explore, /admin-setup, /admin/*.

**Functional matrix (12 checks):**

| # | Check | Steps | Expected |
|---|---|---|---|
| 1 | Automatic banner on create | Create a tournament without touching the studio | A rendered sport banner (name, date, format) appears everywhere — never blank |
| 2 | Sport themes differ | Create football vs cricket vs badminton | Distinct art/theme per sport |
| 3 | Custom upload | Banner Studio → upload a photo | Cropped 1600×900 banner + 640×360 thumbnail stored under `tournaments/{id}/`; card shows thumbnail |
| 4 | Replacement & removal | Upload a second image; then Remove | Old objects cleaned up; area falls back to the automatic banner |
| 5 | Auto banner returns | Remove the custom upload and save | Generated banner is back (test 1 design) |
| 6 | Explore + public pages | Check `/explore` and `/t/{slug}` | Banner on cards (thumb) and full-res on the public page; og:image set |
| 7 | Mobile layouts | Studio at phone width; public page at phone width | Mobile preview shows card aspect; no overflow |
| 8 | Unauthorized cannot change | Signed-out / unrelated user posts a crafted `bannerUrl` to updateTournament | Rejected ("could not be verified"); storage policy also blocks cross-tournament uploads |
| 9 | Secure init of MY account | Set `ADMIN_BOOTSTRAP_SECRET`, sign in, visit `/admin-setup` | Shows my name/email; requires secret + typed GRANT; success lands in `/admin` |
| 10 | Ordinary users cannot self-init | Second account opens `/admin-setup` after bootstrap | "Permanently closed" — no path to grant; `admin_bootstrap_grant` raises |
| 11 | Admin routes server-enforced | Non-admin requests `/admin/users`, `/admin/storage`, RPCs | Redirected; RPCs raise "Not allowed" |
| 12 | Storage policies | User A tries to upload to `tournaments/{B}/…` | Insert refused by storage policy (and quota refused when over plan limit) |

**Status:** gates green (tsc 0; eslint = 9 pre-existing react-hooks + 3 pre-existing
SiteFooter link errors, none from this work; `next build` exit 0; smoke 200s).
**Migrations: APPLIED on TEST (reported by the founder)** — all five run in order
(`20261220000000` → `20261221000000` → `20261221000001` → `20261222000000` → `20261223000000`);
the verification query returned banner_columns=2, report_tables=2, functions=11, plan_rows=4,
promo_rows=1, bootstrap={"bootstrap_open": true, "admin_count": 0} — every expectation matched.
The 12-check functional matrix is **still pending**; walk it before any merge or deploy.


### 2026-12: Email magic-link sign-in (no migrations — Supabase Auth only)

Preconditions: **none beyond the Email provider being enabled (default)** —
no template edit, no custom SMTP or domain (see docs/AUTH.md). Unit tests:
`cd web && npm test` (12/12). Gates: tsc 0, eslint = baseline, `next build`
exit 0.

| # | Check | Steps | Expected |
|---|---|---|---|
| 1 | New email sign-in | Sign in with an address that has no account | "Check your inbox and click the sign-in link to continue."; the emailed link signs the user in and lands on /dashboard with exactly one profile + one personal workspace |
| 2 | Existing email sign-in | Sign in with an existing (Google-created) address | Same account — no second profile/workspace/membership |
| 3 | Click the sign-in link | Open the link from the email | Browser opens, session established via /auth/callback, lands on /dashboard (or the intended destination) |
| 4 | Expired / used link | Click the same link a second time (or an old email's link) | Bounces to /login with "That sign-in link expired or was already used…" and sending a new link works |
| 5 | Resend link | Press "Resend sign-in link" | Cooldown counts down 60s (button disabled), then a new email arrives; hammering sends shows the friendly rate-limit message |
| 6 | Google regression | Sign in with Google | Exactly as before (redirect via /auth/callback to /dashboard) |
| 7 | Intended destination | Open /login?next=/t/<slug> (any in-app path), sign in by email or Google | Lands on that path after verification; /login?next=https://evil.com is ignored (falls back to /dashboard) |
| 8 | Session + logout | Sign in, reload the page, then log out | Stays signed in across reloads (30-day cookies); logout ends the session everywhere |

Also verify on a phone-width viewport: the login card and the inbox screen
both work; and with the network off: a clear network-error message appears.


### 2026-12: Online registration & organizer management (migration `20261224000000` — TEST first, run BEFORE deploying)

Preconditions: the migration is applied (the build selects the new
`tournaments` columns). Unit tests: `cd web && npm test` (26/26). Gates:
tsc 0, eslint = baseline (12 pre-existing), `next build` exit 0.

| # | Check | Steps | Expected |
|---|---|---|---|
| 1 | Individual registration | Signed in, /t/<slug>/register on an individual tournament | Lands on the confirmation page with a KH- reference and status "Awaiting review" |
| 2 | Team registration | Same on a team tournament (team name + captain) | Entry appears for the organizer with team + captain; source = Online |
| 3 | Pair registration | Same on a pair tournament (both players) | Entry shows both players; source = Online |
| 4 | Email sign-in → register | /login?next=/t/<slug>/register with the magic-link flow | After the email link, the register form opens and the identity is attached |
| 5 | Google sign-in → register | Same path with Google | Works exactly as before; registration attaches to the account |
| 6 | Duplicate prevention | Submit twice with the same account | Second attempt refused ("already registered") — one entry per person |
| 7 | Closed registration | Tournament with a past deadline | Public page shows "Registration Closed", CTA disabled; direct POST refused |
| 8 | Deadline validation | Set deadline to today vs yesterday | Today = still open ("Closing Soon"); yesterday = closed |
| 9 | Capacity & concurrency | max_entries = N; hammer N+ registrations at once | Exactly N active entries; the rest land as waitlisted — never over capacity |
| 10 | Approve / reject | Organizer opens an online entry | Approve works; Reject stores the optional reason (shown on the entry) |
| 11 | Waitlist handling | Approve a waitlisted entry after freeing a slot | Status changes normally; waitlist order follows registration time |
| 12 | Manual payment tracking | Record a payment on an online entry | Ledger + payment chips exactly as for manual entries |
| 13 | CSV export | Entries → Export CSV | Download opens with every row, contacts included (organizer-only) |
| 14 | QR code | Tournament page / overview → QR | QR opens the correct /t/<slug> URL; Download QR saves a PNG; Copy Link copies the URL |
| 15 | Unauthorized management | Non-organizer requests the CSV route or entry updates | 401/404; RPC rejects; no data leaks |
| 16 | Public privacy | View the public page and confirmation page signed out | Names + counts only — no phones, no emails anywhere |
| 17 | Manual entry & Excel paste | Add entry + paste rows as before | Unchanged; sources show Manual / Excel paste |
| 18 | Mobile layout | Phone-width: public panel, register form, confirmation | Single column, big tap targets, numeric keyboards on phones |

Also verify: registration panel states (Open / Closing Soon / Closed / Full /
Not Yet Available) each render correctly on the public page; the resend and
error states of the auth screens still work; homepage shows the benefit
section with no development-status messaging.
