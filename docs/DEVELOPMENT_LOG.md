# KHELAYON: Development Log

A running diary of what was done and why. Newest entry at the top.

## 2026-12-06 (newest of all): Milestone 1 database tested
- Migrations 0001 and 0002 run on the TEST Supabase project (khelayon-test). Access tests: 13/13 PASS after one fix (missing table grants, added as migration 0002) and one test-script fix.
- Not yet run on any live project. No app code yet.

## 2026-12-06 (newer): Milestone 1 database
- Founder approved the 6-table Milestone 1 design and the personal-workspace approach.
- DATABASE.md updated to 0.4. Draft migration 20261206000000_milestone1_foundation.sql written. NOT run, NOT tested.

## 2026-12-06 (latest): Scorekeeper access modes
- Founder wants both email sign-in and link-only scorekeeper access. Decision: organizer picks per link; sign-in is the default; link-only has extra limits.
- DATABASE.md updated to version 0.3.

## 2026-12-06 (later): Roles decision
- Roles approach approved: user + role + scope (organization or tournament).
- New requirement: people can request a role from their phone for organizer approval, or the organizer shares an invitation link. Scorekeepers can change scores only, not player information.
- DATABASE.md updated to version 0.2.
- Supabase and Vercel accounts reported as created. Documents reported as uploaded to the docs folder (not verified by Claude).

## 2026-12-06: Milestone 0 begins
- Project named KHELAYON; GitHub repository created (contains README.md).
- Drafted PRD.md, ARCHITECTURE.md, DATABASE.md, DEVELOPMENT_PLAN.md, DEVELOPMENT_LOG.md, CHANGELOG.md, TESTING.md, KNOWN_ISSUES.md.
- No code written. No database created.
