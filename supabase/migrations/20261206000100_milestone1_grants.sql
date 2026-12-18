-- KHELAYON Migration 0002: table permissions (grants) for Milestone 1
-- STATUS: applied on the TEST project (2026-12-06, after migration 0001). Restored
-- to git on 2026-12-18 (it had been overwritten by the access-test script).
--
-- Why this exists: the test found that the app roles ("authenticated" for
-- signed-in users, "anon" for visitors) had no permission to touch our tables
-- at all. Row Level Security rules only narrow down what a role is already
-- allowed to do, so the permissions must be granted first. We grant the
-- minimum needed, nothing more.

grant usage on schema public to anon, authenticated, service_role;

-- profiles: signed-in users can read and edit their own (rules limit to own row)
grant select on public.profiles to authenticated;
grant update (display_name, avatar_url) on public.profiles to authenticated;

-- organizations: read, and rename (creation goes through create_organization)
grant select on public.organizations to authenticated;
grant update (name) on public.organizations to authenticated;

-- organization_members
grant select, insert, delete on public.organization_members to authenticated;

-- tournaments: visitors may read (rules limit them to published ones)
grant select on public.tournaments to anon, authenticated;
grant insert on public.tournaments to authenticated;
grant update (name, slug, sport, status, start_date, end_date)
  on public.tournaments to authenticated;

-- role_assignments
grant select, insert, delete on public.role_assignments to authenticated;

-- audit_logs: NO access for browsers. Only the trusted server (service_role).
grant all on all tables in schema public to service_role;

-- Functions: only signed-in users may call the helper functions.
revoke execute on function public.is_org_member(uuid)               from public, anon;
revoke execute on function public.has_org_role(uuid, text[])        from public, anon;
revoke execute on function public.has_tournament_role(uuid, text[]) from public, anon;
revoke execute on function public.create_organization(text)         from public, anon;
grant  execute on function public.is_org_member(uuid)               to authenticated;
grant  execute on function public.has_org_role(uuid, text[])        to authenticated;
grant  execute on function public.has_tournament_role(uuid, text[]) to authenticated;
grant  execute on function public.create_organization(text)         to authenticated;

-- Trigger-only functions should not be callable directly by anyone.
revoke execute on function public.handle_new_user()       from public, anon, authenticated;
revoke execute on function public.handle_new_tournament() from public, anon, authenticated;
revoke execute on function public.touch_updated_at()      from public, anon, authenticated;
