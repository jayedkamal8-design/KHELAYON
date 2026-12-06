# KHELAYON: Product Requirements Document (PRD)

**Version:** 0.1 (draft)
**Status:** Planning only. Nothing has been built yet.

## 1. Vision

KHELAYON is a website where individuals and organizations run sports tournaments from start to finish, without scattered spreadsheets, messaging groups, manual fixture calculations or hand-made graphics.

Guiding principle: **sophisticated behind the scenes, simple in front of the user.**

## 2. Target users

- **Organizers** (individuals or organizations) who create and run tournaments.
- **Staff** (managers, registration editors, fixture editors, scorekeepers, media editors) who help organizers.
- **Participants** (players, teams, pairs) who register, preferably without creating an account.
- **Spectators** who view fixtures, results and standings on a public page, without registering.

## 3. Supported sports (initial)

1. **Football:** squads, lineups, goals, assists, cards, extra time, penalties.
2. **Cricket:** innings, overs, ball-by-ball scoring, wickets, extras, net run rate, ties, no-results. Rules are designed and tested separately.
3. **Badminton:** singles, doubles, mixed doubles, pair entries, one player in several categories, games and points.

More sports must be addable later without rebuilding the app.

## 4. Core capabilities (full product)

1. Workspaces: personal or organization; one user can belong to several.
2. Roles and permissions, checked on the server and scoped per organization or tournament.
3. Tournament creation and configuration.
4. Registration: teams, individuals, pairs, custom forms, approval, waitlists, CSV import/export.
5. Manual payment tracking (no money is processed by the platform).
6. Fixtures: round-robin, single elimination, group stage then knockout first; other formats later.
7. Scheduling: venues, courts, time slots, conflict warnings.
8. Match centre: quick result entry or detailed event scoring, with approval and audit history.
9. Automatic standings and statistics with configurable tie-breakers.
10. Public tournament page (mobile-friendly, no private data exposed).
11. Media Studio: branded graphics from real tournament data.
12. Notifications and announcements.

## 5. Non-negotiable rules

- Permissions are enforced on the server, not only by hiding buttons.
- Official scores, standings and progression are calculated on the server.
- Active fixtures and existing results are never silently regenerated or overwritten.
- A match is never finalized silently; results go through approval.
- A person, team, pair, platform account and tournament entry are separate concepts.
- Payments are recorded manually; "marked paid" is never described as "verified".
- Secrets live in environment variables and are never committed to GitHub.
- Important actions are written to an audit log.
- Every database change uses a migration.

## 5a. Quality bar

- No feature is called "done" until it is tested and the result inspected.
- Anything that could not be tested is listed as **unverified** in KNOWN_ISSUES.md.
- Documentation describes what actually exists, not only the plan.

## 6. Technology (planned)

Next.js, TypeScript, Tailwind CSS, Supabase (PostgreSQL, Auth, Storage, Realtime), GitHub, Vercel. A modular monolith: one application with clearly separated modules (identity, organizations, tournaments, sports, registration, competition, scheduling, scoring, statistics, payments, publishing, notifications, administration).

## 7. Milestones

| # | Milestone | Summary |
|---|-----------|---------|
| 0 | Foundation | PRD, architecture, database design, conventions, documentation |
| 1 | App foundation | Next.js app, design system, login, workspaces, memberships, tournament creation, basic public page |
| 2 | Registration | Forms, entries, participants, approval, manual payments |
| 3 | Competition engine | Stages, groups, fixtures, round-robin, knockout, standings |
| 4 | Sport engines | Football, cricket, badminton, quick and detailed scoring, approval |
| 5 | Operations and publishing | Venues, scheduling, notifications, public match centre, Media Studio, exports |
| 6 | Testing and pilot | Security review, mobile and performance tests, a real tournament |

## 8. Out of scope for the first release

- Payment processing or holding money.
- Direct publishing to Instagram or WhatsApp.
- Advanced formats (double elimination, Swiss, custom hybrids).
- Microservices.

## 9. Open decisions

- How roles and permissions are stored in the database.
- Whether participants get optional accounts or only email links.
- Separate test and live databases (recommended: yes).
- Languages and currency.
- Notification channels for the first release.

## 10. Document history

- 0.1: first draft created from the master project instruction.
