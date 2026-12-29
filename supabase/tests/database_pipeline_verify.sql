-- Read-only schema, integrity, and security checks for the database pipeline.
-- Every row must have passed = true. No user data is read or changed.
with checks as (
  select 'core_tables' as check_name,
         (select count(*) = 0
            from (values
              ('profiles'), ('organizations'), ('organization_members'),
              ('tournaments'), ('role_assignments'), ('audit_logs'),
              ('matches'), ('match_events'), ('match_results'),
              ('match_lineups'), ('entries'), ('teams'), ('team_members')
            ) as expected(name)
            left join pg_catalog.pg_tables actual
              on actual.schemaname = 'public' and actual.tablename = expected.name
           where actual.tablename is null) as passed,
         'required public tables' as details
  union all
  select 'migration_ledger',
         to_regclass('supabase_migrations.schema_migrations') is not null,
         'Supabase migration history table'
  union all
  select 'rls_enabled',
         (select count(*) = 0
            from pg_catalog.pg_class c
            join pg_catalog.pg_namespace n on n.oid = c.relnamespace
           where n.nspname = 'public'
             and c.relname in (
               'profiles', 'organizations', 'organization_members', 'tournaments',
               'role_assignments', 'audit_logs', 'matches', 'match_events',
               'match_results', 'match_lineups', 'entries', 'teams', 'team_members',
               'tournament_awards')
             and not c.relrowsecurity) as passed,
         'RLS must remain enabled on core tables'
  union all
  select 'required_functions',
         (select count(distinct p.proname) = 13
            from pg_catalog.pg_proc p
            join pg_catalog.pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public'
             and p.proname in (
               'kh_is_tournament_boss', 'kh_can_score', 'match_results_boss_guard',
               'match_events_void_guard', 'cancel_match_event', 'edit_match_result',
               'tournament_player_stats', 'award_candidates', 'set_tournament_award',
               'reassign_player', 'public_player_stats', 'public_confirmed_awards',
               'khelayon_database_pipeline_probe')) as passed,
         'authorization, stats, awards, and pipeline functions'
  union all
  select 'required_triggers',
         (select count(*) = 3
            from (values
              ('match_results', 'match_results_boss_guard'),
              ('match_events', 'match_events_void_guard'),
              ('tournament_awards', 'tournament_awards_touch')
            ) as expected(table_name, trigger_name)
            join pg_catalog.pg_class c on c.relname = expected.table_name
            join pg_catalog.pg_namespace n on n.oid = c.relnamespace and n.nspname = 'public'
            join pg_catalog.pg_trigger t
              on t.tgrelid = c.oid and t.tgname = expected.trigger_name
           where not t.tgisinternal) as passed,
         'result, event, and award triggers'
  union all
  select 'required_policies',
         (select count(*) = 3
            from (values
              ('tournaments', 'tournaments_select_public'),
              ('tournament_awards', 'tournament_awards_select_public'),
              ('tournament_awards', 'tournament_awards_select_roles')
            ) as expected(table_name, policy_name)
            join pg_catalog.pg_class c on c.relname = expected.table_name
            join pg_catalog.pg_namespace n on n.oid = c.relnamespace and n.nspname = 'public'
            join pg_catalog.pg_policy p
              on p.polrelid = c.oid and p.polname = expected.policy_name) as passed,
         'public and organizer policies'
  union all
  select 'match_results_unique',
         exists (
           select 1
             from pg_catalog.pg_index i
             join pg_catalog.pg_class c on c.oid = i.indrelid
             join pg_catalog.pg_namespace n on n.oid = c.relnamespace
             join pg_catalog.pg_attribute a
               on a.attrelid = c.oid and a.attnum = i.indkey[0]
            where n.nspname = 'public' and c.relname = 'match_results'
              and i.indisunique and i.indnkeyatts = 1 and a.attname = 'match_id'
         ), 'one authoritative result per match'
  union all
  select 'foreign_keys',
         (select count(*) = 3
            from pg_catalog.pg_constraint con
            join pg_catalog.pg_class c on c.oid = con.conrelid
            join pg_catalog.pg_namespace n on n.oid = c.relnamespace
            join pg_catalog.pg_class rc on rc.oid = con.confrelid
            join pg_catalog.pg_attribute a
              on a.attrelid = c.oid and a.attnum = con.conkey[1]
           where n.nspname = 'public' and con.contype = 'f'
             and ((c.relname = 'match_results' and rc.relname = 'matches' and a.attname = 'match_id')
               or (c.relname = 'match_events' and rc.relname = 'matches' and a.attname = 'match_id')
               or (c.relname = 'tournament_awards' and rc.relname = 'tournaments'
                   and a.attname = 'tournament_id'))) as passed,
         'match results/events and award tournament references'
  union all
  select 'award_index',
         exists (
           select 1 from pg_catalog.pg_indexes
            where schemaname = 'public'
              and tablename = 'tournament_awards'
              and indexname = 'tournament_awards_tournament_idx'
         ), 'award lookup index'
)
select check_name, passed, details from checks order by check_name;
