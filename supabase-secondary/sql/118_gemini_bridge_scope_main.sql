-- =================================================================
-- 118 (선택) / 다루 챗봇용 브리지 토큰 scope 'gemini' 허용 — **본 서버(운영 gemu) 전용**
-- -----------------------------------------------------------------
-- ※ 새 Supabase 프로젝트(이원화 서버)에는 실행하지 않는다. 운영 서버(`idzbckhztsdnzablelaf`)에서만 실행한다.
-- ※ 117_split_bridge_issue_token_I.sql 이 이미 적용된 서버에서 gemu_split_bridge_issue 를 같은 내용으로
--    다시 정의하면서 허용 scope 에 'gemini' 만 추가한다. 표·다른 함수·데이터는 건드리지 않는다(재실행 안전).
--
-- 왜 필요한가
--   · gemini-chat Edge Function 은 새 Supabase 프로젝트에서 돈다. 클라이언트가 본 서버 로그인(은행 토큰 64hex)을
--     직접 보내지 않고, TTL 15분짜리 서명 브리지 토큰(scope 'gemini')을 보내 인증하게 하는 선택 경로.
--   · 이 SQL 을 적용하지 않아도 gemini-chat 은 v1 방식(p_token → 본 서버 gemu_bank_state 검증)으로 동작한다.
--   · 적용 후 Edge Function Secret GEMINI_BRIDGE_SECRET 에 본 서버 gemu_split_bridge_config.hmac_secret 과
--     같은 값을 넣으면 클라이언트가 자동으로 브리지 토큰을 먼저 시도한다.
-- =================================================================
BEGIN;
SELECT pg_advisory_xact_lock(691210, 117);

DO $$ BEGIN
  IF to_regprocedure('public._gemu_bank_user(text)') IS NULL THEN
    RAISE EXCEPTION '117_split_bridge_issue_token_I.sql 을 먼저 실행하세요';
  END IF;
  IF to_regclass('public.gemu_split_bridge_config') IS NULL THEN
    RAISE EXCEPTION '117_split_bridge_issue_token_I.sql 을 먼저 실행하세요(gemu_split_bridge_config 없음)';
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.gemu_split_bridge_issue(p_token text, p_scope text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, extensions AS $$
DECLARE
  v_uid uuid;
  v_nick text;
  v_dev boolean;
  v_tester boolean;
  v_scope text := lower(coalesce(p_scope, ''));
  v_secret text;
  v_ttl integer;
  v_now bigint := floor(extract(epoch FROM clock_timestamp()))::bigint;
  v_exp bigint;
  v_payload jsonb;
  v_b64 text;
  v_sig text;
BEGIN
  -- 117 과의 차이: 'gemini' scope 추가
  IF v_scope NOT IN ('isle', 'baduk', 'gemini') THEN
    RAISE EXCEPTION 'BRIDGE_BAD_SCOPE';
  END IF;
  v_uid := public._gemu_bank_user(p_token);

  SELECT p.nickname, coalesce(p.is_developer, false) INTO v_nick, v_dev
    FROM public.game_profiles p WHERE p.id = v_uid;
  IF v_nick IS NULL THEN
    RAISE EXCEPTION 'BRIDGE_ACCOUNT_MISSING';
  END IF;
  SELECT EXISTS(SELECT 1 FROM public.game_tester_roles t WHERE t.profile_id = v_uid) INTO v_tester;

  SELECT c.hmac_secret, c.token_ttl_seconds INTO v_secret, v_ttl
    FROM public.gemu_split_bridge_config c WHERE c.id = 1;
  IF v_secret IS NULL THEN
    RAISE EXCEPTION 'BRIDGE_SECRET_NOT_CONFIGURED';
  END IF;

  v_exp := v_now + v_ttl;
  v_payload := jsonb_build_object(
    'v', 1, 'uid', v_uid, 'nick', v_nick, 'dev', v_dev, 'tester', v_tester,
    'sc', v_scope, 'iat', v_now, 'exp', v_exp
  );
  v_b64 := rtrim(translate(encode(convert_to(v_payload::text, 'UTF8'), 'base64'), E'+/\n\r', '-_'), '=');
  v_sig := encode(hmac(convert_to('gb1.' || v_b64, 'UTF8'), v_secret, 'sha256'), 'hex');

  RETURN jsonb_build_object(
    'ok', true,
    'token', 'gb1.' || v_b64 || '.' || v_sig,
    'scope', v_scope,
    'expires_at', to_char(to_timestamp(v_exp) AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
    'ttl_seconds', v_ttl,
    'nickname', v_nick,
    'is_developer', v_dev,
    'is_tester', v_tester
  );
END $$;
REVOKE ALL ON FUNCTION public.gemu_split_bridge_issue(text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.gemu_split_bridge_issue(text, text) TO anon, authenticated;

NOTIFY pgrst, 'reload schema';
COMMIT;
