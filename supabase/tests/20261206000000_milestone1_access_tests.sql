-- KHELAYON: Milestone 1 access-rule tests
-- STATUS: DRAFT, NOT YET RUN by anyone. Run ONLY on the TEST Supabase project.
-- Before running: create two users in Authentication > Users:
--   alice@khelayon.test and bob@khelayon.test (tick "Auto Confirm User").
-- Result: a table of tests marked PASS or FAIL (the LAST statement must be the
-- SELECT, because the editor only shows the last statement's output).
-- It leaves a draft tournament called 'Test Cup' behind in the TEST project;
-- the script removes it itself at the start of the next run.

-- Clean up anything left from a previous run (runs as the admin role)
delete from public.tournaments where slug in ('test-cup', 'bob-sneaky');
drop table if exists results;

create temp table results (test text, outcome text);
grant all on results to authenticated, anon;

do $$
declare
  a uuid; b uuid; org_a uuid; t uuid; n int;
begin
  select id into a from auth.users where email = 'alice@khelayon.test';
  select id into b from auth.users where email = 'bob@khelayon.test';
  select id into org_a from public.organizations where created_by = a and type = 'personal';

  insert into results values ('0 Setup: both users and Alice personal workspace exist',
    case when a is not null and b is not null and org_a is not null then 'PASS' else 'FAIL' end);
  if a is null or b is null or org_a is null then return; end if;

  -- ===== Acting as ALICE =====
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';

  select count(*) into n from public.organizations;
  insert into results values ('1 Alice sees only her own workspace (expect 1 row)',
    case when n = 1 then 'PASS' else 'FAIL (saw ' || n || ')' end);

  begin
    insert into public.tournaments (organization_id, name, slug, sport, created_by)
    values (org_a, 'Test Cup', 'test-cup', 'football', a) returning id into t;
    insert into results values ('2 Alice can create a draft tournament in her workspace', 'PASS');
  exception when others then
    insert into results values ('2 Alice can create a draft tournament in her workspace', 'FAIL: ' || sqlerrm);
  end;
  if t is null then return; end if;

  select count(*) into n from public.role_assignments
   where tournament_id = t and user_id = a and role = 'tournament_owner';
  insert into results values ('3 Alice automatically became tournament owner',
    case when n = 1 then 'PASS' else 'FAIL' end);

  -- ===== Acting as BOB =====
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';

  select count(*) into n from public.tournaments where id = t;
  insert into results values ('4 Bob cannot see Alice draft tournament (expect 0)',
    case when n = 0 then 'PASS' else 'FAIL (saw ' || n || ')' end);

  select count(*) into n from public.organizations where id = org_a;
  insert into results values ('5 Bob cannot see Alice workspace (expect 0)',
    case when n = 0 then 'PASS' else 'FAIL (saw ' || n || ')' end);

  begin
    insert into public.tournaments (organization_id, name, slug, sport, created_by)
    values (org_a, 'Bob Sneaky Cup', 'bob-sneaky', 'cricket', b);
    insert into results values ('6 Bob cannot create a tournament in Alice workspace', 'FAIL: it was allowed');
  exception when others then
    insert into results values ('6 Bob cannot create a tournament in Alice workspace', 'PASS');
  end;

  begin
    insert into public.role_assignments (user_id, role, tournament_id, granted_by)
    values (b, 'tournament_manager', t, b);
    insert into results values ('7 Bob cannot give himself a role on Alice tournament', 'FAIL: it was allowed');
  exception when others then
    insert into results values ('7 Bob cannot give himself a role on Alice tournament', 'PASS');
  end;

  begin
    insert into public.audit_logs (actor_id, action) values (b, 'test');
    insert into results values ('8 Bob cannot write to audit_logs from the browser', 'FAIL: it was allowed');
  exception when others then
    insert into results values ('8 Bob cannot write to audit_logs from the browser', 'PASS');
  end;

  -- ===== Visitor (not signed in) =====
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('role', 'anon')::text, true);
  execute 'set local role anon';

  select count(*) into n from public.tournaments where id = t;
  insert into results values ('9 Visitor cannot see a DRAFT tournament (expect 0)',
    case when n = 0 then 'PASS' else 'FAIL (saw ' || n || ')' end);

  -- ===== Alice publishes =====
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  update public.tournaments set status = 'published' where id = t;
  get diagnostics n = row_count;
  insert into results values ('10 Alice can publish her tournament',
    case when n = 1 then 'PASS' else 'FAIL' end);

  -- ===== Visitor again =====
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('role', 'anon')::text, true);
  execute 'set local role anon';
  select count(*) into n from public.tournaments where id = t;
  insert into results values ('11 Visitor CAN see a PUBLISHED tournament (expect 1)',
    case when n = 1 then 'PASS' else 'FAIL (saw ' || n || ')' end);

  -- ===== Bob tries to edit the published tournament =====
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  update public.tournaments set name = 'Hacked' where id = t;
  get diagnostics n = row_count;
  insert into results values ('12 Bob cannot rename Alice tournament (expect 0 rows changed)',
    case when n = 0 then 'PASS' else 'FAIL (changed ' || n || ')' end);

  execute 'reset role';
end $$;

reset role;
select * from results order by test;
