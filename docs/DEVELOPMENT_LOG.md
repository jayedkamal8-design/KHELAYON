# KHELAYON: Development Log

A running diary of what was done and why. Newest entry at the top.

## 2026-12-18: FINAL STABILIZATION pass — audit, lint zero, rule tests, schema recovery

- **Audit:** every route, action layer and migration reviewed against the docs; found TESTING.md/KNOWN_ISSUES.md stale ("no code exists"), 12 lint errors in the accepted baseline, and — critical — the base schema (milestones 2–5 tables: entries, teams, participants, payments, matches, …) missing from the repo entirely.
- **Lint 12 → 0:** the seven `useEffect` error-mirror blocks in the forms use React's adjust-during-render pattern; LiveConsole's clock is now a `useSyncExternalStore` second-ticker anchored to the server timestamp; `SiteFooter` hash links use `Link`; the live page's `Date.now()` moved to the HTTP `Date` header (request-time, render-pure).
- **Tests 37 → 70:** new suites for standings + tie-breakers, result rules (football ET/pens/walkover, cricket outcomes, badminton best-of-three + retirement), fixture generation invariants (round robin pairs, bracket byes/sources, group qualifiers A1/B2), and a static DB-policy regression suite (definer search_path pinning, RLS enablement, no secrets in web/src, public_registration privacy, admin grant hygiene).
- **Schema recovery:** migration 0001 (tables+RLS) and 0002 (grants) recovered from git history (c2672eb/19139c5 — they had been overwritten in-place by the milestone-1 access-test script) and restored to `supabase/migrations/`; the test script moved to `supabase/tests/`. The remaining gap (milestones 2–5 DDL) is documented with a `pg_dump`-based production bootstrap in `docs/PRODUCTION.md`.
- **Docs:** TESTING.md and KNOWN_ISSUES.md rewritten to reality; new `docs/PRODUCTION.md` (cutover runbook) and `docs/RELEASE_CHECKLIST.md`.

## 2026-12-15: custom fixtures (groups + manual matches) + loader v2
- User: "add customizable fixture where organizer can create which team will play and which team will be in groups" + "the loading animation is trash".
- **Migration 0015 (DRAFT — not yet run, MUST run before this deploys):** `tournaments.custom_groups` jsonb (+ select/update grants, per the 0013 rule) and `add_custom_match(p_tournament, p_home, p_away, p_label, p_group)` — approved-entries check, same free-text label joins the same round (else next round), optional group letter, audited `match.custom_add`.
- **Generator:** `GenerateOptions.customGroups` — groupStage uses the organizer's letters (preserved verbatim for badges and `A1`/`B2` qualifier codes), each group ≥2, ≥2 groups; automatic draw unchanged when absent.
- **Actions:** `saveCustomGroups` (validates every approved entry assigned, letters A–H, ≥2 groups, ≥2 per group; `intent=clear` restores the draw), `addCustomMatch` (P0001 messages verbatim), createFixtures validates the custom assignment and passes it to the generator.
- **UI:** CustomGroupsCard (per-entry selects, shown for groups above the preview; warning + card if the assignment went stale) and AddMatchCard (home/away/label/group) on both branches; preview options section untouched otherwise.
- **Loader v2:** `components/Loading.tsx` — SVG ball rolling across a dashed turf strip (`kh-roll`, alternate) + stepped ellipsis (`kh-dots`), reduced-motion safe; old bounce CSS removed.
- ⚠️ `TOURNAMENT_COLUMNS` now includes `custom_groups` — 0015 must run BEFORE merge/deploys or tournament pages break (same class of trap as 0011).
- Gates: tsc clean; eslint clean on all touched files; pglast OK. (Note: `web/node_modules` disappeared mid-session; `npm ci` restored it.)

## 2026-12-15: FIX — group fixtures: own creation function (migration 0014)
- Reported: "The fixtures could not be saved. You may not have permission to create fixtures." — the non-23505 path of `createFixtures`. Reasoning: all four migrations are provably in (fixtures page renders and selects their columns), so `create_fixtures()` itself rejects the group payload. Two candidates: knockout slots have null entries AND null sources until groups finish (every side in its output has always been entry-XOR-source), or it whitelists formats. Source not in repo → cannot patch it.
- **Migration 0014 (DRAFT — not yet run):** `create_group_fixtures(p_tournament, p_matches)` — SECURITY DEFINER; permission = assigned role/creator; refuses existing fixtures; entries must be approved + belong; inserts group_label/home_qualifier/away_qualifier inline; second pass resolves `home_source_round/match_no` refs to ids; audited `fixtures.create`.
- Action: format `groups` → new rpc (payload merged via `toDatabaseJson` + labels/qualifiers, index-aligned); the post-create `set_match_slots` step removed (inline now — `set_match_slots` remains for advancing qualifiers); P0001 messages shown verbatim; `console.error` on any rpc failure for Vercel.
- Gates: pglast OK; tsc clean; eslint clean.

## 2026-12-15: FIX — group settings save denied (column-level grants; migration 0013)
- The generic "Your changes could not be saved…" persisted after the logging deploy. Evidence gathered: the edit page renders (its SELECT includes `group_count`, and the page throws on select errors) ⇒0011's columns exist and SELECT is allowed; the UPDATE is what fails. Migration 0009 in the repo contains `grant select/update (match_minutes, ...) on public.tournaments to authenticated` with the comment "explicit grants for the new columns" — the base schema is **column-granted** on tournaments, so any later column needs its own grant. 0011 forgot them.
- **Migration 0013 (DRAFT — not yet run):** `grant select/update (group_count, qualify_per_group) on public.tournaments to authenticated` — same pattern as 0009. Parsed with pglast.
- Documented the rule in DATABASE.md: every future `tournaments` column needs an explicit select/update grant.
- If saving still fails after 0013, the Vercel `updateTournament failed:` line (PR #8) has the actual error.

## 2026-12-15: edit-save failure logging + sporty loader
- Reported: "Your changes could not be saved. You may not have permission to edit this tournament." after pressing Save on the edit form. Source is `updateTournament`'s generic DB-error path — either the UPDATE errored or RLS returned zero rows. Since the edit page renders (it selects `TOURNAMENT_COLUMNS` with `group_count`), migration 0011's columns exist, so the cause is not a missing column; added `console.error("updateTournament failed:", code, message)` so the Vercel function logs carry the real reason, and asked the founder to retry and/or paste the log line.
- Sporty loader: `components/Loading.tsx` (accent ball, bounce + spin via `kh-ball` keyframes, `prefers-reduced-motion` respected) replaced all 17 plain "Loading..." Suspense fallbacks. One sweep mishap (import inserted inside a multi-line import on the tournament overview) was caught by `tsc` and fixed.
- Gates: tsc clean; eslint 9 errors — all pre-existing, 0 new.

## 2026-12-15: FIX — "The tournament could not be saved" for Group stage
- Reported while creating a tournament. The message only comes from `createTournament`'s non-slug database error path, i.e. the INSERT itself was rejected. DATABASE.md documents `format (single_elimination or round_robin)` — the base schema (not in the repo) has a check constraint with that whitelist, so format `groups` violates it (23514).
- **Migration 0012 (DRAFT — not yet run):** drop `tournaments_format_check` (by name, then any check constraint mentioning the old values, via a DO block over `pg_constraint`) and re-add `check (format in ('single_elimination','round_robin','groups'))`. Parsed with pglast.
- `createTournament` now `console.error`s the real error code/message (Vercel logs) instead of failing silently behind the generic message.
- Note: the earlier fixture-creation fix (PR #6) was a real independent bug — preview and action passed different group settings — and stays.
- Gates: pglast parse OK.

## 2026-12-15: FIX — group fixtures failed to create
- Reported: "group system isn't working when trying to create match". Root cause: the fixtures **preview** passed `groupCount`/`qualifyPerGroup` to `generateFixtures`, but the **create action** did not — so for format `groups` the action regenerated an empty list and returned "No fixtures could be generated."
- Fix in `createFixtures`: pass the tournament's group settings, and pre-check them against the approved entries with a specific message (2–8 groups, 1–2 qualifiers, ≥2 entries per group) instead of the generic one.
- Gates: tsc clean, eslint clean.

## 2026-12-15: global dashboard pages — the left "Coming later" box made workable
- User: "make the blank box on the left side workable" — the dashboard sidebar's grey "Coming later" list (Fixtures, Match centre, Standings, Media studio) even though all three pages now exist per tournament.
- New global pages fed by one shared loader (`web/src/lib/dashboardMatches.ts`: my workspaces → tournaments → matches with `tournament_id` + entries for names):
  - `/dashboard/fixtures` — every scheduled match across my tournaments, kick-off time first (Asia/Dhaka), no-time matches last, linked to the match page.
  - `/dashboard/matches` (Match centre) — groups: waiting for confirmation, live now, recently completed (15).
  - `/dashboard/standings` — cards for every round-robin/group tournament with match count → standings page.
- Sidebar: the three items became real links under "Across all tournaments"; only Media studio stays "coming later". Overview page's stale "Not available yet" cards (Upcoming matches / Recent results) replaced with the same three quick links — also the mobile path, since the sidebar is desktop-only.
- Gates: `tsc --noEmit` clean; eslint clean (0 problems) on all touched files.

## 2026-12-15: group stage — groups with qualifiers into a knockout
- User asked for a football group system where the organizer picks "top two" or "top of group" advancing. Implemented as a third format `groups` (plus: the requested "make 90 minutes changeable" already shipped in Batch G — Edit tournament → Match settings; no code needed).
- **Migration 0011 (DRAFT — not yet run):** `tournaments.group_count` / `qualify_per_group`; `matches.group_label`, `home_qualifier`, `away_qualifier`; `set_match_slots()` (one call that writes group labels/qualifier codes right after `create_fixtures`, and later the advanced entry ids; scheduled-only, assigned-role/creator permission, audited `match.slots_set`).
- **Generation:** `groupStage()` in fixtureGenerator — entries dealt into balanced groups in draw order, per-group `roundRobin` renumbered as shared matchdays (`Matchday N`), then a knockout built by reusing `singleElimination` over qualifier codes (`A1`, `B2`, …) whose "entry" strings are moved into the qualifier fields and rounds shifted after the matchdays (byes work: a qualifier code flows straight into a later slot).
- **Flow:** createFixtures saves fixtures → `set_match_slots` for labels/codes → optional `schedule_fixtures` times. Fixtures page gates generation on sane group settings; saved view shows a "Fill the knockout from the group tables" button (`advanceQualifiers`: requires every group match confirmed, computes each table with the same `computeStandings` as the standings page, writes top N into the slots via `set_match_slots`).
- **Display:** fixtures/round list badges "Group A", slots read "Winner of Group A"/"Runner-up of Group B"; match pages use `savedMatchTitle` (group matches = "Match 4 · Group A"); standings page renders one table per group; group matches only feed the tables.
- **Settings:** Edit tournament → "Group settings" (groups 2–8, qualifiers 1 or 2) for any sport with format `groups`; validated client-side and in `updateTournament`.
- Gates: `tsc --noEmit` clean; eslint 0 new errors (2 pre-existing). NOTE for founder: run migration 0011 on TEST before this ships.

## 2026-12-15: match schedule (kick-off times) + bulk squad paste
- User asked for "time in schedule" and "bulk entries for players".
- **Migration 0010 (DRAFT — not yet run):** `matches.scheduled_at` added `if not exists`; `set_match_time()` (one match, scheduled-only, assigned-role/creator permission, audited) and `schedule_fixtures()` (all still-scheduled matches in round order at start + n×gap, audited). Parsed with pglast (parse_sql + plpgsql bodies).
- **Schedule UI:** fixture creation form gained optional "kick-off of the first match" + "minutes between matches" (interpreted as Bangladesh time, applied right after `create_fixtures`); fixtures list shows each match's time via `formatKick` (Asia/Dhaka) in `RoundList`; the match page shows and edits its own time (`MatchSchedule` + `setMatchTime` action → `set_match_time` RPC).
- **Bulk squad paste:** `web/src/lib/squadBulk.ts` shared parser (tab column or trailing `, 10` for shirt; name 2–120; shirt 0–999; within-paste and vs-existing name/shirt checks) used by both the `BulkPasteSection` preview in `SquadPanel` and the `bulkAddPlayers` server action (all-or-nothing pre-check, then insert loop with "Added K of N, stopped at line X" on failure; 300-line cap).
- Gates: `tsc --noEmit` clean; eslint 0 new errors (6 pre-existing in untouched PaymentForm/ResultForm/LiveConsole/live page).
- NOTE for founder: run migration 0010 on TEST before this ships to production data.

## 2026-12-15: Batch H — Excel-style paste entry
- Entries page gained "Paste from Excel" (header and empty state) → `/entries/paste`.
- Shared parser `web/src/lib/bulkEntry.ts` used by both the browser preview and the server action so they can never disagree: tab-separated lines mapped to the same fields as the single-entry form (team → name/manager/phone, individual → name/phone, pair → p1/p2/phones), extra columns ignored, one column of names works.
- Live preview table: line number, columns, OK/error per row. Checks: field validation via validateEntry, duplicates within the paste, and duplicates against existing entries (keys passed from the page, re-checked on the server).
- Server action validates everything first — nothing is created if any row is wrong — then creates rows through the same `add_entry` RPC; a mid-loop database error reports "added K of N, stopped at line X". Limit 200 rows per paste.
- Gates: `tsc --noEmit` clean, eslint clean on the new files. Manual walkthrough pending.

## 2026-12-14: Batch G web (tap scoring, scoreboard, share, settings screen)
- Founder reported the M7 run as passing (nothing failed): migration 0009 and the 42-check test script are green on the TEST project.
- Football clock is now settings-driven end to end: `MatchSettings` in footballLive.ts (half = matchMinutes/2, extra-time bases from extraTimeMinutes), passed through the public loader, the API route, the public scoreboard and the live console. Extra time is offered at full-time only when the tournament configured it.
- Tournament edit form (football) gained match length / extra time / players per side with client validation and a friendly message when the database lock fires after a match has started.
- Public scoreboard: scorer names with minute and (P)/(OG) markers under each team, score pop animation on change, entrance animation and card flash on the newest feed item, Share button (Web Share API with clipboard fallback) and a Goal alerts toggle (desktop notifications while the page is open; honest label, no push).
- Live console: scorer names under the score, score pop, Copy viewer link (published tournaments only), and a quick-tap bar — two big "+ Team" buttons that open a shirt-number scorer sheet (or score directly for teams without a squad), using the live clock minute.
- Gates: `tsc --noEmit` clean; eslint adds no new errors (3 remaining in touched files are the pre-existing setState-in-effect pattern used across the codebase). `next build` cannot run in this environment (Google Fonts unreachable); it must be run where fonts.googleapis.com is reachable, as before.
- Follow-up: kick-off was refused ("set the lineup first") with no UI to do it. Added a lineups panel to the live console: per-side Start/Bench toggles for every squad player (starter cap from players_per_side), Save lineups through the new saveLineups action calling set_lineup for both sides, draft prefilled from match_lineups, panel hidden once the first period is recorded; teams without a squad show a note and need no lineup.

## 2026-12-14: Lineups, match settings and on-field rules (batch G, database)
- Founder feedback on batch F (5 points): substituted/sent-off players could still score; match length must be per tournament, not hard-coded 90 minutes, with an optional extra-time input; scorer names on the scoreboard; goal/card animations on live updates; a shareable public live page with notifications; and faster tap-based scoring. Excel-style paste entry for teams/players deferred to batch H.
- Wrote migration 0009: `tournaments.match_minutes` / `extra_time_minutes` / `players_per_side` with checks and a lock after a match starts; `match_lineups` + `set_lineup()` (validation + `lineup.set` audit); `add_match_event()` rewritten with the kick-off lineup gate, on-field rules (wrong team, bench, substituted-off, sent-off via red or two yellows, assist must be on the field), period rules and `added_time` events; latest-only void guard on `match_events`; `public_live_match()` now returns `settings` and a `result` that stays null until confirmed.
- Wrote the M7 test script (42 checks) that validates all of it; it replaces `milestone6_live_tests.sql`.
- Both files parse-checked (top-level SQL and all five plpgsql functions) with pglast. NOT YET RUN on the TEST project.

## 2026-12-14: Live scoring and squads (batch F)
- Founder requirements: live-updating scorecards, detailed scoring (who scored, cards; for cricket overs, runs, winning margin, man of the match), and entered teams must not be deletable.
- Decisions: viewers get updates by polling every 5 seconds; one scorer at a time with a handover lock; squads are required for "who scored"; football first, then cricket ball by ball, then badminton rally points; man of the match for all team sports now.
- Delete protection tightened at database level (entries, payments, match events).
- Wrote migration 0008, tests (39 checks), football live logic (41 offline checks), live console, public live page and polling endpoint. Not yet run.

## 2026-12-13: Results
- Founder reported batches A to D (dashboard and tournaments, edit and publish and settings, registration, fixtures) as working.
- Wrote batch E and migration 0007: result entry with confirmation, rejection and reopening, knockout advancement, calculated standings, public results. Not yet run.
- Fixed during offline testing: a retired badminton player's unfinished game was counted as a game won; it no longer is.

## 2026-12-12: Fixtures
- Fixture generator written and tested offline (484 checks). Migration 0006: matches, create and reset functions, public fixtures.

## 2026-12-11: Registration
- Migration 0005: participants, teams, entries, manual payments, add_entry function, audit triggers. Organizer screens for entries, adding entries, status changes and a payment ledger.

## 2026-12-10: Tournament details migration
- Plan for the next milestone approved (fix font build, tournament details migration, dashboard shell, tournament list and 3-step creation flow, detail page and settings, then landing page redesign).
- Migration 0004 run on the TEST project; 15/15 access and rule checks PASS.
- Known: the Phase 1 design and Phase 2a components failed to build on Vercel because of a wrong font name (Big Shoulders Display does not exist; the font is named Big Shoulders). A corrected layout.tsx was provided; deployment of it is not yet confirmed.

## 2026-12-08: Website connected to test database
- Next.js 16 project created in the `web` folder (via GitHub Codespaces), deployed on Vercel from GitHub.
- Vercel root directory set to `web`. Two NEXT_PUBLIC_ variables (Supabase URL and publishable key, type Config) added for the TEST Supabase project.
- First deployment of the database-check page failed: Next.js 16 uses Cache Components, which rejects `export const dynamic`. Fixed by using Suspense and `connection()`; verified with a local `npm run build` before pushing.
- Live page shows "Database connected (1 published tournaments)" (reported by the founder). This shows the website reaches the test database and the public-read rule works through the real site.
- The live site currently points at the TEST database. No real data exists.

## 2026-12-06 (newest of all): Milestone 1 database tested
- Migrations 0001 and 0002 run on the TEST Supabase project (khelayon-test). Access tests: 13/13 PASS after one fix (missing table grants, added as migration 0002) and one test-script fix.
- Not yet run on any live project. No app code yet.

## 2026-12-06 (newer): Milestone 1 database
- Founder approved the 6-table Milestone 1 design and the personal-workspace approach.
- DATABASE.md updated to 0.4. Draft migration 20261206000000_milestone1_foundation.sql written. NOT run, NOT tested.

## 2026-12-06 (latest): Scorekeeper access modes
- Founder wants both email sign-in and link-only scorekeeper access. Decision: organizer picks per link; sign-in is the default; link-only has extra limits.
- DATABASE.md updated to version 0.3.

## 2026-12-06 (later): Roles decision
- Roles approach approved: user + role + scope (organization or tournament).
- New requirement: people can request a role from their phone for organizer approval, or the organizer shares an invitation link. Scorekeepers can change scores only, not player information.
- DATABASE.md updated to version 0.2.
- Supabase and Vercel accounts reported as created. Documents reported as uploaded to the docs folder (not verified by Claude).

## 2026-12-06: Milestone 0 begins
- Project named KHELAYON; GitHub repository created (contains README.md).
- Drafted PRD.md, ARCHITECTURE.md, DATABASE.md, DEVELOPMENT_PLAN.md, DEVELOPMENT_LOG.md, CHANGELOG.md, TESTING.md, KNOWN_ISSUES.md.
- No code written. No database created.


## 2026-12-19 — Group fixtures still failing: signature mismatch
- User reported the same permission toast after PR #10. Diagnosis: `supabase.rpc("create_group_fixtures", {p_tournament, p_matches})` vs 0014's `(p_tournament, p_home, p_away, p_slots, p_qualify, p_group_count)` → PostgREST PGRST202/42883 → generic fallback. tsc cannot catch RPC signature mismatches (loose rpc types) — cross-check call vs `create function` by hand.
- 0016: jsonb overload mirroring base create_fixtures (entries/status validation, home_source_match_id resolution by (round, match_no), organization_id/created_by on inserts, creator/manager permission check, derived group_count/qualify_per_group, audit_logs), drop the 6-param variant, toasts show rpcError.message.
- Gates: pglast (parse_sql + parse_plpgsql on body) OK, tsc clean, eslint clean.

## 2026-12-19 — 0017: qualifier rows are empty by design
- Lesson: group-stage payload = group rows (both entries set) + qualifier rows (both entries null, codes like 'A1'). Validation must branch on the qualifier code, never assume every row has teams. Source resolution stays a separate pass (payload order is not a contract).
## 2026-12-19 — 0018: validate against what the generator actually emits
- Third pass at the same guard. The rule must be derived from the payload
  inventory (group=entries, KO r1=codes, KO r2+=sources, bye=code), not from
  assumptions about "every match has teams". Reading fixtureGenerator.ts
  (singleElimination/groupStage) settled it in one look — do that FIRST next
  time instead of guessing row shapes.
## 2026-12-19 — 0019: stop inferring columns
- organization_id on matches was pure analogy (tournaments/team_members have
  it). The runtime error named it only after earlier validation bugs were
  cleared — each fix peeled one layer. From now on: insert only columns
  listed in SAVED_MATCH_COLUMNS plus ones referenced by base-schema
  functions; guard optional tables with to_regclass.
## 2026-12-19 — 0020: proven-column rule for matches inserts
- Insert columns now = SAVED_MATCH_COLUMNS ∩ what we need + tournament_id.
  Nothing inferred from sibling tables. Ask the user for
  information_schema.columns output when a column error appears — one query
  ends the guesswork loop.

## 2026-12-19 — Batch L notes
- Cookie options must differ per client: browser (document.cookie) cannot set httpOnly — passing it is ignored, but keep the objects separate for clarity.
- Next 16.5 still supports `middleware.ts` (proxy.ts is the new alias); @supabase/ssr 0.12.7 accepts `cookieOptions` on both clients.
- Pagination via searchParams + Links keeps list pages as server components (no client state); clamp `page` after knowing the total.

## 2026-12-19 — 0021 + real-error toasts for lineups/kick-off
- Surfaced raw rpc messages in saveLineups and setMatchTime catches (same
  pattern as fixtures) so the next structural failure names itself instead of
  a permission-looking fallback. dbMessage kept for the other call sites.
- Lineups still failing after 0009: awaiting diagnostic (pgrst reload +
  pg_proc presence of set_lineup) before assuming more missing objects.
## 2026-12-19 — 0022: the if-not-exists trap
- create table if not exists + pre-existing base table = silent schema drift,
  first seen only when set_lineup wrote is_starter. The real-error toast
  (PR #15) named the column on the first try — the diagnosis loop that took
  five rounds for fixtures took one here.