-- 임시: naru_test에 개발자·테스터 권한 부여 (모바일 뷰포트 검증 후 원복)
UPDATE public.game_profiles SET is_developer=true WHERE nickname='naru_test';
INSERT INTO public.game_tester_roles(profile_id)
  SELECT id FROM public.game_profiles p WHERE p.nickname='naru_test'
  AND NOT EXISTS(SELECT 1 FROM public.game_tester_roles t WHERE t.profile_id=p.id);
SELECT id,nickname,is_developer,
  (SELECT count(*) FROM public.game_tester_roles t WHERE t.profile_id=p.id) AS tester
FROM public.game_profiles p WHERE nickname='naru_test';
