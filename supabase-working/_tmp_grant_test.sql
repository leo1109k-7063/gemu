-- 임시: 라이브 검증용으로 테스트 계정(naru_test)에 테스터·개발자 권한을 잠시 부여한다. 검증 후 _tmp_revoke_test.sql로 되돌린다.
insert into public.game_tester_roles(profile_id) select id from public.game_profiles where nickname='naru_test' on conflict do nothing;
update public.game_profiles set is_developer=true where nickname='naru_test';
select nickname,is_developer,(select count(*) from public.game_tester_roles t where t.profile_id=p.id) as tester_rows from public.game_profiles p where nickname='naru_test';
