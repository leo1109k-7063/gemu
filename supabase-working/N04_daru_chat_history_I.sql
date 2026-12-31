-- =================================================================
-- 분리 서버 N04 / 다루 AI 챗봇 — 계정별 대화 기록 (daru_chat_messages)
-- -----------------------------------------------------------------
-- 새 Supabase 프로젝트(이원화 서버, ref xxwejnzzxhifxbfdntij) 전용이다.
-- 운영 본 서버(`idzbckhztsdnzablelaf`)에는 적용하지 않는다(본 서버 표·함수 변경 0).
--
-- 바뀐 점 (N04)
--  1) 표 1종: public.daru_chat_messages — 본 서버 game_profiles 계정(profile uuid)별 대화 저장.
--       account_id = 본 서버에서 검증된 계정 고유 ID(profile uuid).
--       Edge Function(gemini-chat)이 p_token → 본 서버 gemu_bank_state 로 토큰을 검증한 뒤
--       gemu_global_chat_messages.my_profile.id(항상 고정되는 profile uuid)를 account_id 로 쓴다.
--       클라이언트가 보낸 id 는 믿지 않는다. account_id 컬럼에는 외래키를 걸지 않는다(다른 프로젝트).
--  2) role 은 'user' | 'model' 만. text 는 화면에 그대로 표시 가능한 정리된 텍스트.
--       파일 본문은 attachments jsonb 배열에 {kind:'file', name, mime, size, content} 로 담는다.
--       이미지 base64 원본(data)은 저장 금지 — 첨부 메타 [{name, kind, size, ...}]와 작은 썸네일만.
--  3) 용량 규칙: 계정당 최근 200개 메시지만 유지 — daru_chat_trim(account_id, 200) 이 초과분 삭제.
--       사용자가 '대화 비우기'를 누르면 daru_chat_clear(account_id) 로 해당 계정 기록 전부 삭제.
--  4) RLS ON + PUBLIC/anon/authenticated 직접 접근 전부 회수 → Edge Function service_role 만 관리한다.
--       (anon/authenticated 는 표·시퀀스·RPC 어디로도 읽거나 쓸 수 없다.)
--  5) 재실행 안전(IF NOT EXISTS / CREATE OR REPLACE). 기존 표·데이터 변경 없음.
-- =================================================================
BEGIN;
SELECT pg_advisory_xact_lock(691210, 104);

/* ---------- 1. 대화 기록 표 ---------- */
CREATE TABLE IF NOT EXISTS public.daru_chat_messages (
  id bigserial PRIMARY KEY,
  account_id text NOT NULL CHECK (char_length(account_id) BETWEEN 8 AND 80 AND account_id !~ '[[:cntrl:]]'),
  role text NOT NULL CHECK (role IN ('user', 'model')),
  text text NOT NULL DEFAULT '' CHECK (char_length(text) <= 100000),
  attachments jsonb NOT NULL DEFAULT '[]'::jsonb
    CHECK (jsonb_typeof(attachments) = 'array' AND pg_column_size(attachments) <= 262144),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS daru_chat_messages_account_idx
  ON public.daru_chat_messages (account_id, id DESC);

/* ---------- 2. 접근 잠금: RLS ON · anon/authenticated 직접 접근 0 ---------- */
ALTER TABLE public.daru_chat_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.daru_chat_messages FORCE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.daru_chat_messages FROM PUBLIC, anon, authenticated;
REVOKE ALL ON SEQUENCE public.daru_chat_messages_id_seq FROM PUBLIC, anon, authenticated;
-- Edge Function(service_role)만 관리 — 이 프로젝트는 표 생성 시 service_role 권한이 자동 부여되지 않으므로 직접 준다.
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.daru_chat_messages TO service_role;
    GRANT USAGE, SELECT ON SEQUENCE public.daru_chat_messages_id_seq TO service_role;
  END IF;
END $$;

/* ---------- 3. 관리 RPC (Edge Function service_role 전용) ---------- */
-- 계정당 최근 p_keep 개만 남기고 나머지 삭제 → 삭제한 행 수 반환
CREATE OR REPLACE FUNCTION public.daru_chat_trim(p_account_id text, p_keep integer DEFAULT 200)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE v_cut bigint; v_deleted integer;
BEGIN
  IF p_account_id IS NULL OR char_length(p_account_id) NOT BETWEEN 8 AND 80 THEN
    RAISE EXCEPTION 'DARU_BAD_ACCOUNT';
  END IF;
  IF p_keep IS NULL OR p_keep < 1 OR p_keep > 2000 THEN
    RAISE EXCEPTION 'DARU_BAD_KEEP';
  END IF;
  SELECT id INTO v_cut FROM public.daru_chat_messages
   WHERE account_id = p_account_id ORDER BY id DESC OFFSET p_keep LIMIT 1;
  IF v_cut IS NULL THEN RETURN 0; END IF;
  DELETE FROM public.daru_chat_messages WHERE account_id = p_account_id AND id <= v_cut;
  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  RETURN v_deleted;
END $$;

-- 해당 계정 대화 기록 전부 삭제 → 삭제한 행 수 반환
CREATE OR REPLACE FUNCTION public.daru_chat_clear(p_account_id text)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE v_deleted integer;
BEGIN
  IF p_account_id IS NULL OR char_length(p_account_id) NOT BETWEEN 8 AND 80 THEN
    RAISE EXCEPTION 'DARU_BAD_ACCOUNT';
  END IF;
  DELETE FROM public.daru_chat_messages WHERE account_id = p_account_id;
  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  RETURN v_deleted;
END $$;

REVOKE ALL ON FUNCTION public.daru_chat_trim(text, integer) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.daru_chat_clear(text) FROM PUBLIC, anon, authenticated;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    GRANT EXECUTE ON FUNCTION public.daru_chat_trim(text, integer) TO service_role;
    GRANT EXECUTE ON FUNCTION public.daru_chat_clear(text) TO service_role;
  END IF;
END $$;

/* ---------- 4. 자기 점검 ---------- */
DO $$
DECLARE v_rls boolean; v_grants integer; v_cols integer;
BEGIN
  SELECT c.relrowsecurity INTO v_rls FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
   WHERE n.nspname = 'public' AND c.relname = 'daru_chat_messages';
  IF v_rls IS NOT TRUE THEN RAISE EXCEPTION 'daru_chat_messages RLS 가 켜지지 않았습니다'; END IF;

  SELECT count(*) INTO v_grants FROM information_schema.role_table_grants
   WHERE table_schema = 'public' AND table_name = 'daru_chat_messages'
     AND grantee IN ('PUBLIC', 'anon', 'authenticated');
  IF v_grants <> 0 THEN RAISE EXCEPTION 'anon/authenticated 에 daru_chat_messages 권한이 남아 있습니다: %', v_grants; END IF;

  SELECT count(*) INTO v_cols FROM information_schema.columns
   WHERE table_schema = 'public' AND table_name = 'daru_chat_messages'
     AND column_name IN ('id', 'account_id', 'role', 'text', 'attachments', 'created_at');
  IF v_cols <> 6 THEN RAISE EXCEPTION 'daru_chat_messages 컬럼이 예상과 다릅니다: %', v_cols; END IF;

  RAISE NOTICE 'N04_OK daru_chat_messages 준비 완료';
END $$;

NOTIFY pgrst, 'reload schema';
COMMIT;
