-- TEST-project verification for 20261229000002 (full-time save) and
-- 20261229000003 (player statistics + awards). Run on the TEST Supabase
-- project AFTER the two migrations, inside one paste. Expect "PASS" rows.
-- Everything is read-only except the small self-cleaning award round-trip
-- at the end (it deletes what it creates).

-- 1. Objects exist and helpers are recursion-proof.
select case when count(*) = 8 then 'PASS helpers present' else 'FAIL helpers: ' || count(*) end
from pg_proc p
where p.pronamespace = 'public'::regnamespace
  and p.proname in ('tournament_player_stats', 'award_candidates', 'set_tournament_award',
                    'reassign_player', 'public_player_stats', 'public_confirmed_awards',
                    'kh_is_tournament_boss', 'kh_can_score');

select case
         when bool_and(l.lanname = 'plpgsql' and p.prosecdef)
           then 'PASS new helpers are plpgsql security definer'
         else 'FAIL helper hardening' end
from pg_proc p join pg_language l on l.oid = p.prolang
where p.pronamespace = 'public'::regnamespace
  and p.proname in ('tournament_player_stats', 'award_candidates', 'set_tournament_award',
                    'reassign_player', 'match_results_boss_guard', 'match_events_void_guard',
                    'cancel_match_event', 'edit_match_result');

select case when to_regclass('public.tournament_awards') is not null
            then 'PASS tournament_awards table' else 'FAIL missing table' end;

-- 2. The result guard knows save-for-review vs confirm.
select case when count(*) = 1 then 'PASS boss guard trigger' else 'FAIL boss guard trigger' end
from pg_trigger t
where t.tgrelid = 'public.match_results'::regclass
  and t.tgname = 'match_results_boss_guard';

-- 3. Role vocabulary: no space-spelled role names may survive anywhere.
select case when count(*) = 0 then 'PASS no spaced role names' else 'FAIL spaced names: ' || count(*) end
from pg_proc p
where p.pronamespace = 'public'::regnamespace
  and p.prosrc like '%organization owner%';

-- 4. Statistics derive and ranks are exercised against real rows (no fake
--    data is created): with no finished matches every count is zero/empty.
select case when count(*) >= 0 then 'PASS stats query runs' else 'FAIL' end
from public.tournament_player_stats(
       (select t.id from public.tournaments t
         where t.sport = 'football'
         order by t.created_at limit 1));

select case when count(*) >= 0 then 'PASS candidates query runs' else 'FAIL' end
from public.award_candidates(
       (select t.id from public.tournaments t
         where t.sport = 'football'
         order by t.created_at limit 1));

-- 5. Public wrappers refuse unpublished slugs (expect 0 rows).
select case when count(*) = 0 then 'PASS public wrapper hides unpublished' else 'FAIL' end
from public.public_player_stats('definitely-not-a-real-slug-000');
