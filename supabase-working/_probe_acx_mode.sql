-- 임시: 라이브 검증용 naru_test 개발자·테스터 권한 부여(검증 후 원복)
INSERT INTO public.game_tester_roles(profile_id) SELECT id FROM public.game_profiles WHERE nickname='naru_test' ON CONFLICT DO NOTHING;
UPDATE public.game_profiles SET is_developer=true WHERE nickname='naru_test';
SELECT p.nickname,p.is_developer,EXISTS(SELECT 1 FROM public.game_tester_roles t WHERE t.profile_id=p.id) AS tester FROM public.game_profiles p WHERE p.nickname='naru_test';
