# KHELAYON: Development Plan

**Version:** 0.1 (draft)
**Rule:** one manageable feature at a time. Nothing is "done" until tested and inspected.

## Milestone 0: Foundation (current)
- [x] PRD.md drafted
- [x] ARCHITECTURE.md drafted
- [x] DATABASE.md drafted (needs approval of the roles approach)
- [x] Documentation files created
- [ ] Documents uploaded to GitHub
- [ ] Supabase and Vercel accounts prepared
- [ ] Development conventions agreed

## Milestone 1: Application foundation
- [x] Next.js project created and deployed on Vercel (test database connected)
- [ ] Design system
- Authentication
- Personal organizer workspace
- Organization workspace and memberships
- Roles and permissions (server-enforced)
- Tournament creation
- Basic public tournament page

## Milestone 2: Registration
Forms, team/individual/pair entries, participant management, approval workflow, manual payment tracking.

## Milestone 3: Competition engine
Stages, groups, fixtures, round-robin, single elimination, group-to-knockout, standings, progression.

## Milestone 4: Sport engines
Football, cricket, badminton, quick and detailed scoring, result approval.

## Milestone 5: Operations and publishing
Venues, scheduling, notifications, public match centre, Media Studio, exports.

## Milestone 6: Testing and pilot
Security review, functional, mobile and performance testing, a real tournament pilot.

## Working method per feature
1. Understand the requirement
2. Explain the solution
3. Identify affected modules
4. Plan
5. Implement a small piece
6. Test and inspect
7. Explain what changed
8. Update documents
9. List remaining issues
10. Move on


## Current milestone (approved 2026-12-10)
- [ ] Step 0: font fix deployed (Vercel shows Ready)
- [x] Step 1: migration 0004 and tests (15/15 PASS on TEST project)
- [ ] Step 2: dashboard shell with real tournament data and honest empty states
- [ ] Step 3: tournament list and 3-step creation flow
- [ ] Step 4: tournament detail page, workspace and profile settings
- [ ] Step 5: landing page redesign from the approved components


## Progress update 2026-12-13 (reported by the founder unless noted)
- [x] Step 0: font fix deployed
- [x] Step 2: dashboard shell with real tournament data
- [x] Step 3: tournament list and 3-step creation
- [x] Step 4: tournament detail, edit, publish, settings; public tournament page
- [x] Step 5: landing page redesign
- [x] Registration (entries, manual payments)
- [x] Fixtures (round robin, single elimination, preview, reset, public list)
- [ ] Results and standings (batch E and migration 0007 written, NOT yet run or tested)
- [ ] Scheduling and venues; assignments for scorekeepers
- [ ] Online registration form for participants
- [ ] Detailed scoring (football events, cricket ball by ball, badminton rally points)
- [ ] Media Studio, notifications, exports
- [ ] Production Supabase project, security review, pilot


## Progress update 2026-12-14
- [ ] Batch F: squads, football live scoring, public live page, man of the match (written, NOT yet run or tested)
- [ ] Batch G: cricket ball-by-ball scoring (innings, overs, extras, wickets, scorecards, winning margin, man of the match)
- [ ] Batch H: badminton rally-by-rally live scoring
- [ ] Assign scorekeepers to matches; lineups
