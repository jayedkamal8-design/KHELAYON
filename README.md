# KHELAYON

**Every Sport. Every Tournament. One Platform.** A tournament-management platform for local
sports organizers in Bangladesh — create and publish tournaments, take registrations (individual,
pair or team, with rosters and optional team logos), run fixtures and standings, manage live
results, and configure registration-payment instructions — with a public page and QR code for
every tournament.

Live: [khelayon-web.vercel.app](https://khelayon-web.vercel.app/) ·
Repository layout: `web/` (Next.js 16 app) · `supabase/migrations/` (SQL) · `docs/` (source of truth).

## Features

- **Organizers:** workspace per account · tournament create/edit/publish · banner studio ·
  entries management (manual + bulk paste, approve/reject/waitlist) · squads & rosters ·
  fixtures: round robin, single elimination, group stage + knockout qualifiers, custom groups
  and custom matches · quick results for football/cricket/badminton (football has a live event
  console) · standings with per-sport tie-breakers · CSV export · manual payment tracking ·
  Free/Paid registration with organizer-defined payment methods (bKash, Nagad, Rocket, bank).
- **Participants:** discover published tournaments · register as individual, pair or team ·
  create a team with players and an optional logo · real registration reference · confirmation
  page with payment instructions · duplicate-registration protection.
- **Platform:** one-time Super Admin bootstrap · pricing, subscriptions and a 30-day promo ·
  storage usage · audit logs · QR codes with canonical URLs only.

## Development

```bash
cd web
npm install
npm run dev        # http://localhost:3000
```

| Command | Purpose |
| --- | --- |
| `npm test` | node --test unit + static policy suite (70 tests) |
| `./node_modules/.bin/tsc --noEmit` | TypeScript check (use the local binary, not `npx`) |
| `./node_modules/.bin/eslint src tests` | lint (must stay at 0 problems) |
| `npm run build` | production build |

Supabase credentials go in `web/.env.local` (`NEXT_PUBLIC_SUPABASE_URL`,
`NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`) — never commit them.

## Documentation

| Doc | Contents |
| --- | --- |
| [docs/AUTH.md](docs/AUTH.md) | Google + magic-link auth, callbacks, sessions |
| [docs/DATABASE.md](docs/DATABASE.md) | schema, RLS, RPCs, migration rules |
| [docs/SUPABASE_SETUP.md](docs/SUPABASE_SETUP.md) | one-time Supabase/GitHub connection setup |
| [docs/DATABASE_WORKFLOW.md](docs/DATABASE_WORKFLOW.md) | automated TEST and approved PRODUCTION migrations |
| [docs/DATABASE_RECOVERY.md](docs/DATABASE_RECOVERY.md) | baseline, failure, backup, and recovery runbook |
| [docs/TESTING.md](docs/TESTING.md) | test strategy and the live SQL check log |
| [docs/PRODUCTION.md](docs/PRODUCTION.md) | production Supabase + Vercel cutover runbook |
| [docs/RELEASE_CHECKLIST.md](docs/RELEASE_CHECKLIST.md) | launch readiness, known limitations |
| [docs/ADMIN_LAUNCH.md](docs/ADMIN_LAUNCH.md) | Super Admin bootstrap runbook |
| [docs/KNOWN_ISSUES.md](docs/KNOWN_ISSUES.md) | blockers, limitations, environment traps |
| [docs/DEVELOPMENT_LOG.md](docs/DEVELOPMENT_LOG.md) | running diary of decisions |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | system design |

## Status

Final stabilization pass complete (2026-12-18): all gates green. **The live site still runs on
the TEST Supabase project** — see [docs/PRODUCTION.md](docs/PRODUCTION.md) before public launch.
