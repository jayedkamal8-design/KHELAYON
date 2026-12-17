-- ============================================================
-- KHELAYON: grants for the admin/pricing tables + admin subscription list
-- STATUS: DRAFT — run on the TEST Supabase project first (after 0026).
--
-- Fix for "pricing can't be loaded": tables created in migrations have NO
-- PostgREST grants by default (same trap as migration 0020's column
-- grants). The /pricing page selects plans + platform_promo as anon and
-- the admin pages select plans/subscriptions as authenticated — without
-- these grants every request fails with "permission denied for table".
--
-- Also: the admin "expiring subscriptions" and "subscription history"
-- lists read the subscriptions table directly, where RLS only shows a
-- user their own rows. admin_subscriptions() reads everything for
-- platform admins and nothing for anyone else.
--
-- Security: SELECT only, no INSERT/UPDATE/DELETE for clients — all writes
-- go through the SECURITY DEFINER admin functions.
-- ============================================================

grant usage on schema public to anon, authenticated;

grant select on public.plans to anon, authenticated;
grant select on public.platform_promo to anon, authenticated;
grant select on public.subscriptions to authenticated;

-- No grants on platform_admins on purpose (admin membership stays invisible).

-- ============================================================
-- Admin: full subscription list (RLS-proof)
-- ============================================================

create or replace function public.admin_subscriptions(
  p_expiring_within_days int default null,
  p_limit int default 25
)
returns table (
  id uuid,
  owner_user_id uuid,
  plan_code text,
  status text,
  starts_at timestamptz,
  ends_at timestamptz,
  granted_by_admin boolean,
  granted_reason text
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
  select s.id, s.owner_user_id, s.plan_code, s.status, s.starts_at, s.ends_at,
         s.granted_by_admin, s.granted_reason
    from public.subscriptions s
   where p_expiring_within_days is null
      or (s.ends_at is not null
          and s.ends_at <= now() + make_interval(days => p_expiring_within_days)
          and s.status in ('active', 'trialing'))
   order by (p_expiring_within_days is not null), s.created_at desc, s.ends_at asc
   limit least(coalesce(p_limit, 25), 200);
end;
$$;

revoke all on function public.admin_subscriptions(int, int) from public, anon;
grant execute on function public.admin_subscriptions(int, int) to authenticated;
