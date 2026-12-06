# KHELAYON: Known Issues

## Open decisions
- Exact expiry and limits for link-only scorekeeper mode.
- Participant accounts: optional accounts or email links only.
- Languages and currency.
- Notification channels for the first release.

## Unverified items
- Whether the documents are in the GitHub docs folder (reported by the founder; not checked directly because GitHub access was rate-limited).
- Whether Supabase and Vercel accounts are set up (reported by the founder).

- The Milestone 1 migration has not been run or tested anywhere. Its access rules (Row Level Security) must be verified with real test accounts before use.

## Security notes for later
- Link-only scoring cannot identify the person; actions are logged by link label only. Must stay limited to assigned matches and never finalize results.
- Invitation links must be scoped, expiring and revocable; a shared link must never grant more than its stated role.

## Bugs
None yet. No code exists.
