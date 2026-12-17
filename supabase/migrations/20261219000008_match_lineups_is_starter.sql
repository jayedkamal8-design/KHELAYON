-- Migration 0022: match_lineups pre-existed without is_starter.
--
-- ERROR: column "is_starter" of relation "match_lineups" does not exist.
-- The base schema already had a match_lineups table (match_id, side,
-- player_id), so 0009's `create table if not exists` silently skipped and the
-- table never got the lineup columns set_lineup writes and the live page
-- reads (is_starter). Adding the column in place — guarded, backfills
-- existing rows as non-starters.
--
-- Also in this file (all idempotent):
--   * side index (0009) if missing
--   * RLS + the 0009 select policy so the live page can READ lineups (a
--     pre-existing table may have had no usable policy — the panel would
--     just show empty)
--   * select grants for authenticated/service_role
--   * audit_logs created if the base schema lacks it (set_lineup writes an
--     audit row unguarded; create table if not exists = no-op when present)
--
-- Run on TEST, then production. Verify: save a lineup -> "Lineups saved."

alter table public.match_lineups
  add column if not exists is_starter boolean not null default false;

comment on column public.match_lineups.is_starter is
  'True = starts the match; false = bench. Added by 0022 (base table pre-existed without it).';

create index if not exists match_lineups_side_idx
  on public.match_lineups (match_id, side);

alter table public.match_lineups enable row level security;

drop policy if exists "Lineups are visible to tournament people"
  on public.match_lineups;

create policy "Lineups are visible to tournament people"
  on public.match_lineups for select
  using (
    exists (
      select 1
        from public.matches m
        join public.tournaments t on t.id = m.tournament_id
       where m.id = match_lineups.match_id
         and (t.created_by = auth.uid()
              or exists (
                   select 1 from public.role_assignments ra
                    where ra.user_id = auth.uid()
                      and (ra.tournament_id = t.id
                           or ra.organization_id = t.organization_id)))
    )
  );

grant select on public.match_lineups to authenticated;
grant select on public.match_lineups to service_role;

-- set_lineup audits every save; make sure the table exists (no-op if the
-- base schema already has it — its documented shape matches these columns).
create table if not exists public.audit_logs (
  actor_id uuid,
  action text,
  entity_type text,
  entity_id uuid,
  details jsonb,
  created_at timestamptz not null default now()
);
alter table public.audit_logs enable row level security;
