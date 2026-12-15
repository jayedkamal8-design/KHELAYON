# KHELAYON: Known Issues

## Open decisions
- Exact expiry and limits for link-only scorekeeper mode.
- Participant accounts: optional accounts or email links only.
- Languages and currency.
- Notification channels for the first release.

## Unverified items
- Whether the documents are in the GitHub docs folder (reported by the founder; not checked directly because GitHub access was rate-limited).
- Whether Supabase and Vercel accounts are set up (reported by the founder).

- Milestone 1 migrations passed 13/13 access checks on the TEST project only (simulated roles in SQL). Not yet verified through a real app login, and not run on any live project. Untested areas: organization membership changes, deleting role assignments, create_organization, manager updates.
- Supabase may not grant app roles access to new tables by default; every future migration must include explicit grants and tests for them.

- The live Vercel site uses the TEST Supabase project and contains a leftover "Test Cup" published tournament. Before real use, create a separate production project and switch the Vercel variables.
- Codespaces uses a free monthly allowance; stop the codespace when finished.
- Next.js 16 has Cache Components enabled by default: route settings such as `export const dynamic` are rejected. Use Suspense plus `connection()` for per-request data.

- The new tournament fields exist only in the test database; no website page uses them yet.
- Sport and participant type are tied together in the database (football and cricket: team only; badminton: individual or pair). Changing this later needs a migration.
- Deployment of the corrected font fix (Big_Shoulders) and the Phase 1 design is not yet confirmed.

## Security notes for later
- Link-only scoring cannot identify the person; actions are logged by link label only. Must stay limited to assigned matches and never finalize results.
- Invitation links must be scoped, expiring and revocable; a shared link must never grant more than its stated role.

## Bugs
None yet. No code exists.


## Status update 2026-12-13

Resolved: the font build error (Big Shoulders) and deployment of the redesign and organizer batches, as reported by the founder.

### Not built yet
- Online registration form for participants, CSV import and export, maximum entries and waitlist rules, reusable team directory, squads and lineups.
- Match dates, times, venues and scheduling; assigning scorekeepers to specific matches; scorekeeper and invitation links.
- Detailed live scoring (ball by ball, rally by rally); cricket net run rate; football walkovers do not add goals.
- Editing fixtures by hand; the sport, format and participant type of a tournament cannot change after creation.
- Per-tournament tie-breaker settings (tie-breakers are fixed per sport in code); tied teams are not given shared ranks.
- Organization workspaces beyond the automatic personal one; production Supabase project (everything runs on the TEST project).
- Media Studio, notifications, awards, double elimination, Swiss and group stages.

### Known rough edges
- The result screens show Confirm and Reject buttons to everyone with access; the database refuses them for people without permission, and the screen shows the reason.
- Scorekeepers can enter results but cannot see entry names on organizer pages (entries are visible to registration roles only).
- Draft tournaments with fixtures show names only after publishing; the dashboard shows names to organizers.
- The migration for results (0007) is written but has not been run or tested.


## Status update 2026-12-14 (live scoring, batch F)
- Migration 0008 and batch F are written but not run or tested.
- Live updates use polling every 5 seconds, not instant push. This is fine for a pilot; a very large audience would call for Supabase Realtime.
- Live event scoring covers football only. Cricket ball by ball and badminton rally scoring are next.
- The live clock is derived from when each period was recorded; it is not a stopwatch you can pause for injuries.
- Substitutions are recorded but not checked against a lineup (lineups are not built yet).
- Scorekeepers are not yet assigned to specific matches: any scorekeeper of a tournament can take control of any of its matches.


## Status update 2026-12-14 (batch G database, migration 0009)
- Migration 0009 and the M7 test script (42 checks) were run on the TEST project by the founder, who reported that nothing failed (42/42 PASS; output not pasted, so not independently verified). Run order used: 0001-0008, then `20261215000000_lineups_and_match_settings.sql`, then the M7 script. Do not re-run `milestone6_live_tests.sql` after 0009; it describes the system before lineups.
- `add_match_event()` was rewritten inside 0009 (the 0008 body is not in the repository). Role permission is enforced, but if 0008 also checked the scoring claim inside `add_match_event`, that check was not carried over; `claim_scoring`/`ping_scoring` are unchanged and the M7 script does not cover the claim lock. Verify manually if the one-scorer-at-a-time lock feels weaker.
- Legacy check constraints on `match_events` were dropped and replaced by one `match_events_sane` check (type list, side, minute range); per-event validation now lives in `add_match_event()` only.
- `players_per_side >= 3` applies to every sport; badminton or other formats would need a migration change if they ever use the column.
- Lineup and event permission accepts any assigned role (role-name allowlist, e.g. denying read-only viewers, deferred until the exact role strings in `role_assignments` are confirmed).
- `public_live_match()` shows team names (and participant/partner names for individual and pair entries) but does not show lineup lists; the public page cannot show who is on the field yet.

## Status update 2026-12-14 (batch G web)
- Migration 0009 + M7 tests: the founder reported the run passing (42/42). Not independently verified; no output pasted.
- Goal alerts on the public live page are page-open desktop notifications only (Web Notifications API). There is no push notification for closed tabs or phones; that needs a push service later.
- The quick-tap scorer sheet lists the whole squad, including bench and sent-off players; the database rejects them with a clear message. Filtering the sheet to on-field players is a later refinement.
- `next build` could not be run in the agent environment (Google Fonts unreachable). tsc and eslint pass; run the production build before deploying.
- The scoring-claim check inside add_match_event (if 0008 had one) is still not carried over; M7 does not cover it.
