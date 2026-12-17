-- 임시: 라이브 검증이 끝나 테스트 계정(naru_test) 권한을 원래대로 되돌린다(개발자 해제, 테스터 행 삭제).
update public.game_profiles set is_developer=false where nickname='naru_test';
delete from public.game_tester_roles where profile_id=(select id from public.game_profiles where nickname='naru_test');
select nickname,is_developer,(select count(*) from public.game_tester_roles t where t.profile_id=p.id) as tester_rows from public.game_profiles p where nickname='naru_test';
