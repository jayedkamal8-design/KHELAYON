-- Harmless, additive pipeline probe. It creates no table, row, or user data.
-- The database workflow calls this function after db push and verifies the ledger.

create or replace function public.khelayon_database_pipeline_probe()
returns text
language sql
immutable
security invoker
set search_path = public
as $$
  select 'ok'
$$;

revoke all on function public.khelayon_database_pipeline_probe() from public, anon;
grant execute on function public.khelayon_database_pipeline_probe() to authenticated, service_role;
