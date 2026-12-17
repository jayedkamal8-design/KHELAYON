-- ============================================================
-- KHELAYON: admin tournament search by organizer
-- STATUS: DRAFT — run on the TEST Supabase project first (after 0026/0027).
--
-- The admin tournament list may be searched by name or sport today; the
-- brief also wants search by ORGANIZER. This replaces admin_tournaments()
-- with the same signature and an extended WHERE clause (organizer email).
-- ============================================================

create or replace function public.admin_tournaments(p_query text default '', p_status text default '', p_limit int default 20, p_offset int default 0)
returns table (
  id uuid,
  name text,
  slug text,
  sport text,
  format text,
  status text,
  start_date date,
  end_date date,
  created_at timestamptz,
  organizer_email text,
  organization_name text,
  entry_count bigint,
  match_count bigint
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.is_platform_admin() then
    raise exception 'Not allowed';
  end if;
  return query
  select t.id, t.name, t.slug, t.sport, t.format, t.status, t.start_date, t.end_date, t.created_at,
         u.email::text as organizer_email,
         o.name as organization_name,
         (select count(*) from public.entries e where e.tournament_id = t.id) as entry_count,
         (select count(*) from public.matches m where m.tournament_id = t.id) as match_count
    from public.tournaments t
    left join auth.users u on u.id = t.created_by
    left join public.organizations o on o.id = t.organization_id
   where (p_query = ''
          or t.name ilike '%' || p_query || '%'
          or t.sport ilike '%' || p_query || '%'
          or coalesce(u.email, '') ilike '%' || p_query || '%')
     and (p_status = '' or t.status = p_status)
   order by t.created_at desc
   limit least(p_limit, 100) offset greatest(p_offset, 0);
end;
$$;

revoke all on function public.admin_tournaments(text, text, int, int) from public, anon;
grant execute on function public.admin_tournaments(text, text, int, int) to authenticated;

-- ============================================================
-- Admin: one tournament with its entries, fixtures and results
-- ============================================================

create or replace function public.admin_tournament_detail(p_tournament uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v jsonb;
begin
  if not public.is_platform_admin() then
    raise exception 'Not allowed';
  end if;

  select jsonb_build_object(
    'tournament', (select row_to_json(t) from public.tournaments t where t.id = p_tournament),
    'organizer_email', (select u.email::text from public.tournaments t
                          join auth.users u on u.id = t.created_by
                         where t.id = p_tournament),
    'organization_name', (select o.name from public.tournaments t
                            join public.organizations o on o.id = t.organization_id
                           where t.id = p_tournament),
    'entries', (select coalesce(jsonb_agg(jsonb_build_object(
                    'id', e.id, 'kind', e.kind, 'status', e.status,
                    'created_at', e.created_at) order by e.created_at), '[]'::jsonb)
                  from public.entries e where e.tournament_id = p_tournament),
    'matches', (select coalesce(jsonb_agg(jsonb_build_object(
                    'id', m.id, 'round', m.round, 'match_no', m.match_no,
                    'round_label', m.round_label, 'status', m.status,
                    'scheduled_at', m.scheduled_at,
                    'home_score', r.home_score, 'away_score', r.away_score,
                    'outcome', r.outcome) order by m.round, m.match_no), '[]'::jsonb)
                  from public.matches m
                  left join public.match_results r on r.match_id = m.id
                 where m.tournament_id = p_tournament)
  ) into v;
  return v;
end;
$$;

revoke all on function public.admin_tournament_detail(uuid) from public, anon;
grant execute on function public.admin_tournament_detail(uuid) to authenticated;
