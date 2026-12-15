# KHELAYON: Changelog

All notable changes, newest first.

## [Unreleased]
- Lineups, on-field rules, per-tournament match settings and added time (migration 0009 drafted; not yet run; M7 test script with 42 checks written). Fixes the bug where a substituted or sent-off player could still score; kick-off now requires lineups; match length, extra time and players per side are tournament settings locked after kick-off; the public live view gains settings and a result field that stays null until confirmed.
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
