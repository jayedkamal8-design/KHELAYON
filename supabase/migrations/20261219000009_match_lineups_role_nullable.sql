-- Migration 0023: match_lineups.role is NOT NULL in the base schema, but
-- set_lineup (and the live page) use is_starter instead — the insert provides
-- no role -> 23502 "null value in column role".
--
-- ERROR: null value in column "role" of relation "match_lineups" violates
--        not-null constraint
--
-- Fix: drop the NOT NULL on role. Nothing in the app reads it (the live page
-- selects side, player_id, is_starter); CHECK constraints, if any, pass on
-- null. Existing rows are unaffected.
--
-- If a toast ever names ANOTHER column of match_lineups, run:
--   select column_name, data_type, is_nullable, column_default
--   from information_schema.columns
--   where table_name = 'match_lineups' order by ordinal_position;
-- and paste the output — that list settles every remaining mismatch at once.
--
-- Run on TEST, then production. Verify: save a lineup -> "Lineups saved."

alter table public.match_lineups
  alter column role drop not null;

comment on column public.match_lineups.role is
  'Base-schema lineup role. Unused by the app (is_starter is authoritative); made nullable by 0023.';
