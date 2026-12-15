-- KHELAYON: Milestone 7 lineup, on-field rule, match settings and added time tests
-- STATUS: DRAFT, not yet run. Run ONLY on the TEST Supabase project, after
-- migration 20261215000000_lineups_and_match_settings.sql (needs 0001-0008).
-- NOTE: milestone6_live_tests.sql describes the system BEFORE this migration
-- (no lineups); do not re-run it after 0009. This script replaces it.
-- Needs alice@khelayon.test and bob@khelayon.test.
-- The LAST statement is the results table. 'M7 test' data is removed at the start.

delete from public.tournaments where name like 'M7 test%';
delete from public.teams where name like 'M7 test%';
delete from public.participants where full_name like 'M7 test%';
delete from public.audit_logs
 where (entity_type in ('entry', 'payment', 'match')
        and actor_id in (select id from auth.users where email like '%@khelayon.test'))
    or details ->> 'name' like 'M7 test%';
drop table if exists results;

create temp table results (test text, outcome text);
grant all on results to authenticated, anon;

do $$
declare
  a uuid; b uuid; org_a uuid; t uuid; t2 uuid;
  e1 uuid; e2 uuid; n1 uuid; n2 uuid; team1 uuid; team2 uuid;
  h1 uuid; h2 uuid; h3 uuid; h4 uuid; g1 uuid; g2 uuid; g3 uuid; g4 uuid; stranger uuid;
  mid uuid; mid2 uuid; ev uuid; evlast uuid; n int; ok boolean; j jsonb; st text;
begin
  select id into a from auth.users where email = 'alice@khelayon.test';
  select id into b from auth.users where email = 'bob@khelayon.test';
  select id into org_a from public.organizations where created_by = a and type = 'personal';

  insert into results values ('00 Setup: users and workspace exist',
    case when a is not null and b is not null and org_a is not null then 'PASS' else 'FAIL' end);
  if a is null or b is null or org_a is null then return; end if;

  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';

  begin
    insert into public.tournaments (organization_id, name, slug, sport, format, participant_type, created_by)
    values (org_a, 'M7 test League', 'm7-league', 'football', 'round_robin', 'team', a) returning id into t;
    insert into public.tournaments (organization_id, name, slug, sport, format, participant_type, created_by)
    values (org_a, 'M7 test NoSquad', 'm7-nosquad', 'football', 'round_robin', 'team', a) returning id into t2;
    e1 := public.add_entry(t, 'approved', null, 'M7 test Hawks', null, null, null, null, null, null);
    e2 := public.add_entry(t, 'approved', null, 'M7 test Eagles', null, null, null, null, null, null);
    n1 := public.add_entry(t2, 'approved', null, 'M7 test Bare A', null, null, null, null, null, null);
    n2 := public.add_entry(t2, 'approved', null, 'M7 test Bare B', null, null, null, null, null, null);
    select team_id into team1 from public.entries where id = e1;
    select team_id into team2 from public.entries where id = e2;
    insert into public.team_members (team_id, full_name, shirt_number, created_by) values (team1, 'M7 test Hawk 1', 1, a) returning id into h1;
    insert into public.team_members (team_id, full_name, shirt_number, created_by) values (team1, 'M7 test Hawk 2', 2, a) returning id into h2;
    insert into public.team_members (team_id, full_name, shirt_number, created_by) values (team1, 'M7 test Hawk 3', 3, a) returning id into h3;
    insert into public.team_members (team_id, full_name, shirt_number, created_by) values (team1, 'M7 test Hawk 4', 4, a) returning id into h4;
    insert into public.team_members (team_id, full_name, shirt_number, created_by) values (team2, 'M7 test Eagle 1', 1, a) returning id into g1;
    insert into public.team_members (team_id, full_name, shirt_number, created_by) values (team2, 'M7 test Eagle 2', 2, a) returning id into g2;
    insert into public.team_members (team_id, full_name, shirt_number, created_by) values (team2, 'M7 test Eagle 3', 3, a) returning id into g3;
    insert into public.team_members (team_id, full_name, shirt_number, created_by) values (team2, 'M7 test Eagle 4', 4, a) returning id into g4;
    perform public.create_fixtures(t, jsonb_build_array(
      jsonb_build_object('round', 1, 'match_no', 1, 'round_label', 'Round 1', 'home_entry_id', e1, 'away_entry_id', e2)));
    perform public.create_fixtures(t2, jsonb_build_array(
      jsonb_build_object('round', 1, 'match_no', 1, 'round_label', 'Round 1', 'home_entry_id', n1, 'away_entry_id', n2)));
    select id into mid from public.matches where tournament_id = t;
    select id into mid2 from public.matches where tournament_id = t2;
    insert into results values ('01 Setup: teams, squads of 4 players each, fixtures', 'PASS');
  exception when others then
    insert into results values ('01 Setup: teams, squads of 4 players each, fixtures', 'FAIL: ' || sqlerrm);
    return;
  end;

  -- ===== Match settings =====
  begin
    update public.tournaments set match_minutes = 40, extra_time_minutes = 10, players_per_side = 3 where id = t;
    select match_minutes into n from public.tournaments where id = t;
    insert into results values ('02 The owner can set a 40-minute match, 10 minutes extra time, 3 per side',
      case when n = 40 then 'PASS' else 'FAIL (' || n || ')' end);
  exception when others then
    insert into results values ('02 The owner can set a 40-minute match, 10 minutes extra time, 3 per side', 'FAIL: ' || sqlerrm);
  end;
  begin
    update public.tournaments set match_minutes = 41 where id = t;
    insert into results values ('03 An odd match length is rejected (halves must be equal)', 'FAIL: it was allowed');
  exception when others then
    insert into results values ('03 An odd match length is rejected (halves must be equal)', 'PASS');
  end;
  begin
    update public.tournaments set players_per_side = 1 where id = t;
    insert into results values ('04 Fewer than 3 players per side is rejected', 'FAIL: it was allowed');
  exception when others then
    insert into results values ('04 Fewer than 3 players per side is rejected', 'PASS');
  end;

  -- ===== Lineups =====
  ok := public.claim_scoring(mid, false);
  begin
    perform public.add_match_event(mid, 'period', null, null, null, null, null, '{"name":"first_half"}'::jsonb);
    insert into results values ('05 Kick-off without lineups is refused', 'FAIL: it was allowed');
  exception when others then
    insert into results values ('05 Kick-off without lineups is refused', 'PASS');
  end;
  begin
    perform public.set_lineup(mid, 'home', array[h1, h2, h3, h4], '{}');
    insert into results values ('06 More starters than players per side is rejected', 'FAIL: it was allowed');
  exception when others then
    insert into results values ('06 More starters than players per side is rejected', 'PASS');
  end;
  begin
    perform public.set_lineup(mid, 'home', array[h1, g1], '{}');
    insert into results values ('07 A player from the other team in the lineup is rejected', 'FAIL: it was allowed');
  exception when others then
    insert into results values ('07 A player from the other team in the lineup is rejected', 'PASS');
  end;
  begin
    perform public.set_lineup(mid, 'home', array[h1, h1], '{}');
    insert into results values ('08 The same player twice in a lineup is rejected', 'FAIL: it was allowed');
  exception when others then
    insert into results values ('08 The same player twice in a lineup is rejected', 'PASS');
  end;
  perform public.set_lineup(mid, 'home', array[h1, h2, h3], array[h4]);
  perform public.set_lineup(mid, 'away', array[g1, g2, g3], array[g4]);
  select count(*) into n from public.match_lineups where match_id = mid;
  insert into results values ('09 Valid lineups saved (expect 8 rows)', case when n = 8 then 'PASS' else 'FAIL (' || n || ')' end);

  -- Bob, no role
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  begin
    perform public.set_lineup(mid, 'home', array[h1], '{}');
    insert into results values ('10 A person with no role cannot set a lineup', 'FAIL: it was allowed');
  exception when others then
    insert into results values ('10 A person with no role cannot set a lineup', 'PASS');
  end;
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';

  -- ===== Kick-off and the on-field rule =====
  perform public.add_match_event(mid, 'period', null, null, null, null, null, '{"name":"first_half"}'::jsonb);
  select status into st from public.matches where id = mid;
  insert into results values ('11 Kick-off works once both lineups are set', case when st = 'live' then 'PASS' else 'FAIL' end);

  begin
    perform public.set_lineup(mid, 'home', array[h1], '{}');
    insert into results values ('12 Lineups cannot be changed after kick-off', 'FAIL: it was allowed');
  exception when others then
    insert into results values ('12 Lineups cannot be changed after kick-off', 'PASS');
  end;
  begin
    update public.tournaments set match_minutes = 60 where id = t;
    insert into results values ('13 Match settings cannot be changed after a match has started', 'FAIL: it was allowed');
  exception when others then
    insert into results values ('13 Match settings cannot be changed after a match has started', 'PASS');
  end;

  begin
    perform public.add_match_event(mid, 'goal', 'home', 5, h1, null, null, '{}'::jsonb);
    insert into results values ('14 A starter can score', 'PASS');
  exception when others then
    insert into results values ('14 A starter can score', 'FAIL: ' || sqlerrm);
  end;
  begin
    perform public.add_match_event(mid, 'goal', 'home', 6, h4, null, null, '{}'::jsonb);
    insert into results values ('15 A bench player who has not come on cannot score', 'FAIL: it was allowed');
  exception when others then
    insert into results values ('15 A bench player who has not come on cannot score', 'PASS');
  end;
  begin
    perform public.add_match_event(mid, 'goal', 'home', 6, g1, null, null, '{}'::jsonb);
    insert into results values ('16 A player cannot score for the wrong team', 'FAIL: it was allowed');
  exception when others then
    insert into results values ('16 A player cannot score for the wrong team', 'PASS');
  end;
  begin
    perform public.add_match_event(mid, 'goal', 'home', 7, h2, h2, null, '{}'::jsonb);
    insert into results values ('17 A player cannot assist his own goal', 'FAIL: it was allowed');
  exception when others then
    insert into results values ('17 A player cannot assist his own goal', 'PASS');
  end;

  -- THE REPORTED GLITCH: a substituted-off player must not be able to score
  perform public.add_match_event(mid, 'substitution', 'home', 10, h4, null, h2, '{}'::jsonb);
  begin
    perform public.add_match_event(mid, 'goal', 'home', 11, h2, null, null, '{}'::jsonb);
    insert into results values ('18 A substituted-off player cannot score (the reported glitch)', 'FAIL: it was allowed');
  exception when others then
    insert into results values ('18 A substituted-off player cannot score (the reported glitch)', 'PASS');
  end;
  begin
    perform public.add_match_event(mid, 'goal', 'home', 12, h4, h3, null, '{}'::jsonb);
    insert into results values ('19 The substitute who came on can score, with an assist from a player on the field', 'PASS');
  exception when others then
    insert into results values ('19 The substitute who came on can score, with an assist from a player on the field', 'FAIL: ' || sqlerrm);
  end;
  begin
    perform public.add_match_event(mid, 'substitution', 'home', 13, h2, null, h3, '{}'::jsonb);
    insert into results values ('20 A player who went off cannot come back on', 'FAIL: it was allowed');
  exception when others then
    insert into results values ('20 A player who went off cannot come back on', 'PASS');
  end;
  begin
    perform public.add_match_event(mid, 'substitution', 'home', 13, h1, null, h3, '{}'::jsonb);
    insert into results values ('21 A player already on the field cannot be substituted on', 'FAIL: it was allowed');
  exception when others then
    insert into results values ('21 A player already on the field cannot be substituted on', 'PASS');
  end;
  begin
    perform public.add_match_event(mid, 'substitution', 'away', 13, g4, null, h3, '{}'::jsonb);
    insert into results values ('22 A substitute from the other team is rejected', 'FAIL: it was allowed');
  exception when others then
    insert into results values ('22 A substitute from the other team is rejected', 'PASS');
  end;

  -- Cards take players off the field
  perform public.add_match_event(mid, 'yellow_card', 'away', 15, g1, null, null, '{}'::jsonb);
  perform public.add_match_event(mid, 'yellow_card', 'away', 20, g1, null, null, '{}'::jsonb);
  begin
    perform public.add_match_event(mid, 'goal', 'away', 21, g1, null, null, '{}'::jsonb);
    insert into results values ('23 A player with two yellow cards cannot score', 'FAIL: it was allowed');
  exception when others then
    insert into results values ('23 A player with two yellow cards cannot score', 'PASS');
  end;
  perform public.add_match_event(mid, 'red_card', 'away', 22, g2, null, null, '{}'::jsonb);
  begin
    perform public.add_match_event(mid, 'goal', 'away', 23, g2, null, null, '{}'::jsonb);
    insert into results values ('24 A player shown a red card cannot score', 'FAIL: it was allowed');
  exception when others then
    insert into results values ('24 A player shown a red card cannot score', 'PASS');
  end;
  begin
    perform public.add_match_event(mid, 'yellow_card', 'away', 24, g2, null, null, '{}'::jsonb);
    insert into results values ('25 A sent-off player cannot be carded again', 'FAIL: it was allowed');
  exception when others then
    insert into results values ('25 A sent-off player cannot be carded again', 'PASS');
  end;

  -- ===== Added time and periods =====
  begin
    perform public.add_match_event(mid, 'added_time', null, null, null, null, null, '{"minutes":3}'::jsonb);
    insert into results values ('26 Added time can be announced during a half', 'PASS');
  exception when others then
    insert into results values ('26 Added time can be announced during a half', 'FAIL: ' || sqlerrm);
  end;
  begin
    perform public.add_match_event(mid, 'added_time', null, null, null, null, null, '{"minutes":0}'::jsonb);
    insert into results values ('27 Added time of 0 minutes is rejected', 'FAIL: it was allowed');
  exception when others then
    insert into results values ('27 Added time of 0 minutes is rejected', 'PASS');
  end;
  begin
    perform public.add_match_event(mid, 'added_time', null, null, null, null, null, '{"minutes":31}'::jsonb);
    insert into results values ('28 Added time above 30 minutes is rejected', 'FAIL: it was allowed');
  exception when others then
    insert into results values ('28 Added time above 30 minutes is rejected', 'PASS');
  end;

  perform public.add_match_event(mid, 'period', null, null, null, null, null, '{"name":"half_time"}'::jsonb);
  begin
    perform public.add_match_event(mid, 'goal', 'home', 21, h1, null, null, '{}'::jsonb);
    insert into results values ('29 A goal during half-time is rejected', 'FAIL: it was allowed');
  exception when others then
    insert into results values ('29 A goal during half-time is rejected', 'PASS');
  end;
  begin
    perform public.add_match_event(mid, 'added_time', null, null, null, null, null, '{"minutes":2}'::jsonb);
    insert into results values ('30 Added time cannot be announced at half-time', 'FAIL: it was allowed');
  exception when others then
    insert into results values ('30 Added time cannot be announced at half-time', 'PASS');
  end;
  begin
    perform public.add_match_event(mid, 'shootout_kick', 'home', 21, h1, null, null, '{"scored":true}'::jsonb);
    insert into results values ('31 A shootout kick outside a shootout is rejected', 'FAIL: it was allowed');
  exception when others then
    insert into results values ('31 A shootout kick outside a shootout is rejected', 'PASS');
  end;
  begin
    perform public.add_match_event(mid, 'substitution', 'away', 21, g4, null, g3, '{}'::jsonb);
    insert into results values ('32 Substitutions are allowed at half-time', 'PASS');
  exception when others then
    insert into results values ('32 Substitutions are allowed at half-time', 'FAIL: ' || sqlerrm);
  end;

  -- ===== Undo: latest event only; undoing a substitution puts the player back =====
  select id into ev from public.match_events where match_id = mid and type = 'substitution' and side = 'home' and voided_at is null order by seq limit 1;
  begin
    perform public.void_match_event(ev, null);
    insert into results values ('33 Only the most recent event can be undone', 'FAIL: it was allowed');
  exception when others then
    insert into results values ('33 Only the most recent event can be undone', 'PASS');
  end;
  select id into evlast from public.match_events where match_id = mid and voided_at is null order by seq desc limit 1;
  perform public.void_match_event(evlast, 'test');
  select count(*) into n from public.match_events where match_id = mid and voided_at is not null;
  insert into results values ('34 The most recent event can be undone (and stays on record)', case when n = 1 then 'PASS' else 'FAIL (' || n || ')' end);

  -- ===== A team with no squad can still be scored (no player choice) =====
  ok := public.claim_scoring(mid2, false);
  perform public.add_match_event(mid2, 'period', null, null, null, null, null, '{"name":"first_half"}'::jsonb);
  select status into st from public.matches where id = mid2;
  insert into results values ('35 Teams without a squad can kick off without a lineup', case when st = 'live' then 'PASS' else 'FAIL' end);
  begin
    perform public.add_match_event(mid2, 'goal', 'home', 5, null, null, null, '{}'::jsonb);
    insert into results values ('36 A goal with no named scorer works for a team without a squad', 'PASS');
  exception when others then
    insert into results values ('36 A goal with no named scorer works for a team without a squad', 'FAIL: ' || sqlerrm);
  end;
  begin
    perform public.add_match_event(mid2, 'goal', 'home', 6, h1, null, null, '{}'::jsonb);
    insert into results values ('37 Naming a player for a team without a squad is rejected', 'FAIL: it was allowed');
  exception when others then
    insert into results values ('37 Naming a player for a team without a squad is rejected', 'PASS');
  end;

  -- ===== Public view =====
  execute 'reset role';
  update public.tournaments set status = 'published' where id = t;
  perform set_config('request.jwt.claims', json_build_object('role', 'anon')::text, true);
  execute 'set local role anon';
  j := public.public_live_match('m7-league', mid);
  insert into results values ('38 The public live view includes the match length (40) and extra time (10)',
    case when (j #>> '{settings,matchMinutes}')::int = 40 and (j #>> '{settings,extraTimeMinutes}')::int = 10 then 'PASS' else 'FAIL' end);
  insert into results values ('39 No result is shown until it is confirmed', case when j -> 'result' = 'null'::jsonb then 'PASS' else 'FAIL' end);
  insert into results values ('40 The public view never shows contact details',
    case when j::text not like '%phone%' and j::text not like '%email%' then 'PASS' else 'FAIL' end);

  -- ===== Audit =====
  execute 'reset role';
  select count(*) into n from public.audit_logs where action = 'lineup.set' and entity_id = mid;
  insert into results values ('41 Both lineups were audited (expect 2)', case when n = 2 then 'PASS' else 'FAIL (found ' || n || ')' end);
end $$;

reset role;
select * from results order by test;
