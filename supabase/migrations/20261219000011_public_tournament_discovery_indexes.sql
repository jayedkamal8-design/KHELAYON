-- KHELAYON: indexes for the public tournament directory.
-- Safe to run more than once. No data is changed.
create index if not exists tournaments_public_discovery_idx
  on public.tournaments (status, start_date);

create index if not exists tournaments_public_sport_discovery_idx
  on public.tournaments (status, sport, start_date);
