# KHELAYON: Database Design

**Version:** 0.3 (draft)
**Status:** DESIGN ONLY. No tables exist yet. Nothing here is created until you approve it and it is added through migrations.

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

## 11. Next step

After approval, we design each table in detail (columns, constraints, access policies) for **Milestone 1 only**, not the whole database at once.

## 12. Document history

- 0.3: scorekeeper links support two modes (signed-in default, link-only with extra limits).
- 0.2: roles approach approved; added access requests, invitation links and scorekeeper limits.
- 0.1: first draft.
