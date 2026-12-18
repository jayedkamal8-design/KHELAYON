# KHELAYON: Known Issues

Last reviewed 2026-12-18 (final stabilization pass).

## Deployment blockers

1. **The live site runs on the TEST Supabase project.** It holds test users and test
   tournaments. Production cutover plan: `docs/PRODUCTION.md`. Do not launch publicly until it
   is executed.
2. **The repository does not contain the complete schema history.** Milestone 1 (0001/0002) was
   restored to `supabase/migrations/` on 2026-12-18 (it had been overwritten by the access-test
   script, now correctly placed in `supabase/tests/`). Tables created by milestones 2–5
   (`entries`, `teams`, `team_members`, `participants`, `payments`, `matches`, fixtures/results
   tables, …) were applied from chat-delivered SQL and never committed — the TEST database is
   the schema baseline and production is bootstrapped from a `pg_dump --schema-only` of it
   (`docs/PRODUCTION.md` §2). A future `pg_dump` of TEST should be archived as the schema
   reference once the founder has bandwidth.

## Product limitations (accepted for launch)

- **Detailed live scoring exists for football only.** Cricket and badminton use quick result
  entry (outcome + runs/margin, or best-of-three games + retirement). No ball-by-ball or
  rally console is planned for launch. The UI labels these as quick entry.
- **No notifications.** Approval, waitlist and payment-status changes are not emailed or
  pushed; participants must re-open their confirmation link.
- **Payment verification is manual.** Nothing is ever auto-marked as paid; the organizer
  records payments in the dashboard.
- **Languages and currency:** English-only, BDT default (other currencies selectable per
  tournament for display).
- Link-only scorekeeper mode (future): must remain scoped, expiring and revocable; a shared
  link must never grant more than its stated role. Scorer identity is the session user today.

## Environment notes

- Next.js 16: Cache Components reject `export const dynamic`; use Suspense + `connection()`.
- `web/node_modules` and `/tmp` tooling vanish between sessions: run `npm install` first; call
  `./node_modules/.bin/tsc` and `./node_modules/.bin/eslint` directly (never `npx tsc`).
- Supabase SQL editor silently appends `ALTER TABLE ... ENABLE ROW LEVEL SECURITY` to pasted
  boxes — delete those lines before running.
- `create table if not exists` against a pre-existing table skips silently and the table never
  gains new columns (the 0011/0022 trap). Prefer explicit `alter table add column if not
  exists`, and grant new `tournaments` columns explicitly (rule 0013).

## Open decisions

- Exact expiry and limits for link-only scorekeeper mode.
- Whether participants need accounts at all times or confirmation links are enough.
- Notification channels for the first release.
- A per-tournament tie-breaker setting (the per-sport defaults are hardcoded in
  `web/src/lib/standings.ts`).

## Bugs

None open in the application code as of 2026-12-18: all gates green (70/70 tests, tsc 0,
eslint 0, build clean). Report new ones here with steps to reproduce.
