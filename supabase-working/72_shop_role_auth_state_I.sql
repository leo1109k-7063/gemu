BEGIN;
-- 72: 상점 개발자·테스터 아이템 — '권한 없음'과 '은행 인증 만료'를 구분해 응답에 키만 추가한다.
--      기존 응답(ok·coins·items·wardrobe·avatar·developer_allowed·tester_allowed)과
--      서버의 권한 검사(구매·저장 시 _dev_avatar_allowed / _tester_avatar_allowed)는 그대로 둔다.
-- 실행 전제: 61(개발자)·63(테스터)·67·68이 적용돼 있어야 한다.
DO $check$ BEGIN
 IF to_regprocedure('public.get_game_shop_roles_20261210(text,uuid)') IS NULL THEN RAISE EXCEPTION 'Apply 67 first'; END IF;
 IF to_regclass('public.game_tester_roles') IS NULL THEN RAISE EXCEPTION 'Apply 63 first'; END IF;
 IF to_regprocedure('public._gemu_bank_user(text)') IS NULL THEN RAISE EXCEPTION 'Apply 53 first'; END IF;
END $check$;

-- 토큰이 이 계정의 유효한 은행 세션이면 true. 권한과는 무관하다.
CREATE OR REPLACE FUNCTION public._shop_auth_ok(p_token text, p_profile_id uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 RETURN public._gemu_bank_user(p_token) = p_profile_id;
EXCEPTION WHEN OTHERS THEN RETURN false;
END $$;

CREATE OR REPLACE FUNCTION public.get_game_shop_roles_20261210(p_token text, p_profile_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE r jsonb;
BEGIN
 r := public.get_game_shop_dev_20261209(p_token, p_profile_id);
 RETURN r || jsonb_build_object(
  'tester_allowed', public._tester_avatar_allowed(p_token, p_profile_id),
  'auth_ok', public._shop_auth_ok(p_token, p_profile_id),
  'developer_role', EXISTS(SELECT 1 FROM public.game_profiles WHERE id=p_profile_id AND is_developer IS TRUE),
  'tester_role', EXISTS(SELECT 1 FROM public.game_tester_roles WHERE profile_id=p_profile_id)
 );
END $$;

REVOKE ALL ON FUNCTION public._shop_auth_ok(text,uuid) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.get_game_shop_roles_20261210(text,uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_game_shop_roles_20261210(text,uuid) TO anon,authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
