# KHELAYON: Testing

**Status:** Database access-rule tests exist for Milestone 1 (SQL script). No application code tests yet because no application code exists yet.

## Principles
- A feature is not finished until it is tested and the result is inspected.
- A test is reported as passed only if it was actually run and the output checked.
- Anything that could not be run is listed as **unverified** in KNOWN_ISSUES.md.

## Planned test types
1. **Rule tests:** fixture generation, standings, tie-breakers, progression. Cricket rules are tested separately.
2. **Permission tests:** each role can do only what it should, checked on the server.
3. **Database access tests:** users cannot read or change data outside their scope.
4. **Manual walkthroughs:** step-by-step checks, especially registration and scoring.
5. **Mobile checks:** public pages and scoring on small screens.
6. **Pilot:** a real tournament with real organizers.

## Test log
### 2026-12-06: Milestone 1 database access rules (TEST Supabase project)
- **What was run:** migrations 20261206000000 (tables, rules) and 20261206000100 (grants), then `milestone1_access_tests.sql`.
- **First run:** failed with "permission denied for table organizations". Cause: the first migration did not grant table permissions to signed-in users. Fixed by migration 0002.
- **Second run:** the results table was hidden because the script ended with ROLLBACK. Script corrected.
- **Final result:** 13 of 13 checks PASS (setup, plus 12 access checks): users only see their own workspace; creators become tournament owner; another user cannot see drafts, create tournaments in someone else's workspace, grant themselves roles, rename others' tournaments or write to audit_logs; visitors see published tournaments only.
- **Limits of this test:** run in SQL with simulated roles, not through a real app login. Not covered yet: organization membership changes, deleting role assignments, updates by managers, organization renaming, the create_organization function, public-field restrictions. Not yet run on any live project.


### 2026-12-08: Website to test database connection
- **What was run:** local `npm run build` (found one error, fixed), then Vercel deployment.
- **Result:** the live home page displayed "Database connected (1 published tournaments)", matching the one published test tournament left by the access tests. Reported by the founder; not independently checked.
- **Limits:** only a public read of published tournaments was exercised. No sign-in, no writes, no automated tests yet.

### 2026-12-10: Tournament details (migration 0004), TEST Supabase project
- **What was run:** `20261210000000_tournament_details.sql`, then `milestone2_tournament_tests.sql`.
- **Result:** 15 of 15 checks PASS on the first run (setup; valid creation with all new fields; rejection of football with pair entries, unknown format, negative fee, deadline after start, over-long description, padded name; owner can edit; another user cannot edit or create in someone else's workspace; the unfiltered published-tournament read is visible to others while a workspace-filtered list is not; creation and edits write audit entries).
- **Limits:** SQL with simulated roles, not through the website. The website does not use the new fields yet. Not run on any live project.

### 2026-12-11 to 12-13: registration, fixtures and results
- **Registration (migration 0005, milestone3_registration_tests.sql, 30 checks):** reported by the founder as passing on the TEST project, along with the registration screens. Not independently verified by Claude.
- **Fixtures (migration 0006, milestone4_fixtures_tests.sql, 29 checks):** reported by the founder as passing on the TEST project, along with the fixtures screens. Not independently verified by Claude.
- **Results (migration 0007, milestone5_results_tests.sql, 30 checks):** written, NOT YET RUN.
- **Offline logic checks run by Claude (no database, no browser):** 31 on tournament validation and formatting; 43 on payment status, entry and payment validation; 484 on the fixture generator (round robin and knockout for 2 to 33 entries, determinism, byes, bracket links); 16 on fixture display; 66 on result rules, retirements, standings for all three sports and result text (re-run in full after fixing the retirement scoring bug).
- **Type checks:** all batches type-check against stubbed framework types. Real `npm run build` runs were done by the founder, not by Claude.
- **Limits:** SQL tests simulate users inside the database. There are no automated browser tests. Mobile and visual checks are manual.

### 2026-12-14: live scoring (batch F)
- **Migration 0008 and milestone6_live_tests.sql (39 checks):** written, NOT YET RUN.
- **Offline checks run by Claude:** 41 on football live logic (score from events, own goals, cards, substitutions, clock and added time, period transitions, extra time, shootouts, finishing into a result); 9 on the live data loader. All passed (one expected value in a test was wrong by one minute and was corrected; the code was right).
- **Type check:** the whole project, with batch F, type-checks against stubbed framework types.
