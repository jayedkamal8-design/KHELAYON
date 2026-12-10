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
