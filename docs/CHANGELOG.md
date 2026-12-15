# KHELAYON: Changelog

All notable changes, newest first.

## [Unreleased]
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
