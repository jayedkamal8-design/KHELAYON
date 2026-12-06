# KHELAYON: Testing

**Status:** No tests exist yet because no code exists yet.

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
(Empty. Entries will record date, what was tested, how, and the actual result.)
