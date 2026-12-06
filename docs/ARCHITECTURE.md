# KHELAYON: Architecture

**Version:** 0.1 (draft)
**Status:** This is the PLAN. Nothing described here is built yet. When code exists, this document must be updated to describe what really exists.

## 1. Big picture (plain language)

KHELAYON is **one website application** (a "modular monolith"). Think of one building with clearly labelled rooms, not many separate buildings. This is simpler to build, test, deploy and fix, and it is right for a beginner-led product. We only split things apart later if there is a proven need.

## 2. The pieces and what each one does

| Piece | Job | Plain-language analogy |
|-------|-----|------------------------|
| GitHub | Stores the code and its history | The filing cabinet with every past version |
| Vercel | Hosts the website and deploys automatically when GitHub changes | The shopfront that is always open |
| Next.js + TypeScript | The website itself (pages and server logic) | The building |
| Tailwind CSS | Styling and layout | The paint and decoration |
| Supabase PostgreSQL | The database | The records room |
| Supabase Auth | Logins | The front-desk security |
| Supabase Storage | Uploaded files (logos, graphics) | The storage cupboard |
| Supabase Realtime | Live updates (e.g. live scores), only where useful | The live scoreboard wire |

## 3. Logical modules (the labelled rooms)

1. Identity (accounts, login)
2. Organizations (workspaces, memberships)
3. Tournaments
4. Sports (sport definitions and rules)
5. Registration
6. Competition (stages, groups, fixtures, progression)
7. Scheduling (venues, slots, conflicts)
8. Scoring (match records and events)
9. Statistics (standings, top scorers, rankings)
10. Payments (manual tracking only)
11. Publishing (public pages, Media Studio)
12. Notifications
13. Administration (platform admin, audit log)

**Rule:** sport rules, competition formats and scoring methods are separate concerns. For example, "round-robin" does not know whether the sport is football or badminton, and a sport does not know how fixtures are drawn. This is what lets us add a sport or format later without rebuilding.

## 4. Where code runs and what we trust

- **The browser is never trusted** for anything official. Scores, standings, progression and permissions are calculated and checked on the server.
- **Permissions are enforced twice:** in the server code and in database access rules (Supabase Row Level Security). Hiding a button is only cosmetic.
- **Secrets** (API keys, service-role keys) live only in Vercel and Supabase environment settings. They are never committed to GitHub and never sent to the browser.

## 5. Data principles

- A relational, normalized database (details go in DATABASE.md).
- Person, team, pair, platform account and tournament entry are **separate** things.
- **Finalized match records are the source of truth.** Standings are derived from them and can be recalculated at any time.
- Every database change is a **migration** (a saved, repeatable change script), never a manual edit.
- Important actions are written to an **audit log**.

## 6. Environments

- **Local/test:** a separate Supabase project for development and testing (recommended).
- **Production:** a separate Supabase project for real tournaments.
- Test data and real data must never mix.

## 7. How a change reaches the live site

1. A change is committed to GitHub.
2. Vercel builds it automatically and gives a preview link.
3. We check the preview.
4. Only then is it released to the live site.

## 8. Decisions made so far

- Modular monolith, not microservices.
- Stack: Next.js, TypeScript, Tailwind, Supabase, GitHub, Vercel.
- Manual payment tracking only in the first release.
- Free Vercel domain for now.

## 9. Open architectural decisions

- How roles and permissions are stored (to be decided in DATABASE.md).
- Whether participants get optional accounts or only email links.
- Notification channels for the first release (email only, or more).
- Languages and currency.

## 10. Document history

- 0.1: first draft from the master project instruction.
