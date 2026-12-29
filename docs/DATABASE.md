# KHELAYON: Database Design

**Version:** 0.8 (draft)
**Status:** Milestone 1 tables are APPROVED as a design, and migrations 0001 and 0002 have been run and tested on the TEST Supabase project only (13/13 access checks passed). Nothing exists on a live project yet.

## 1. Plain-language idea

The database is the records room. We design it on paper first: what the records are, how they connect, who may see or change them.

## 2. Key principle: keep these things separate

| Concept | Meaning |
|---------|---------|
| Account (user) | A login on the platform |
| Person (participant) | A real human who plays or officiates; may have no account |
| Team | A group of people entering together |
| Pair | Two people entering together (badminton doubles) |
| Entry | One registration in one tournament/category (can be by a person, team or pair) |

One person can have many entries (several badminton categories) and is still stored once.

## 3. Entity groups (conceptual, not yet tables)

> **Schema baseline note (2026-12-18):** the repo's migration history starts at Milestone 1
> (0001/0002, restored to `supabase/migrations/` after being overwritten). Tables created by
> milestones 2–5 (`entries`, `teams`, `team_members`, `participants`, `payments`, `matches`,
> fixtures/results tables, …) were applied from chat-delivered SQL and are NOT in git — the
> TEST database is the schema baseline. `docs/PRODUCTION.md` explains how production is
> bootstrapped from a `pg_dump --schema-only` of TEST. Until that dump is archived here, treat
> the live TEST schema (via Supabase Studio) as ground truth over any single document.

1. **Identity and workspaces:** users, organizations, organization memberships
2. **Access:** role assignments, access requests, invitation links
3. **Tournaments:** tournaments, sports, categories
4. **People:** participants, teams, team members, pairs
5. **Registration:** entries, registration forms and answers
6. **Payments (manual):** payment records, refund records
7. **Competition:** stages, groups, fixtures
8. **Matches:** matches, lineups, match events, match results, disputes
9. **Scheduling:** venues, scheduling slots, official/scorer assignments
10. **Derived:** standings (stored for speed, always recalculable), awards
11. **Publishing:** announcements, notifications, media assets
12. **Audit:** audit log of important actions

## 4. Main relationships (simplified)

- An organization has many members; a user can belong to many organizations.
- A tournament belongs to either a personal workspace or an organization.
- A tournament has many categories, entries, stages, fixtures and venues.
- An entry points to exactly one of: a person, a team or a pair.
- A team has many people through team members.
- A stage has many groups and fixtures; a fixture becomes a match.
- A match has many events (goals, deliveries, rally points) and one result.
- Standings are calculated from approved match results only.

## 5. Roles (APPROVED)

One "role assignment" record says: **this user** has **this role** within **this scope** (an organization or a specific tournament). A user can have many assignments.

Roles: platform administrator, organization owner, tournament owner, tournament manager, registration editor, fixture and scheduling editor, scorekeeper, media editor, read-only viewer.

## 6. Getting a role: two ways (NEW, pending final confirmation)

**Way A: request from a phone.** A person opens the tournament's page, taps "Request to help as scorekeeper" (or another role), and signs in. This creates an **access request** (status: pending). The organizer sees it and accepts or rejects it. Accepting creates the role assignment.

**Way B: invitation link.** The organizer creates a link for a specific tournament and role (for example Scorekeeper). The link:
- is tied to one tournament and one role, nothing broader;
- can optionally be limited to specific matches;
- expires, and the organizer can revoke it at any time;
- gives no access by itself until the person signs in and joins.

Every request, acceptance, rejection and link creation is written to the audit log.

### Two access modes for scorekeeper links (founder wants both)

The organizer chooses the mode when creating each link:

| Mode | How it works | Extra limits |
|------|--------------|--------------|
| **Signed-in (default, recommended)** | Person signs in with a simple email account | Normal scorekeeper limits |
| **Link-only (quick scorer)** | Anyone holding the link can score, no account | Tied to specific matches only; short expiry; can never finalize results; every action is logged as "via link <label>" because no person can be identified; organizer can revoke instantly |

Why the extra limits: without a sign-in, the platform cannot know who changed a score, and a forwarded link could be used by a stranger. The limits keep the damage small and recoverable.

## 7. What a scorekeeper can and cannot do

**Can:**
- Enter and update scores and match events (goals, cards, deliveries, rally points) for assigned matches
- View the match lineups needed for scoring

**Cannot:**
- Delete or edit player or team information
- Change fixtures, schedules, registrations or payments
- Finalize a result without organizer approval
- Score matches that were not assigned to them

Only one scorer at a time controls a match (a handover mechanism prevents two people editing the same match together).

## 8. Access rules (plain language)

- Everything is private by default.
- Public pages show only fields marked public. Phone numbers, documents and payment details are never public.
- The server and database rules both check permissions (see ARCHITECTURE.md).
- A fixture editor cannot change results; a media editor cannot change official scores.

## 9. Integrity rules

- Finalized match records are the source of truth.
- Active fixtures and existing results are never silently overwritten.
- Payments record who entered them; "paid" means "recorded", not "verified".
- No sensitive financial credentials are stored.
- Every change is a migration; every important action is audit-logged.

## 10. Open decisions

- Exact expiry times and limits for link-only mode (proposed: expires after the assigned match window).
- Optional participant accounts or email links only.
- Which fields are public by default.

## 11. Milestone 1 tables (APPROVED design)

| Table | Purpose |
|-------|---------|
| profiles | One row per account (display name, photo) |
| organizations | Every workspace; `type` is "personal" or "organization" |
| organization_members | Who belongs to which organization |
| tournaments | Name, sport, dates, status (draft/published), public web address (slug), owning workspace |
| role_assignments | User + role + scope (an organization OR one tournament) |
| audit_logs | Who did what and when (written by the trusted server only) |

Decisions:
- Every new user automatically gets a **personal workspace** (an `organizations` row of type "personal"), so a tournament always belongs to exactly one workspace.
- Organization membership alone gives **no** tournament access. Access comes only from role assignments (a role on that tournament, or organization owner of the owning organization).
- Published tournaments are readable by anyone; drafts only by people with a role. In Milestone 1 every tournaments column is public-safe; when private fields are added later, public reads will move to a restricted view.
- Tournaments cannot be deleted from the app for now.
- Not in Milestone 1: access requests, invitation links, scorekeeper link modes (designed in sections 6 and 7, built later).

Migration files: `20261206000000_milestone1_foundation.sql` (tables, rules, signup automation) and `20261206000100_milestone1_grants.sql` (minimum table permissions). Status: run and tested on the TEST project only.

## 11b. Tournament details (migration 0004, run and tested on the TEST project)

New `tournaments` columns: description (max 2000 chars), registration_deadline, format (single_elimination or round_robin), participant_type (team, individual or pair), entry_fee (not negative), entry_fee_currency (default BDT), entry_fee_notes (max 500, describe the fee only, never account numbers), venue_notes (max 500, free text until venue records exist).

Database-level rules: football and cricket allow only teams; badminton allows individuals or pairs; registration deadline cannot be after the start date; names have no leading or trailing spaces and at least 2 characters.

Audit: a database trigger writes `tournament.created` and `tournament.updated` entries (with the list of changed fields) to audit_logs. Browsers still cannot read or write audit_logs.

Access note: published tournaments are readable by everyone, including signed-in users. Any "my tournaments" list must therefore filter by the user's workspaces explicitly (tested).

Migration file: `20261210000000_tournament_details.sql`.

## 11c. Registration (migration 0005; reported as run and passing on the TEST project)

Tables: `participants` (people), `teams`, `entries` (one registration in one tournament), `payments` (manual ledger).
- A person, a team and an entry are separate records. An entry is a team, an individual or a pair, and must match the tournament's participant type (enforced by a trigger).
- Entry statuses: draft, submitted, awaiting_review, awaiting_payment, approved, waitlisted, rejected, withdrawn, cancelled. Payment overrides: waived, disputed.
- Payments are an append-only ledger (payment or refund, with method, date, optional transaction reference). They are recorded, never verified. No deletes. The payment status is calculated, not stored.
- `add_entry()` creates the people, team and entry in one all-or-nothing step and rejects duplicates.
- Access: tournament owner, manager, registration editor (and the workspace owner). Phone numbers are never public. Every change is audited.

## 11d. Fixtures (migration 0006; reported as run and passing on the TEST project)

- `matches`: round, match number, label, home and away entry (or the earlier match that feeds the side), status, scheduled time (unused yet).
- `create_fixtures()` refuses to run if fixtures exist, checks every entry is an approved entry of the tournament, and saves everything or nothing. `reset_fixtures()` works only for the owner or manager and only while every match is still scheduled. Both are audited.
- Matches cannot be written directly from the app.
- `public_fixtures()` returns names only, for published tournaments only.
- The fixture generator (round robin, optional double; single elimination with byes) is pure code and is tested offline. The same draw number always gives the same fixtures.

## 11e. Results (migration 0007; RUN on TEST)

- `match_results`: outcome (home_win, away_win, draw, tie, no_result), how it was decided (normal, extra time, penalties, walkover, retirement), scores, details (badminton games, penalties, cricket runs and margin), notes, who entered and confirmed it.
- Lifecycle: scheduled, then awaiting_confirmation, then completed. Scorekeepers, owners and managers can enter a result; only the owner or manager can confirm, reject or reopen. Nothing is final because a score was typed.
- Confirming a knockout result moves the winner into the next match. Reopening removes it again, and is refused once the next round has started.
- Standings are never stored: they are calculated from confirmed results in code. `public_results()` returns confirmed results of published tournaments, names only, without notes.
- Not yet: cricket net run rate, detailed ball-by-ball or rally-by-rally scoring, per-tournament tie-breaker settings.

## 11f. Squads, live football scoring, man of the match (migration 0008; RUN on TEST)

- `team_members` (squads): players belong to a team, have an optional shirt number, and are never deleted, only made inactive. Two active players cannot share a shirt number.
- `match_events`: an append-only record of what happened (period changes, goals, own goals, cards, substitutions, shootout kicks). Undo voids an event; nothing is deleted. The score is always calculated from the events, never typed in.
- `scoring_sessions`: only one scorer controls a live match at a time. Control lapses after 2 minutes without activity; the owner or manager can take over at once. Takeovers are audited.
- Finishing a live match goes through the same `submit_result` and confirmation steps as any result.
- **Result correction + goal cancellation (migration `20261220000000`):** `edit_match_result(...)` updates the single `match_results` row of a match (never duplicates), refuses confirmed results ("reopen first" — `reopen_result` keeps the reconfirm + knockout path) and refuses edits whose later-round knockout match (linked by `home/away_source_round` + `source_match_no`) has already started; audited as `result.edited`. `cancel_match_event(p_event, p_reason)` marks ONE specific event cancelled (`voided_at`, `voided_by`, `void_reason` — never deleted), owner/manager only (role assignment or creator), audited as `match_event.cancelled`; scores always derive from non-voided events, so they recalculate everywhere immediately. The `match_events_void_guard` trigger now allows organisers to cancel a specific event even when later events exist; scorers still undo only the most recent event.
- `matches.motm_player_id`: man of the match, for any sport with squads.
- Delete protection: entries, payments and match events cannot be deleted directly, even by an administrator. Removing a whole tournament still cascades. A team that has an entry cannot be deleted.
- Public: `public_live_match()` (events with names, no contact details), `public_results()` now includes the man of the match, `public_fixtures()` now includes the match id.
- Since 0024 (`20261219000010_public_fixtures_groups.sql`): `public_fixtures()` also returns `group_label` and `scheduled_at`, `public_results()` also returns `group_label` (both rewritten via a guarded DO-block drop in case the database already had a different version). The public site uses them: `/t/[slug]` now has Overview, Fixtures, Standings, Results and Live sub-pages sharing one cached loader (`src/lib/publicTournament.ts`), group tables on the standings page, kick-off times on fixtures, a share button, and SEO metadata from the layout.
- Live updates reach viewers by polling every 5 seconds. Supabase Realtime can replace this later without changing the data.
- Not yet: cricket ball by ball (next), badminton rally by rally, assigning scorekeepers to specific matches.

## 11g. Lineups, match settings and added time (migration 0009; RUN — M7 42/42 PASS, reported by the founder)

- `tournaments.match_minutes` (default 90, even), `extra_time_minutes` (default 0, even, 0 to 120), `players_per_side` (default 11, minimum 3). The three settings are locked as soon as any match in the tournament has started.
- `match_lineups`: one row per player per match with side and starter flag. Set through `set_lineup()` before kick-off: players must belong to that side's team squad, starters are capped by `players_per_side`, no player may appear twice, and every call is audited as `lineup.set`. Lineups cannot change after the first period is recorded (or once the result stage is reached).
- `add_match_event()` rewritten (this fixes the reported glitch): kick-off is refused until every side whose team has a squad has a lineup; a goal, assist or card requires the player to be in the lineup and currently on the field (starters, minus players subbed off or sent off, plus players subbed on); a substituted-off player cannot come back on; both substitution players must belong to the side's team and the outgoing player must be on the field; two yellow cards or a red card send the player off; goals only during running periods, cards and substitutions also at half-time/extra-time breaks; `added_time` events (payload `minutes`, 1 to 30) only during a half; shootout kicks only during a shootout. Permission: any assigned role on the tournament or its organization, or the creator.
- Undo: a trigger refuses to void any event except the most recent non-voided one; voided events stay on record.
- `public_live_match()` additionally returns `settings` (matchMinutes, extraTimeMinutes, playersPerSide) and `result` (null until the result is confirmed; then outcome, decidedBy, homeScore, awayScore). Still names only: no phone or email anywhere in the payload.
- Not yet: tap-based scoring UI, scorer names and goal/card animations on the scoreboard, share link and notifications (batch G web work); cricket and badminton scoring.

## 11h. Match schedule — kick-off times (migration 0010; RUN on TEST)

- `matches.scheduled_at` (timestamptz): the kick-off time shown in the schedule; null = not set yet. The column is added with `if not exists`, so it is safe even if the original design's time column already exists.
- `set_match_time(match, when)`: sets one match's kick-off. Only matches still `scheduled`; permission = any assigned role on the tournament/organization or the tournament creator. Audited as `match.time_set`.
- `schedule_fixtures(tournament, start, gap_minutes)`: times the whole schedule in one call — every still-scheduled match in round/match order gets `start + n × gap` (gap 1–1440 minutes). Audited as `match.schedule_all`.
- App: the fixture creation form has an optional "kick-off of the first match + minutes between matches" (Bangladesh time, Asia/Dhaka); the fixtures list shows each match's time; each match page can display and edit its own time.
- Display convention: all kick-off times are formatted in Asia/Dhaka; the datetime-local input is interpreted as Bangladesh time (+06:00, no DST).

## 11i. Group stage — groups with qualifiers (migration 0011; RUN on TEST)

- `tournaments.group_count` (2–8, null unless format = groups) and `tournaments.qualify_per_group` (1 or 2): how many teams from each group reach the knockout.
- `matches.group_label` ('A'…'H') marks group-stage matches; `matches.home_qualifier` / `away_qualifier` ('A1' = winner of Group A, 'A2' = runner-up) mark the knockout slots that are fed by a group position instead of a match.
- `set_match_slots(p_tournament, p_slots jsonb)`: one call that writes group labels and qualifier codes right after `create_fixtures()` (which does not know about them), and later the qualified entry ids. Only matches still `scheduled`; entries must belong to the tournament; permission = any assigned role or the creator; audited as `match.slots_set`.
- App flow: fixtures are generated with group matchdays + a knockout over qualifier codes; once every group match has a confirmed result the organizer presses "Fill the knockout from the group tables", which computes each group table with the same tie-breakers as the standings page and writes the top N into the slots.
- Standings: one table per group, fed only by `group_label` matches; the knockout is shown in the fixtures.

## 11j. Allow the 'groups' format (migration 0012; RUN on TEST)

- `tournaments.format` was created with a check allowing only `single_elimination` and `round_robin`, so creating a group-stage tournament failed with a check violation (the app showed "The tournament could not be saved. Please try again").
- Migration 0012 drops that whitelist (by constraint name first, then any check constraint on the table whose definition mentions the old values) and re-adds `tournaments_format_check` with `('single_elimination', 'round_robin', 'groups')`.
- Safe to re-run: drops are guarded, the final `add constraint` runs once per database.

## 11k. Grants for the group settings columns (migration 0013; RUN on TEST)

- The base schema grants SELECT/UPDATE on `tournaments` **column by column** (migration 0009 added explicit grants for `match_minutes`, `extra_time_minutes`, `players_per_side` for the same reason).
- Migration 0011 added `group_count`/`qualify_per_group` without grants → the edit page loads (its SELECT is allowed) but saving fails with the generic permission message because the UPDATE sets ungranted columns.
- Migration 0013: `grant select/update (group_count, qualify_per_group) on public.tournaments to authenticated`.
- Rule for future columns on `tournaments`: **always add an explicit select/update grant.**

## 11l. create_group_fixtures() — fixture creation for the group stage (migration 0014; RUN on TEST)

- `create_fixtures()` (source not in this repo) rejects the group-stage payload: knockout slots have no entries and no sources until the groups finish, and it may whitelist formats. Migration 0014 adds `create_group_fixtures(p_tournament, p_matches jsonb)` with the same validations (assigned role or creator; refuses existing fixtures; every non-null entry must be approved and belong to the tournament), inserting `group_label` / `home_qualifier` / `away_qualifier` inline and resolving `home_source_round`/`home_source_match_no` references to ids in a second pass. Audited as `fixtures.create`.
- The app routes format `groups` to this function; `set_match_slots()` (0011) remains the tool for advancing qualifiers into the knockout.
- Rule: group-stage fixture creation never touches `create_fixtures()`.

## 11m. Custom fixtures — organizer groups + manual matches (migration 0015; RUN on TEST)

- `tournaments.custom_groups` (jsonb): `{ entryId: "A" }` — the organizer's own group assignment for format `groups`; null = automatic draw. **Explicit select/update grants included** (column-grant rule from 0013).
- `add_custom_match(p_tournament, p_home, p_away, p_label, p_group)`: inserts one scheduled match; both entries must be approved and belong to the tournament; a repeated `round_label` joins that round (match_no + 1), otherwise a new round starts; optional group letter (uppercased); audited `match.custom_add`.
- The fixtures page shows a **Custom Groups card** (drives preview + creation) and an **Add Match card** (both branches); `create_fixtures()` is still never used for groups — `create_group_fixtures()` (0014) handles generation, `add_custom_match()` handles hand-made rows.

## 11n. Organizer profile, organization branding, tournament branding (migration 0012 in the 0012+ numbering: `20261219000012_organizer_profile_branding.sql`; DRAFT, NOT YET RUN)

- `profiles` gains: `avatar_url`, `bio` (max 500), `location`, `contact_email`, `contact_phone`, `contact_visibility` (`private` default / `public`), `facebook_url`, `instagram_url`, `youtube_url`, `website_url`.
- `organizations` gains `logo_url`, `location`, `description`; `tournaments` gains `banner_url`, `logo_url` (tournament banner UI comes later).
- One public `media` storage bucket: public read, writes only into the caller's own folder (`avatars/{uid}`, `orgs/{uid}`, `tournaments/{uid}`), 2 MB JPG/PNG/WebP enforced in the app.
- `public_organizer(org_id)` (security definer): the ONLY public read of profiles/organizations — returns safe fields for organizations owning at least one PUBLISHED tournament; contact details only when `contact_visibility = 'public'`. The public hub calls it tolerantly, so pages keep working before this migration runs.
- New grants are table-level `select, update` to `authenticated` (the base schema grants column-by-column — the 0013 lesson); RLS still limits rows to their owner.
- App: Settings → Organizer profile (full form + avatar) and workspace branding (logo, location, about), public page `/org/[id]`, organizer card on `/t/[slug]`.

## 11a. Next step

Build the Next.js app foundation on top of this database (login and workspace pages), testing each piece.

## 12. Document history

- 0.15: custom fixtures — `custom_groups` (+ grants) and `add_custom_match()` (drafted, not yet run; MUST run before the deploy that selects `custom_groups`).
- 0.14: `create_group_fixtures()` for the group stage (drafted, not yet run).
- 0.13: select/update grants for `group_count`, `qualify_per_group` (drafted, not yet run).
- 0.12: allow `groups` in the `tournaments.format` check (drafted, not yet run).
- 0.11: group stage — `group_count`, `qualify_per_group`, `group_label`, qualifier codes, `set_match_slots()` (drafted, not yet run).
- 0.10: match schedule — `matches.scheduled_at`, `set_match_time()`, `schedule_fixtures()` (drafted, not yet run).
- 0.9: lineups, per-tournament match settings, on-field rules, added time (run on the TEST project; M7 42/42 PASS, reported by the founder).
- 0.8: squads, live football events, scoring lock, man of the match and delete protection (drafted, not yet run).
- 0.7: registration, fixtures and results sections added (results migration drafted, not yet run).
- 0.6: tournament details migration (0004) run and tested on the TEST project.
- 0.5: migrations run and tested on the TEST project; grants migration added.
- 0.4: Milestone 1 tables approved; draft migration prepared.
- 0.3: scorekeeper links support two modes (signed-in default, link-only with extra limits).
- 0.2: roles approach approved; added access requests, invitation links and scorekeeper limits.
- 0.1: first draft.


## 2026-12-19: migration 0016 — fix create_group_fixtures (the real "permission" error)

- **Root cause of "The fixtures could not be saved. You may not have permission
  to create fixtures."**: the app calls
  `create_group_fixtures({ p_tournament, p_matches })` (jsonb payload, same shape
  as base `create_fixtures`), but migration 0014 created a **six-parameter**
  function → PostgREST "could not find the function" → not a P0001 RAISE → the
  action's generic fallback (which read like a permissions bug).
- **0016** creates the jsonb overload the action actually calls: validates the
  payload (approved `entries`, uuid guards, match_no present), inserts with
  `home_source_match_id` resolved from (round, match_no), derives
  `group_count`/`qualify_per_group` from what was created, audits to
  `audit_logs`, same creator/manager permission rule as
  `set_match_time`/`schedule_fixtures`, explicit revoke/grant.
- **Drops** the dead 0014 variant (its qualifier defaults crashed with 22P02).
- The action's fallback toasts now include the real error message.
- Rule reaffirmed: **the RPC signature in the action and in the migration must
  be cross-checked** — tsc/eslint cannot catch a p_matches vs positional mismatch.

## 2026-12-19: migration 0017 — qualifier rows may have no teams

- 0016's validation required a uuid on every payload row; group-stage payloads
  contain qualifier matches whose home/away entries are NULL by design (filled
  later from `home_source_match_id` / `home_qualifier` codes) -> P0001
  "Every match needs both teams" on every save.
- 0017: validate ids only when present (uuid + approved entry); a row with no
  qualifier code must have both teams; source references resolved in a second
  pass over the whole payload (order-independent, 0014 behaviour);
  `round_label` defaults to ''.
## 2026-12-19: migration 0018 — the real "both teams" rule (per side)

- 0017's rule 3 demanded a team whenever `home_qualifier` was null, but
  later knockout rounds (semis/finals) have NO teams and NO codes — only
  `home_source_match_id` pointers (`singleElimination.side()` returns
  `{ entry: null, source }`). Every save died at the first semi with
  'Every match needs both teams'.
- 0018: a side is valid if it has **at least one of** an entry id, a source
  match number, or a qualifier code. Only all-three-missing raises.
- Row inventory for group payloads: group matches = entries; KO round 1 =
  codes ('A1','B1'); later KO rounds = sources; byes = a code on one side.
## 2026-12-19: migration 0019 — matches has no organization_id

- Runtime error "organization_id ... matches ... was not created": matches has
  NO organization_id column (org flows in via tournaments). Only our own
  0014/0015/0018 ever referenced it — nothing in the base schema does.
- 0019 rewrites create_group_fixtures AND add_custom_match without the column
  (matches.created_by kept: base functions set_lineup/set_match_time read it)
  and guards both audit inserts with to_regclass so a missing audit_logs can
  never roll back the main write.
- Lesson: columns used in INSERTs must be proven (SAVED_MATCH_COLUMNS or a
  base-function reference), not inferred by analogy from other tables.
## 2026-12-19: migration 0020 — matches has no created_by either

- 0019's insert then failed on created_by: matches has NEITHER organization_id
  nor created_by. All other written columns are proven (SAVED_MATCH_COLUMNS is
  selected successfully by the fixtures pages; tournament_id everywhere).
- 0020 = 0019 minus created_by in both functions. Permission checks keep using
  tournaments.created_by (exists) and role_assignments (exercised already).
- Known landmine: base-schema functions set_lineup / set_match_time (0009/0010)
  read v_match.created_by at runtime — they will fail the same way when used;
  fix on report.
## 2026-12-19: migration 0021 — set_match_time read matches.created_by

- 0010 selected `v_match public.matches%rowtype` and checked
  `v_match.created_by` — column does not exist (proven by 0019/0020) ->
  runtime error on every call -> app fallback "The kick-off time could not be
  set. You may not have permission."
- 0021: same signature; permission via tournaments.created_by +
  role_assignments; audit insert guarded with to_regclass.
- The last known matches.created_by references are gone (0009's set_lineup
  joins tournaments and was always safe).
## 2026-12-19: migration 0022 — match_lineups pre-existed without is_starter

- "column is_starter of relation match_lineups does not exist": the base
  schema already had match_lineups (match_id, side, player_id), so 0009's
  `create table if not exists` silently SKIPPED and the table never gained
  the lineup columns. Function and app agreed on is_starter; only the table
  was behind.
- 0022: `add column if not exists is_starter boolean not null default false`
  (backfills), side index, RLS + the 0009 select policy (a pre-existing table
  may have had no usable policy — the panel would show empty), select grants,
  and `create table if not exists audit_logs` (set_lineup audits unguarded).
- Rule: when a migration creates a table the base schema may already define,
  follow with guarded `add column` repairs for every NEW column — `if not
  exists` on CREATE TABLE hides the mismatch until runtime.

## 2026-12-21: migration 0026 — platform admin, subscriptions, launch promo (TEST first)

New tables: `platform_admins` (explicit allowlist, no client policies — grants only via `select public.grant_platform_admin('email')` / `revoke_platform_admin('email')` in the SQL editor), `plans` (code, prices, `limits` jsonb, `features` jsonb — world-readable config, writes only through `admin_update_plan`), `subscriptions` (user- or org-owned, status trialing/active/past_due/expired/cancelled/suspended, ends_at, trial_ends_at, renewal, payment_status, granted_by_admin + reason; owner-readable), `platform_promo` (ONE global row: is_active, is_paused, starts_at, ends_at, duration_days — world-readable). `profiles` gains `suspended_at` / `suspended_reason`.

Functions (all SECURITY DEFINER, revoked from anon/public, granted to authenticated only where they self-check): `is_platform_admin(user)`, `my_entitlements(user)` → plan/source(promo|subscription|trial|admin_grant|free)/is_premium/expires_at/is_suspended/limits/features — resolution order **promo > live subscription > free**, timestamps compared to **server time**, no per-user promo rows; `assert_entitled(feature)` (throws for suspended accounts and the active-tournament limit — wired into create-tournament); `admin_platform_stats`, `admin_users`, `admin_user_detail`, `admin_tournaments`, `admin_activity` (read via RPC — tables themselves stay locked), `admin_set_user_suspended`, `admin_grant_subscription`, `admin_revoke_subscription`, `admin_update_plan`, `admin_promo_update`, `admin_set_tournament_state` (archive/suspend/restore with prev-status restore), `delete_tournament` (owner/role-assignee/admin; **refuses when payment records exist** — archive instead; cascades per the §11 delete-protection design; cleans leftover teams defensively; audits `tournament.deleted`), `archive_tournament` (owner/admin; audits `tournament.archived`). All admin changes write `audit_logs` rows with reason + before/after in `details` (`admin.*` actions).


## 12. Batch N: banner studio, storage policies, admin bootstrap (migration `20261223000000` — NOT YET RUN)

- `tournaments.banner_config` (jsonb — template, accent, title, subtitle, textPosition, showDetails, objectPosition) and `tournaments.banner_thumb_url` (640×360 WebP thumbnail used on cards). Images stay in Storage; these are paths/metadata only.
- Storage `media` bucket: per-tournament folders `tournaments/{tournament_id}/…`. `media_tournament_writable(path, uid)` + three storage policies: only the tournament's creator/owner/manager (or a platform admin) may insert/update/delete under that folder. **If the Policies page blocks policy creation on `storage.objects` (error 42501), the function falls back to a RAISE NOTICE and the storage rules must be set in the Supabase Dashboard under Storage → Policies — the SQL is printed in the notice.**
- `assert_storage_quota(bigint)` — refuses uploads past the workspace's plan storage limit (`plan_limits.storage_mb`); called from the server upload path.
- `reports` and `matches_reports` (new tables): users file profile/match reports (insert own, see own); moderation happens only through the admin RPCs below. Status: open / resolved / dismissed.
- Admin RPCs (SECURITY DEFINER, `is_platform_admin()` guarded): `admin_storage_stats()`, `admin_organizations(query, limit, offset)`, `admin_users_filtered(query, role, limit, offset)` (roles: all/organizer/player), `admin_subscriptions_list()`, `admin_reports()` / `admin_resolve_report()`.
- Super Admin bootstrap: `admin_bootstrap_state()` → {bootstrap_open, admin_count}; `admin_bootstrap_grant(uuid)` inserts the FIRST platform admin only (refuses if `platform_admins` has any row; only the signed-in account). Afterwards more admins come from `grant_platform_admin(email)` in the SQL editor only.


## 13. Batch P: online registration (migration `20261224000000` — NOT YET RUN)

Public online registration plus the organizer management columns behind it.
**TEST project first. MUST run before deploying the web build** that includes
the `/t/[slug]/register` pages (the app selects the new `tournaments`
columns).

- `tournaments` gains `registration_opens_at` (timestamptz; null = open now)
  and `max_entries` (capacity; null = unlimited; > 0). **Explicit
  select/update grants added (column-grant rule from 0013).**
- `entries` gains `user_id` (auth.users FK — the verified account behind an
  online registration), `source` (`manual`/`paste`/`online` — how the entry
  got in), `reference` (`KH-XXXXXXXX`, the public confirmation code),
  `rejection_reason` (organizer-only). Two hard indexes:
  `entries_one_per_user` (unique tournament+user — the race-proof duplicate
  guard) and a partial unique on `reference`.
- RLS: an additive `entries_select_own` policy (registrant reads their own
  entries). Organizer policies untouched; browsers still cannot insert,
  update or delete entries directly.
- `public_entry_count(uuid)` (definer, anon+authenticated): capacity count of
  published tournaments only — statuses that consume a slot are
  `draft/submitted/awaiting_review/awaiting_payment/approved`
  (NOT rejected/withdrawn/cancelled/waitlisted). No PII, ever.
- `register_online(...)` — THE public registration function. SECURITY
  DEFINER, `authenticated` only (verified identity required; the
  organizer-only `add_entry()` is never reused for public registration).
  Enforces server-side: published tournament; open window (opens_at/deadline,
  deadline day inclusive); capacity under `pg_advisory_xact_lock` (no races
  — over-capacity registrations land as `waitlisted`); participant type comes
  from the tournament, never the client; field rules mirrored from
  `web/src/lib/registration.ts`; one entry per person per tournament; an
  anti-abuse cap of 5 registrations per user per hour. Audited as
  `registration.created` (to_regclass-guarded). The teams→participants FK
  column is resolved from the live schema at runtime (name not proven in this
  repo).
- `public_registration(text)` (definer, anon+authenticated): confirmation
  payload by reference — display name, status, fee info. **Never phones or
  emails.** The unguessable reference acts as the capability to view.
- Online entries land in `awaiting_review` (or `waitlisted` when full);
  organizers approve/reject (with `rejection_reason`)/waitlist via the
  existing Entries screens. Payments stay a manual, append-only ledger.

## 2026-12-14: migration 20261226000000 — team registration, team logos, payment instructions

- `teams.logo_url` (text, nullable; `add column if not exists`) — optional team logo; NULL shows nothing.
- `tournaments.payment_methods` (jsonb, default `[]`) + `tournaments.payment_required_before_approval` (boolean, default false) — organizer payment instructions; column grants added (rule 0013).
- `register_online(uuid, text x8, jsonb)` — new optional `p_team_logo` + `p_members` (roster rows `{name, shirt_number}` into `team_members`, mirroring the squad rules). The old 8-argument signature is kept as a wrapper.
- Helpers (called by `register_online`): `kh_insert_row(text, jsonb)`, `kh_teams_manager_col()`, `kh_register_online_checks(...)`, `kh_register_online_roster(...)`.
- `public_registration(text)` — returns `team_logo` and the tournament's payment configuration for the confirmation page.

## 2026-12-20: migrations 20261229000002/3 — full-time save fix, player statistics & awards (TEST first)

- **Full-time save (`20261229000002_fix_full_time_save.sql`):** the live console's Finish controls were hidden because a role lookup used SPACED role names ('tournament owner') while the database stores underscores ('tournament_owner'); the app now matches the database. `match_results_boss_guard` was refined to the documented policy: an **unconfirmed** result ("save for review") may be written by the boss or the match's scorekeepers (`kh_can_score`); **confirming** (or changing a confirmed result) stays boss-only. `match_events_void_guard` / `cancel_match_event` / `edit_match_result` now use `kh_is_tournament_boss()` (fixing the same space-name bug that locked managers out).
- **Player statistics (`20261229000003_player_stats_awards.sql`):** `tournament_player_stats(tournament)` derives goals/assists/cards/appearances/starts/minutes/clean sheets/shootouts from non-voided `match_events` of matches with a `match_results` row. Minutes come from lineups + substitution/card events. A clean sheet is credited only to a player who started as the goalkeeper (`match_lineups.role`) — nothing invents a goalkeeper. `award_candidates(tournament)` suggests Golden Boot / Playmaker / Golden Glove / Fair Play winners from those stats (ties → multiple candidates); Player of the Tournament, MVP and Best Defender are organizer-selected with no invented statistics. `tournament_awards` stores official winners (unique per tournament+award), written only through `set_tournament_award` (boss-only, audited; source is derived server-side: candidate = 'statistics', anyone else = 'organizer' override); only **confirmed** awards show publicly (`public_confirmed_awards`). `reassign_player` corrects player-to-team associations (boss-only, audited). Public reads: `public_player_stats(slug)` / `public_confirmed_awards(slug)` (published tournaments only).
- UI: `/t/[slug]/stats` (public leaderboards + awards + full table) and `/dashboard/tournaments/[id]/stats` (organizer leaderboards, awards management, player-team corrections).

## Automated Supabase pipeline

- Canonical CLI config: `supabase/config.toml`; active migrations remain in `supabase/migrations/`.
- `supabase/migration-manifest.json` detects edited, missing, renamed, or newly added migration files.
- `scripts/database/migration.py` provides read-only planning, confirmed apply, verification, and TEST proof controls. It never uses remote `db reset` or automatic history repair.
- `.github/workflows/database-test.yml` runs application checks before TEST. `.github/workflows/database-production.yml` is manual-only and requires a successful TEST proof plus the protected `production` environment approval.
- `20261229000004_database_pipeline_probe.sql` adds only a harmless probe function; it creates no table or user data.
- **Current status:** implementation and local controls are present; real TEST connection, legacy baseline review, and live migration verification are still pending. See `docs/SUPABASE_SETUP.md` and `docs/DATABASE_RECOVERY.md`.
