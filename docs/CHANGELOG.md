# KHELAYON: Changelog

All notable changes, newest first.

## [Unreleased]
- Custom fixtures: organizer chooses the groups (Custom Groups card, per-entry A–H assignment stored in `tournaments.custom_groups`, "Use automatic draw" to reset) and adds matches by hand (Add Match card: home/away/round label/optional group → `add_custom_match()`), on both the preview and saved fixture views. Migration 0015 (NOT YET RUN — must run before deploy).
- Loading v2: a football rolling across a pitch strip with a stepped ellipsis replaces the bounced ball.
- FIX: group fixture creation failed with the generic "could not be saved / no permission" message — `create_fixtures()` (source not in repo) rejects the group payload. Migration 0014 adds `create_group_fixtures()` (same validations, group/qualifier columns inline, audited) and the app routes group tournaments to it, showing our own error messages verbatim and logging the rest (NOT YET RUN).
- FIX: saving Group settings failed with the generic "could not be saved / no permission" message — the base schema grants `tournaments` UPDATE column-by-column, and the 0011 columns had no grant. Migration 0013 grants select/update on `group_count`/`qualify_per_group` (NOT YET RUN).
- Sporty loading indicator: bouncing, spinning ball (`components/Loading.tsx` + `kh-ball` keyframes) replaces the plain "Loading…" text on all 17 Suspense fallbacks.
- `updateTournament` now logs the real database error to the server logs (Vercel) behind the generic "could not be saved" message.
- FIX: creating a tournament with the Group stage format failed ("The tournament could not be saved") because the DB `tournaments.format` check only allowed the old two formats — migration 0012 relaxes it to include `groups` (NOT YET RUN); the create action now logs the real error to the server logs.
- Global dashboard pages (the dead "Coming later" sidebar box is now workable): **Fixtures** (all upcoming matches across tournaments with kick-off times), **Match centre** (waiting-for-confirmation / live / recent results), **Standings** (table cards per league/group tournament). Sidebar links + Overview quick-link cards; Media studio remains "coming later".
- Group stage format: new tournament format where entries are dealt into 2–8 balanced groups, play a round robin (matchdays with group badges), and the top 1 or 2 per group (organizer's choice in Edit tournament → Group settings) reach a knockout whose slots read "Winner of Group A" / "Runner-up of Group B" until a "Fill the knockout from the group tables" button advances them (same tie-breakers as the standings page). Standings page shows one table per group. Migration 0011 (`group_stage.sql` — NOT YET RUN).
- Match schedule with kick-off times: `matches.scheduled_at` + `set_match_time()` / `schedule_fixtures()` (migration 0010 — NOT YET RUN); fixture creation can auto-time the whole schedule (first kickoff + minutes between matches); fixtures list and match page show the time (Asia/Dhaka); each match page can edit its own kick-off.
- Bulk player paste for team squads: "Paste players" on the squad panel — one player per line (`Name` or `Name<TAB>10` or `Rahim, 10`), live line checks (name/shirt validation, already-in-squad, duplicate names/shirt clashes), 300-line limit, all-or-nothing pre-check then insert through the same path as single adds.
- Batch H: Excel-style paste entry — "Paste from Excel" on the entries page; paste a block of cells (tab-separated, or one column of names) for teams, individuals or pairs; live preview table with per-row checks (validation, already-entered, in-paste duplicates), status selector, all rows validated before anything is created, then added through the same add_entry path (limit 200 rows per paste).
- Batch G live scoring UX: one-tap goal buttons with a scorer picker in the live console; scorer names under the scoreboard; goal pop, new-event and card animations on live updates; share button and goal alerts (browser notifications while the page is open) on the public live page; copy-viewer-link in the console; match length, extra time and players per side editable in the tournament edit form (football); the clock, half split and added-time labels now follow the tournament settings instead of hard-coded 90 minutes; extra time offered only when configured; lineups panel in the live console (tap Start/Bench per player, starter cap from players_per_side, save through set_lineup, prefilled, hidden after kick-off).
- Lineups, on-field rules, per-tournament match settings and added time (migration 0009 run on the TEST project; M7 test script 42/42 PASS, reported by the founder). Fixes the bug where a substituted or sent-off player could still score; kick-off now requires lineups; match length, extra time and players per side are tournament settings locked after kick-off; the public live view gains settings and a result field that stays null until confirmed.
- Live football scoring (goals with scorer and assist, own goals, penalties, cards, substitutions, periods, shootouts, undo), squads, man of the match, public live page that updates every 5 seconds (migration 0008 drafted; not yet run).
- Results: result entry, confirmation workflow, knockout advancement, calculated standings and public results (migration 0007 drafted; not yet run).
- Fixtures: round-robin and single-elimination generation with preview, safe creation and reset, public fixtures list.
- Registration: entries for teams, individuals and pairs, status workflow, manual payment ledger.
- Organizer dashboard: shell, overview, tournament list, three-step creation, detail, edit, publish, settings.
- Public tournament page. Landing page redesign. Google sign-in.
- Database: tournament details migration (description, registration deadline, format, participant type, entry fee, fee notes, venue notes, cross-field rules, audit trigger); passed 15/15 checks on the TEST project.
- Web: Next.js 16 + Tailwind project added in `web/`; Supabase client helper (`web/src/lib/supabase.ts`); home page shows a live database connection check. Deployed on Vercel (test database).
- Database: Milestone 1 migrations (tables, access rules, signup automation, grants) and access-rule test script added; passed 13/13 checks on the TEST project.
- Documentation drafts added (PRD, ARCHITECTURE, DATABASE, DEVELOPMENT_PLAN, DEVELOPMENT_LOG, TESTING, KNOWN_ISSUES).
- No application features exist yet.


## 2026-12-19 — FIX: group fixtures save (0016) + real error toasts
- **Root cause**: app calls `create_group_fixtures(p_tournament, p_matches jsonb)`; migration 0014 created a 6-parameter function → "function not found" → generic permission toast. Migration 0016 provides the jsonb overload (payload inserts, source resolution, derived group settings, audit, grants) and drops the dead 0014 variant (which also crashed with 22P02).
- Fixture/custom-match failure toasts now include the real error message.

## 2026-12-19 — FIX: group fixtures save (0017)
- "Every match needs both teams" came from 0016 requiring uuids on qualifier rows, which are empty until their group matches finish. 0017 validates only present ids, requires both teams only on non-qualifier rows, restores two-pass source resolution.

## 2026-12-19 — Batch L: skeletons, loading screens, pagination, persistent sign-in
- **Skeleton loading**: reusable `Skeleton`/`ListSkeleton`/`DetailSkeleton` components + 9 route-level `loading.tsx` files (dashboard, tournaments, tournament detail, entries, fixtures, standings ×2, matches, public /t/[slug]) — navigations show shimmering skeletons instead of blocking.
- **Pagination**: server-safe `Pagination` component (links + `?page=`/`?size=`, 20/50/100) on the entries table (summary still covers all entries) and the tournaments list.
- **Persistent sign-in**: 30-day auth cookies (`SERVER`/`BROWSER_COOKIE_OPTIONS`) + new `src/middleware.ts` that refreshes the session (sliding expiry) on every request. No JWT secret in app code — it stays in Supabase; persistence comes from refresh cookies.
