-- 119 / 본 서버 전용: Creative Studio 최소 신원 확인 RPC
-- 117/118 미적용 상태에서도 사용 가능. 기존 브리지/재화/프로필 함수는 변경하지 않음.
BEGIN;
SET LOCAL lock_timeout='10s';
DO $$ BEGIN
 IF to_regprocedure('public._gemu_bank_user(text)') IS NULL THEN RAISE EXCEPTION '53/74 인증 함수 필요'; END IF;
 PERFORM id,account_number,nickname,is_developer FROM public.game_profiles LIMIT 0;
END $$;
CREATE OR REPLACE FUNCTION public.gemu_creative_identity(p_token text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE v_uid uuid; v_profile record;
BEGIN
 v_uid := public._gemu_bank_user(p_token);
 SELECT id,account_number::text AS account_number,nickname,coalesce(is_developer,false) AS is_developer
 INTO v_profile FROM public.game_profiles WHERE id=v_uid;
 IF NOT FOUND OR v_profile.account_number IS NULL THEN RAISE EXCEPTION 'CREATIVE_ACCOUNT_MISSING'; END IF;
 RETURN jsonb_build_object('ok',true,'uid',v_profile.id,'account_number',v_profile.account_number,'nickname',v_profile.nickname,'dev',v_profile.is_developer);
END $$;
REVOKE ALL ON FUNCTION public.gemu_creative_identity(text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.gemu_creative_identity(text) TO anon,authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
