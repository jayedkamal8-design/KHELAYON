-- KHELAYON: allow the 'groups' competition format
-- STATUS: DRAFT, NOT YET RUN. Run on the TEST Supabase project first, then
-- production (before or with the deploy that offers "Group stage").
--
-- tournaments.format was added with a check that only allowed
-- 'single_elimination' and 'round_robin', so creating a group-stage
-- tournament fails with a check-violation and the app shows
-- "The tournament could not be saved. Please try again."

-- Drop the old whitelist (by name first, then any other check that mentions
-- the old values, in case it was named differently).
alter table public.tournaments
  drop constraint if exists tournaments_format_check;

do $$
declare
  c record;
begin
  for c in
    select conname
      from pg_constraint
     where conrelid = 'public.tournaments'::regclass
       and contype = 'c'
       and (pg_get_constraintdef(oid) like '%round_robin%'
            or pg_get_constraintdef(oid) like '%single_elimination%')
  loop
    execute format('alter table public.tournaments drop constraint %I', c.conname);
  end loop;
end $$;

alter table public.tournaments
  add constraint tournaments_format_check
  check (format in ('single_elimination', 'round_robin', 'groups'));
