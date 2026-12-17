-- 임시: 모바일 검증 후 naru_test 권한 원복 (원래 상태 dev=false, tester=0)
UPDATE public.game_profiles SET is_developer=false WHERE nickname='naru_test';
DELETE FROM public.game_tester_roles WHERE profile_id=(SELECT id FROM public.game_profiles WHERE nickname='naru_test');
SELECT id,nickname,is_developer,
  (SELECT count(*) FROM public.game_tester_roles t WHERE t.profile_id=p.id) AS tester
FROM public.game_profiles p WHERE nickname='naru_test';
SELECT (SELECT count(*) FROM public.game_tester_roles) AS testers, (SELECT count(*) FROM public.game_profiles WHERE is_developer) AS devs;
