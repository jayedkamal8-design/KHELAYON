# KHELAYON: Database Design

**Version:** 0.1 (draft)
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
2. **Access:** role assignments (scoped to an organization or a tournament)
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

## 5. Proposed approach for roles (NEEDS YOUR APPROVAL)

One "role assignment" record says: **this user** has **this role** within **this scope** (an organization or a specific tournament). A user can have many assignments.

Why: it matches your rule that organization membership must not automatically grant access to every tournament, and it allows several roles per user.

Roles: platform administrator, organization owner, tournament owner, tournament manager, registration editor, fixture and scheduling editor, scorekeeper, media editor, read-only viewer.

## 6. Access rules (plain language)

- Everything is private by default.
- Public pages show only fields marked public. Phone numbers, documents and payment details are never public.
- The server and database rules both check permissions (see ARCHITECTURE.md).
- A scorekeeper changes scores only for assigned matches; a fixture editor cannot change results; a media editor cannot change official scores.

## 7. Integrity rules

- Finalized match records are the source of truth.
- Active fixtures and existing results are never silently overwritten.
- Payments record who entered them; "paid" means "recorded", not "verified".
- No sensitive financial credentials are stored.
- Every change is a migration; every important action is audit-logged.

## 8. Open decisions

- Approve the role-assignment approach in section 5.
- Optional participant accounts or email links only.
- Which fields are public by default.

## 9. Next step

After approval, we design each table in detail (columns, constraints, access policies) for **Milestone 1 only**, not the whole database at once.

## 10. Document history

- 0.1: first draft.
