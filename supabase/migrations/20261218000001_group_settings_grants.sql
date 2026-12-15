-- KHELAYON: grants for the group-stage settings columns
-- STATUS: DRAFT, NOT YET RUN. Run on the TEST Supabase project first, then
-- production.
--
-- The base schema grants SELECT and UPDATE on tournaments COLUMN BY COLUMN
-- (migration 0009 had to do the same for the match-settings columns), so the
-- columns added by migration 0011 need explicit grants. Without them the
-- edit page still loads, but saving fails with
--   "Your changes could not be saved. You may not have permission to edit
--    this tournament."
-- because the UPDATE statement sets an ungranted column.

grant select (group_count, qualify_per_group)
  on public.tournaments to authenticated;

grant update (group_count, qualify_per_group)
  on public.tournaments to authenticated;
