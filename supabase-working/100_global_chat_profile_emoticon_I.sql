-- 게임놀이터 100 / 🌐 전체 채팅방 · 카톡식 프로필(랭킹과 동일) · 이모티콘 대비 확장 함수/스키마
-- 선행: 96(알림·1:1 편지 game_letters · _gemu_letters_enabled · _gemu_assert_letters_enabled)
--       · 98(교사 채팅 관전 gemu_teacher_chat_rooms/messages) · 84(teacher_code_valid)
--       · 59(_arcade_rank_level_20261209 — 랭킹과 같은 레벨 계산) · 60(game_profiles.account_number)
--  · game_global_messages     : 모든 유저가 참여하는 전체 채팅방 메시지(kind 'message','emoticon','system' · meta jsonb)
--  · game_letters.kind CHECK  : 기존 'letter','transfer','system' 에 'emoticon' 추가 (기존 데이터 무손실)
--  · game_chat_emoticons      : 이모티콘 카탈로그(빈 표로 시작 — 이모티콘 추가 대비 스키마. id/pack/label/url/alt/active/sort)
--  · _gemu_chat_profile(uuid) : 랭킹(get_arcade_rank_20261209)과 완전히 같은 프로필 정보
--                               (nickname·account_number·avatar[장착 아이템 포함]·level·xp·coins·is_developer·is_teacher·is_tester)
--  · RPC (SECURITY DEFINER · 은행 세션 토큰 p_token 검증)
--      gemu_global_chat_messages(p_token, p_limit)          → 전체 채팅 최근 메시지(오래된 순) + 발신자 프로필. 개발자 토글이 꺼지면 LETTERS_DISABLED
--      gemu_global_chat_send(p_token, p_body)               → 전체 채팅 전송(1~1000자 · _gemu_assert_letters_enabled 통과)
--      gemu_teacher_global_chat_messages(p_code, p_limit)   → 교사/개발자 전용 전체 채팅 읽기 전용 관전(0.01초 시각용 created_at 포함)
--      gemu_chat_emoticons_list(p_token)                    → 이모티콘 카탈로그 목록(현재는 빈 배열)
--      gemu_chat_send_emoticon(p_token, p_scope, p_target_id, p_emoticon_id, p_meta)
--                                                           → 전체('global')/1:1('dm') 이모티콘 전송 확장 자리. 등록된 이모티콘이 없으면 EMOTICON_NOT_AVAILABLE
--      gemu_letter_threads · gemu_letter_messages ·
--      gemu_teacher_chat_rooms · gemu_teacher_chat_messages → 기존 반환 키는 전부 그대로 두고 프로필(peer_profile·sender_profile·a_profile·b_profile)만 추가
--  · 기존 96·98 의 1:1 채팅·송금 카드·읽음 표시·개발자 토글·교사 read_at 미변경 규칙은 그대로. 재실행 안전.
BEGIN;
SELECT pg_advisory_xact_lock(691210,1);

/* ---------- 0. 선행 확인 ---------- */
DO $$ BEGIN
  IF to_regclass('public.game_profiles') IS NULL OR to_regclass('public.game_letters') IS NULL
     OR to_regclass('public.game_letter_settings') IS NULL THEN
    RAISE EXCEPTION '96번 알림·편지 SQL 먼저 실행 (game_letters / game_letter_settings 없음)';
  END IF;
  IF to_regprocedure('public._gemu_bank_user(text)') IS NULL
     OR to_regprocedure('public._gemu_letters_enabled()') IS NULL
     OR to_regprocedure('public._gemu_assert_letters_enabled()') IS NULL
     OR to_regprocedure('public._gemu_unread_letters(uuid)') IS NULL THEN
    RAISE EXCEPTION '96번 알림·편지 SQL 먼저 실행 (헬퍼 함수 없음)';
  END IF;
  IF to_regprocedure('public.teacher_code_valid(text)') IS NULL THEN
    RAISE EXCEPTION '84번 교사 페널티 SQL 먼저 실행 (teacher_code_valid 없음)';
  END IF;
  IF to_regprocedure('public._arcade_rank_level_20261209(bigint)') IS NULL THEN
    RAISE EXCEPTION '59번 아케이드 랭킹 SQL 먼저 실행 (_arcade_rank_level_20261209 없음)';
  END IF;
  IF to_regclass('public.game_avatar_looks') IS NULL THEN
    RAISE EXCEPTION '아바타 상점 표(game_avatar_looks)가 없습니다';
  END IF;
END $$;

/* ---------- 1. 전체 채팅방 테이블 ---------- */
CREATE TABLE IF NOT EXISTS public.game_global_messages (
  id bigserial PRIMARY KEY,
  sender_id uuid NOT NULL REFERENCES public.game_profiles(id),
  kind text NOT NULL DEFAULT 'message' CHECK (kind IN ('message','emoticon','system')),
  body text NOT NULL DEFAULT '',
  meta jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS game_global_messages_created_idx
  ON public.game_global_messages(created_at DESC, id DESC);
ALTER TABLE public.game_global_messages ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.game_global_messages FROM PUBLIC, anon, authenticated;

/* ---------- 1-b. 이모티콘 카탈로그 (이모티콘 추가 대비 스키마 · 현재 빈 표) ---------- */
-- 나중에 이모티콘을 등록할 때는 이 표에 행(id·pack·label·url·alt·active·sort)을 추가하고
-- assets/js/chat-emoticons.js 의 registerEmoticon(...) 으로 같은 정의를 등록하면
-- gemu_chat_send_emoticon / renderEmoticonBubble 이 바로 동작한다.
CREATE TABLE IF NOT EXISTS public.game_chat_emoticons (
  id text PRIMARY KEY CHECK (char_length(id) BETWEEN 1 AND 64),
  pack text NOT NULL DEFAULT 'default' CHECK (char_length(pack) BETWEEN 1 AND 40),
  label text NOT NULL DEFAULT '' CHECK (char_length(label) <= 100),
  url text NOT NULL DEFAULT '' CHECK (char_length(url) <= 500),
  alt text NOT NULL DEFAULT '' CHECK (char_length(alt) <= 200),
  active boolean NOT NULL DEFAULT true,
  sort integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.game_chat_emoticons ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.game_chat_emoticons FROM PUBLIC, anon, authenticated;

/* ---------- 2. game_letters.kind CHECK 에 'emoticon' 추가 (기존 값·데이터 무손실) ---------- */
DO $$
DECLARE c record;
BEGIN
  FOR c IN
    SELECT conname FROM pg_constraint
     WHERE conrelid = 'public.game_letters'::regclass AND contype = 'c'
       AND pg_get_constraintdef(oid) ILIKE '%kind%'
  LOOP
    EXECUTE format('ALTER TABLE public.game_letters DROP CONSTRAINT %I', c.conname);
  END LOOP;
  ALTER TABLE public.game_letters
    ADD CONSTRAINT game_letters_kind_check CHECK (kind IN ('letter','transfer','system','emoticon'));
END $$;

/* ---------- 3. 공용 프로필 헬퍼 — 랭킹(get_arcade_rank_20261209)과 동일한 프로필 ---------- */
-- 랭킹 행: nickname · account_number · is_developer · is_tester · is_teacher · total_xp · coins · level · avatar
-- avatar 는 랭킹과 같은 경로(get_game_shop → game_avatar_looks.avatar, 장착 아이템 전체 포함)에서 읽되
-- 읽기 전용으로 조회한다(행을 만들지 않음).
CREATE OR REPLACE FUNCTION public._gemu_chat_profile(p_uid uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public AS $$
  SELECT jsonb_build_object(
    'id', p.id,
    'nickname', p.nickname,
    'account_number', p.account_number::text,
    'is_developer', coalesce(p.is_developer, false),
    'is_teacher', coalesce(p.is_teacher, false),
    'is_tester', EXISTS(SELECT 1 FROM public.game_tester_roles t WHERE t.profile_id = p.id),
    'xp', coalesce(p.xp, 0)::bigint,
    'total_xp', coalesce(p.xp, 0)::bigint,
    'coins', coalesce(p.coins, 0)::bigint,
    'level', public._arcade_rank_level_20261209(coalesce(p.xp, 0)::bigint),
    'avatar', coalesce((SELECT l.avatar FROM public.game_avatar_looks l WHERE l.profile_id = p.id), '{}'::jsonb)
  )
  FROM public.game_profiles p
  WHERE p.id = p_uid;
$$;
REVOKE ALL ON FUNCTION public._gemu_chat_profile(uuid) FROM PUBLIC, anon, authenticated;

/* 교사/개발자 인증 — 98번 gemu_teacher_chat_rooms/messages 와 동일한 규칙(교사 코드 또는 교사·개발자 계정 토큰) */
CREATE OR REPLACE FUNCTION public._gemu_teacher_code_ok(p_code text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE v_ok boolean := false; v_uid uuid;
BEGIN
  IF p_code IS NULL THEN RETURN false; END IF;
  v_ok := public.teacher_code_valid(p_code) IS TRUE;
  IF NOT v_ok AND p_code ~ '^[0-9a-f]{64}$' THEN
    BEGIN
      v_uid := public._gemu_bank_user(p_code);
      SELECT (coalesce(is_developer, false) OR coalesce(is_teacher, false)) INTO v_ok
        FROM public.game_profiles WHERE id = v_uid;
    EXCEPTION WHEN OTHERS THEN
      v_ok := false;
    END;
  END IF;
  RETURN coalesce(v_ok, false);
END $$;
REVOKE ALL ON FUNCTION public._gemu_teacher_code_ok(text) FROM PUBLIC, anon, authenticated;

/* 전체 채팅 메시지 1건 → 응답 JSON (발신자 랭킹 동일 프로필 포함) */
CREATE OR REPLACE FUNCTION public._gemu_global_message_json(p_row public.game_global_messages, p_uid uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public AS $$
  SELECT jsonb_build_object(
    'id', p_row.id,
    'sender_id', p_row.sender_id,
    'sender_nickname', (SELECT nickname FROM public.game_profiles WHERE id = p_row.sender_id),
    'sender_profile', public._gemu_chat_profile(p_row.sender_id),
    'kind', p_row.kind,
    'body', p_row.body,
    'meta', p_row.meta,
    'created_at', p_row.created_at,
    'is_mine', (p_uid IS NOT NULL AND p_row.sender_id = p_uid)
  );
$$;
REVOKE ALL ON FUNCTION public._gemu_global_message_json(public.game_global_messages, uuid) FROM PUBLIC, anon, authenticated;

/* ---------- 4. 전체 채팅 읽기 (로그인 유저 · 오래된 순 · 발신자 프로필 포함) ---------- */
CREATE OR REPLACE FUNCTION public.gemu_global_chat_messages(p_token text, p_limit integer DEFAULT 100)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE
  u uuid := public._gemu_bank_user(p_token);
  lim integer := greatest(1, least(coalesce(p_limit, 100), 300));
  v_messages jsonb := '[]'::jsonb;
  v_total bigint := 0;
BEGIN
  -- 개발자 토글이 꺼져 있으면 1:1 채팅과 마찬가지로 읽지 못하게 안내한다(LETTERS_DISABLED).
  IF NOT public._gemu_letters_enabled() THEN
    RETURN jsonb_build_object('ok', false, 'code', 'LETTERS_DISABLED', 'message', 'LETTERS_DISABLED',
      'letters_enabled', false, 'messages', '[]'::jsonb, 'total', 0, 'limit', lim);
  END IF;

  SELECT count(*) INTO v_total FROM public.game_global_messages;

  WITH m AS (
    SELECT g.*
      FROM public.game_global_messages g
     ORDER BY g.created_at DESC, g.id DESC
     LIMIT lim
  )
  SELECT coalesce(jsonb_agg(public._gemu_global_message_json(m, u) ORDER BY m.created_at ASC, m.id ASC), '[]'::jsonb)
    INTO v_messages
    FROM m;

  RETURN jsonb_build_object('ok', true, 'letters_enabled', true,
    'messages', v_messages, 'total', v_total, 'limit', lim,
    'my_nickname', (SELECT nickname FROM public.game_profiles WHERE id = u),
    'my_profile', public._gemu_chat_profile(u));
END $$;
REVOKE ALL ON FUNCTION public.gemu_global_chat_messages(text, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.gemu_global_chat_messages(text, integer) TO anon, authenticated;

/* ---------- 5. 전체 채팅 전송 (1~1000자 · 개발자 토글 통과) ---------- */
CREATE OR REPLACE FUNCTION public.gemu_global_chat_send(p_token text, p_body text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE
  u uuid := public._gemu_bank_user(p_token);
  v_body text := btrim(coalesce(p_body, ''));
  v_row public.game_global_messages%ROWTYPE;
BEGIN
  PERFORM public._gemu_assert_letters_enabled();
  IF char_length(v_body) < 1 OR char_length(v_body) > 1000 THEN RAISE EXCEPTION 'LETTER_BAD_BODY'; END IF;

  INSERT INTO public.game_global_messages(sender_id, kind, body)
  VALUES (u, 'message', v_body)
  RETURNING * INTO v_row;

  RETURN jsonb_build_object('ok', true, 'message', public._gemu_global_message_json(v_row, u));
END $$;
REVOKE ALL ON FUNCTION public.gemu_global_chat_send(text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.gemu_global_chat_send(text, text) TO anon, authenticated;

/* ---------- 6. 교사/개발자 전용 전체 채팅 관전 (읽기 전용 · 0.01초 시각용 created_at 포함) ---------- */
CREATE OR REPLACE FUNCTION public.gemu_teacher_global_chat_messages(p_code text, p_limit integer DEFAULT 200)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE
  lim integer := greatest(1, least(coalesce(p_limit, 200), 500));
  v_total bigint := 0;
  v_messages jsonb := '[]'::jsonb;
BEGIN
  IF public._gemu_teacher_code_ok(p_code) IS NOT TRUE THEN
    RETURN jsonb_build_object('ok', false, 'message', '교사 코드가 맞지 않습니다.');
  END IF;

  SELECT count(*) INTO v_total FROM public.game_global_messages;

  WITH m AS (
    SELECT g.*
      FROM public.game_global_messages g
     ORDER BY g.created_at DESC, g.id DESC
     LIMIT lim
  )
  SELECT coalesce(jsonb_agg(jsonb_build_object(
      'id', m.id,
      'sender_id', m.sender_id,
      'sender_nickname', p.nickname,
      'sender_profile', public._gemu_chat_profile(m.sender_id),
      'receiver_id', NULL,
      'receiver_nickname', '전체',
      'kind', m.kind,
      'body', m.body,
      'meta', m.meta,
      'created_at', m.created_at,
      'read_at', NULL
    ) ORDER BY m.created_at ASC, m.id ASC), '[]'::jsonb)
    INTO v_messages
    FROM m
    JOIN public.game_profiles p ON p.id = m.sender_id;

  RETURN jsonb_build_object('ok', true, 'scope', 'global', 'messages', v_messages,
    'total', v_total, 'limit', lim, 'has_more', v_total > lim,
    'letters_enabled', public._gemu_letters_enabled());
END $$;
REVOKE ALL ON FUNCTION public.gemu_teacher_global_chat_messages(text, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.gemu_teacher_global_chat_messages(text, integer) TO anon, authenticated;

/* ---------- 7. 이모티콘 카탈로그 목록 (로그인 유저 · 현재는 빈 배열) ---------- */
CREATE OR REPLACE FUNCTION public.gemu_chat_emoticons_list(p_token text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE
  u uuid := public._gemu_bank_user(p_token);
BEGIN
  RETURN jsonb_build_object('ok', true, 'letters_enabled', public._gemu_letters_enabled(),
    'emoticons', coalesce((
      SELECT jsonb_agg(jsonb_build_object(
          'id', e.id, 'pack', e.pack, 'label', e.label, 'url', e.url, 'alt', e.alt
        ) ORDER BY e.pack, e.sort, e.id)
        FROM public.game_chat_emoticons e
       WHERE e.active
    ), '[]'::jsonb));
END $$;
REVOKE ALL ON FUNCTION public.gemu_chat_emoticons_list(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.gemu_chat_emoticons_list(text) TO anon, authenticated;

/* ---------- 8. 이모티콘 전송 확장 자리 (global | dm) ----------
   현재 game_chat_emoticons 카탈로그가 비어 있어 어떤 이모티콘 ID도 EMOTICON_NOT_AVAILABLE 로 안전하게 거절한다.
   향후 이모티콘 추가 시:
     1) public.game_chat_emoticons 에 행(id, pack, label, url, alt, active) 등록
     2) 여기서 e.pack 이 허용 팩 목록인지, 유저가 그 팩을 사용할 수 있는지(보유·해금)를 검사
     3) 클라이언트는 assets/js/chat-emoticons.js 의 registerEmoticon() 로 같은 정의를 등록
   하면 전체 채팅(kind='emoticon') · 1:1(game_letters.kind='emoticon') 전송이 바로 동작한다. */
CREATE OR REPLACE FUNCTION public.gemu_chat_send_emoticon(
  p_token text,
  p_scope text,
  p_target_id uuid DEFAULT NULL,
  p_emoticon_id text DEFAULT NULL,
  p_meta jsonb DEFAULT '{}'::jsonb
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE
  u uuid := public._gemu_bank_user(p_token);
  v_scope text := lower(btrim(coalesce(p_scope, 'global')));
  v_id text := btrim(coalesce(p_emoticon_id, ''));
  v_meta jsonb := CASE WHEN jsonb_typeof(coalesce(p_meta, '{}'::jsonb)) = 'object' THEN coalesce(p_meta, '{}'::jsonb) ELSE '{}'::jsonb END;
  e public.game_chat_emoticons%ROWTYPE;
  v_g public.game_global_messages%ROWTYPE;
  v_l public.game_letters%ROWTYPE;
  v_label text;
BEGIN
  PERFORM public._gemu_assert_letters_enabled();
  IF v_scope NOT IN ('global', 'dm') THEN RAISE EXCEPTION 'EMOTICON_BAD_SCOPE'; END IF;
  IF char_length(v_id) < 1 OR char_length(v_id) > 64 THEN RAISE EXCEPTION 'EMOTICON_NOT_AVAILABLE'; END IF;
  IF v_scope = 'dm' AND (p_target_id IS NULL OR p_target_id = u) THEN RAISE EXCEPTION 'LETTER_BAD_RECIPIENT'; END IF;

  SELECT * INTO e FROM public.game_chat_emoticons c WHERE c.id = v_id AND c.active;
  IF NOT FOUND THEN RAISE EXCEPTION 'EMOTICON_NOT_AVAILABLE'; END IF;

  -- TODO(이모티콘 추가 시): e.pack 허용 여부(팩 잠금/보유)와 표시 가격·해금 조건을 여기서 검증한다.

  v_label := left(coalesce(nullif(e.label, ''), nullif(e.alt, ''), '이모티콘'), 1000);
  v_meta := v_meta || jsonb_build_object(
    'emoticon_id', e.id, 'pack', e.pack, 'label', e.label, 'url', e.url, 'alt', e.alt, 'source', 'gemu_chat');

  IF v_scope = 'global' THEN
    INSERT INTO public.game_global_messages(sender_id, kind, body, meta)
    VALUES (u, 'emoticon', v_label, v_meta)
    RETURNING * INTO v_g;
    RETURN jsonb_build_object('ok', true, 'scope', 'global', 'message', public._gemu_global_message_json(v_g, u));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.game_profiles WHERE id = p_target_id AND password_hash IS NOT NULL) THEN
    RAISE EXCEPTION 'LETTER_BAD_RECIPIENT';
  END IF;
  INSERT INTO public.game_letters(sender_id, receiver_id, body, kind, meta)
  VALUES (u, p_target_id, v_label, 'emoticon', v_meta)
  RETURNING * INTO v_l;

  RETURN jsonb_build_object('ok', true, 'scope', 'dm', 'peer_id', p_target_id,
    'peer_nickname', (SELECT nickname FROM public.game_profiles WHERE id = p_target_id),
    'peer_profile', public._gemu_chat_profile(p_target_id),
    'message', jsonb_build_object(
      'id', v_l.id, 'sender_id', v_l.sender_id, 'receiver_id', v_l.receiver_id,
      'sender_profile', public._gemu_chat_profile(v_l.sender_id),
      'body', v_l.body, 'kind', v_l.kind, 'meta', v_l.meta,
      'read_at', v_l.read_at, 'created_at', v_l.created_at, 'is_mine', true));
END $$;
REVOKE ALL ON FUNCTION public.gemu_chat_send_emoticon(text, text, uuid, text, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.gemu_chat_send_emoticon(text, text, uuid, text, jsonb) TO anon, authenticated;

/* ---------- 9. 기존 1:1 gemu_letter_threads — 기존 키 전부 유지 + peer_profile 추가 ---------- */
CREATE OR REPLACE FUNCTION public.gemu_letter_threads(p_token text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE
  u uuid := public._gemu_bank_user(p_token);
  v_threads jsonb;
BEGIN
  WITH pair AS (
    SELECT CASE WHEN l.sender_id = u THEN l.receiver_id ELSE l.sender_id END AS peer_id,
           l.id, l.sender_id, l.body, l.kind, l.meta, l.created_at
      FROM public.game_letters l
     WHERE l.sender_id = u OR l.receiver_id = u
  ), latest AS (
    SELECT DISTINCT ON (peer_id) peer_id, id, sender_id, body, kind, meta, created_at
      FROM pair ORDER BY peer_id, created_at DESC, id DESC
  ), unread AS (
    SELECT sender_id AS peer_id, count(*)::integer AS cnt
      FROM public.game_letters
     WHERE receiver_id = u AND read_at IS NULL
     GROUP BY sender_id
  )
  SELECT coalesce(jsonb_agg(jsonb_build_object(
      'peer_id', l.peer_id,
      'peer_nickname', p.nickname,
      'peer_profile', public._gemu_chat_profile(l.peer_id),
      'last_id', l.id,
      'last_body', l.body,
      'last_kind', l.kind,
      'last_meta', l.meta,
      'last_from_me', (l.sender_id = u),
      'last_at', l.created_at,
      'unread', coalesce(un.cnt, 0)
    ) ORDER BY l.created_at DESC, l.id DESC), '[]'::jsonb)
    INTO v_threads
    FROM latest l
    JOIN public.game_profiles p ON p.id = l.peer_id
    LEFT JOIN unread un ON un.peer_id = l.peer_id;
  RETURN jsonb_build_object('ok', true, 'threads', v_threads,
    'unread_letters', public._gemu_unread_letters(u),
    'letters_enabled', public._gemu_letters_enabled(),
    'my_nickname', (SELECT nickname FROM public.game_profiles WHERE id = u),
    'my_profile', public._gemu_chat_profile(u));
END $$;
REVOKE ALL ON FUNCTION public.gemu_letter_threads(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.gemu_letter_threads(text) TO anon, authenticated;

/* ---------- 10. 기존 1:1 gemu_letter_messages — 기존 키 전부 유지 + peer_profile·my_profile·메시지별 sender_profile ---------- */
CREATE OR REPLACE FUNCTION public.gemu_letter_messages(p_token text, p_peer_id uuid, p_limit integer DEFAULT 100)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE
  u uuid := public._gemu_bank_user(p_token);
  lim integer := greatest(1, least(coalesce(p_limit, 100), 300));
  v_peer_nickname text;
  v_messages jsonb;
  v_read integer := 0;
BEGIN
  IF p_peer_id IS NULL THEN RAISE EXCEPTION 'LETTER_BAD_PEER'; END IF;
  SELECT nickname INTO v_peer_nickname FROM public.game_profiles WHERE id = p_peer_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'LETTER_BAD_PEER'; END IF;

  UPDATE public.game_letters SET read_at = now()
   WHERE receiver_id = u AND sender_id = p_peer_id AND read_at IS NULL;
  GET DIAGNOSTICS v_read = ROW_COUNT;

  WITH m AS (
    SELECT l.*
      FROM public.game_letters l
     WHERE (l.sender_id = u AND l.receiver_id = p_peer_id)
        OR (l.sender_id = p_peer_id AND l.receiver_id = u)
     ORDER BY l.created_at DESC, l.id DESC
     LIMIT lim
  )
  SELECT coalesce(jsonb_agg(jsonb_build_object(
      'id', m.id,
      'sender_id', m.sender_id,
      'sender_profile', public._gemu_chat_profile(m.sender_id),
      'receiver_id', m.receiver_id,
      'body', m.body,
      'kind', m.kind,
      'meta', m.meta,
      'read_at', m.read_at,
      'created_at', m.created_at,
      'is_mine', (m.sender_id = u)
    ) ORDER BY m.created_at ASC, m.id ASC), '[]'::jsonb)
    INTO v_messages
    FROM m;

  RETURN jsonb_build_object('ok', true, 'peer_id', p_peer_id, 'peer_nickname', v_peer_nickname,
    'peer_profile', public._gemu_chat_profile(p_peer_id),
    'my_profile', public._gemu_chat_profile(u),
    'messages', v_messages, 'newly_read', v_read,
    'my_nickname', (SELECT nickname FROM public.game_profiles WHERE id = u),
    'unread_letters', public._gemu_unread_letters(u));
END $$;
REVOKE ALL ON FUNCTION public.gemu_letter_messages(text, uuid, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.gemu_letter_messages(text, uuid, integer) TO anon, authenticated;

/* ---------- 11. 기존 98 gemu_teacher_chat_rooms — 기존 키 전부 유지 + a_profile·b_profile 추가 (읽기 전용) ---------- */
CREATE OR REPLACE FUNCTION public.gemu_teacher_chat_rooms(
  p_code text, p_query text DEFAULT '', p_limit integer DEFAULT 200
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE
  q text := lower(btrim(coalesce(p_query, '')));
  lim integer := greatest(1, least(coalesce(p_limit, 200), 500));
  v_ok boolean := false;
  v_uid uuid;
  v_total bigint := 0;
  v_rooms jsonb := '[]'::jsonb;
BEGIN
  -- 96번 gemu_teacher_letters_list와 동일한 교사 코드 검증. 개발자·교사 계정의 은행 세션 토큰(64자리 hex)도 허용한다.
  v_ok := public.teacher_code_valid(p_code) IS TRUE;
  IF NOT v_ok AND p_code ~ '^[0-9a-f]{64}$' THEN
    BEGIN
      v_uid := public._gemu_bank_user(p_code);
      SELECT (coalesce(is_developer, false) OR coalesce(is_teacher, false)) INTO v_ok
        FROM public.game_profiles WHERE id = v_uid;
    EXCEPTION WHEN OTHERS THEN
      v_ok := false;
    END;
  END IF;
  IF coalesce(v_ok, false) IS NOT TRUE THEN
    RETURN jsonb_build_object('ok', false, 'message', '교사 코드가 맞지 않습니다.');
  END IF;

  WITH pair AS (
    SELECT LEAST(l.sender_id, l.receiver_id) AS a_id,
           GREATEST(l.sender_id, l.receiver_id) AS b_id,
           l.id, l.sender_id, l.receiver_id, l.body, l.kind, l.meta, l.read_at, l.created_at
      FROM public.game_letters l
  ), grouped AS (
    SELECT a_id, b_id,
           count(*)::integer AS msg_count,
           count(*) FILTER (WHERE kind = 'transfer')::integer AS transfer_count,
           count(*) FILTER (WHERE read_at IS NULL)::integer AS unread_count,
           max(created_at) AS last_at
      FROM pair
     GROUP BY a_id, b_id
  ), latest AS (
    SELECT DISTINCT ON (p.a_id, p.b_id)
           p.a_id, p.b_id, p.id AS last_id, p.sender_id AS last_sender_id,
           p.body AS last_body, p.kind AS last_kind, p.meta AS last_meta, p.created_at AS last_created_at
      FROM pair p
     ORDER BY p.a_id, p.b_id, p.created_at DESC, p.id DESC
  ), filtered AS (
    SELECT g.a_id, g.b_id, g.msg_count, g.transfer_count, g.unread_count,
           lt.last_id, lt.last_sender_id, lt.last_body, lt.last_kind, lt.last_meta, lt.last_created_at
      FROM grouped g
      JOIN latest lt ON lt.a_id = g.a_id AND lt.b_id = g.b_id
      JOIN public.game_profiles pa ON pa.id = g.a_id
      JOIN public.game_profiles pb ON pb.id = g.b_id
     WHERE q = ''
        OR strpos(lower(pa.nickname), q) > 0
        OR strpos(lower(pb.nickname), q) > 0
        OR EXISTS (
          SELECT 1 FROM public.game_letters l2
           WHERE LEAST(l2.sender_id, l2.receiver_id) = g.a_id
             AND GREATEST(l2.sender_id, l2.receiver_id) = g.b_id
             AND strpos(lower(l2.body), q) > 0
        )
  )
  SELECT count(*) INTO v_total FROM filtered;

  WITH pair AS (
    SELECT LEAST(l.sender_id, l.receiver_id) AS a_id,
           GREATEST(l.sender_id, l.receiver_id) AS b_id,
           l.id, l.sender_id, l.body, l.kind, l.meta, l.read_at, l.created_at
      FROM public.game_letters l
  ), grouped AS (
    SELECT a_id, b_id,
           count(*)::integer AS msg_count,
           count(*) FILTER (WHERE kind = 'transfer')::integer AS transfer_count,
           count(*) FILTER (WHERE read_at IS NULL)::integer AS unread_count
      FROM pair
     GROUP BY a_id, b_id
  ), latest AS (
    SELECT DISTINCT ON (p.a_id, p.b_id)
           p.a_id, p.b_id, p.id AS last_id, p.sender_id AS last_sender_id,
           p.body AS last_body, p.kind AS last_kind, p.meta AS last_meta, p.created_at AS last_created_at
      FROM pair p
     ORDER BY p.a_id, p.b_id, p.created_at DESC, p.id DESC
  ), filtered AS (
    SELECT g.a_id, g.b_id, g.msg_count, g.transfer_count, g.unread_count,
           lt.last_id, lt.last_sender_id, lt.last_body, lt.last_kind, lt.last_meta, lt.last_created_at
      FROM grouped g
      JOIN latest lt ON lt.a_id = g.a_id AND lt.b_id = g.b_id
      JOIN public.game_profiles pa ON pa.id = g.a_id
      JOIN public.game_profiles pb ON pb.id = g.b_id
     WHERE q = ''
        OR strpos(lower(pa.nickname), q) > 0
        OR strpos(lower(pb.nickname), q) > 0
        OR EXISTS (
          SELECT 1 FROM public.game_letters l2
           WHERE LEAST(l2.sender_id, l2.receiver_id) = g.a_id
             AND GREATEST(l2.sender_id, l2.receiver_id) = g.b_id
             AND strpos(lower(l2.body), q) > 0
        )
  )
  SELECT coalesce(jsonb_agg(jsonb_build_object(
      'a_id', f.a_id, 'a_nickname', pa.nickname,
      'a_profile', public._gemu_chat_profile(f.a_id),
      'b_id', f.b_id, 'b_nickname', pb.nickname,
      'b_profile', public._gemu_chat_profile(f.b_id),
      'msg_count', f.msg_count,
      'transfer_count', f.transfer_count,
      'unread_count', f.unread_count,
      'last_id', f.last_id,
      'last_sender_id', f.last_sender_id,
      'last_body', f.last_body,
      'last_kind', f.last_kind,
      'last_meta', f.last_meta,
      'last_at', f.last_created_at
    ) ORDER BY f.last_created_at DESC, f.last_id DESC), '[]'::jsonb)
    INTO v_rooms
    FROM (
      SELECT * FROM filtered
       ORDER BY last_created_at DESC, last_id DESC
       LIMIT lim
    ) f
    JOIN public.game_profiles pa ON pa.id = f.a_id
    JOIN public.game_profiles pb ON pb.id = f.b_id;

  RETURN jsonb_build_object('ok', true, 'query', q, 'rooms', v_rooms, 'total', v_total,
    'limit', lim, 'has_more', v_total > lim);
END $$;
REVOKE ALL ON FUNCTION public.gemu_teacher_chat_rooms(text, text, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.gemu_teacher_chat_rooms(text, text, integer) TO anon, authenticated;

/* ---------- 12. 기존 98 gemu_teacher_chat_messages — 기존 키 전부 유지 + a_profile·b_profile·메시지별 sender_profile (read_at 미변경) ---------- */
CREATE OR REPLACE FUNCTION public.gemu_teacher_chat_messages(
  p_code text, p_a_id uuid, p_b_id uuid, p_limit integer DEFAULT 300
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE
  v_ok boolean := false;
  v_uid uuid;
  a uuid;
  b uuid;
  lim integer := greatest(1, least(coalesce(p_limit, 300), 500));
  v_total bigint := 0;
  v_a_nick text;
  v_b_nick text;
  v_messages jsonb := '[]'::jsonb;
BEGIN
  v_ok := public.teacher_code_valid(p_code) IS TRUE;
  IF NOT v_ok AND p_code ~ '^[0-9a-f]{64}$' THEN
    BEGIN
      v_uid := public._gemu_bank_user(p_code);
      SELECT (coalesce(is_developer, false) OR coalesce(is_teacher, false)) INTO v_ok
        FROM public.game_profiles WHERE id = v_uid;
    EXCEPTION WHEN OTHERS THEN
      v_ok := false;
    END;
  END IF;
  IF coalesce(v_ok, false) IS NOT TRUE THEN
    RETURN jsonb_build_object('ok', false, 'message', '교사 코드가 맞지 않습니다.');
  END IF;

  IF p_a_id IS NULL OR p_b_id IS NULL OR p_a_id = p_b_id THEN
    RETURN jsonb_build_object('ok', false, 'message', '대화 상대가 올바르지 않습니다.');
  END IF;

  a := LEAST(p_a_id, p_b_id);
  b := GREATEST(p_a_id, p_b_id);

  SELECT nickname INTO v_a_nick FROM public.game_profiles WHERE id = a;
  SELECT nickname INTO v_b_nick FROM public.game_profiles WHERE id = b;

  SELECT count(*) INTO v_total
    FROM public.game_letters l
   WHERE LEAST(l.sender_id, l.receiver_id) = a
     AND GREATEST(l.sender_id, l.receiver_id) = b;

  WITH m AS (
    SELECT l.*
      FROM public.game_letters l
     WHERE LEAST(l.sender_id, l.receiver_id) = a
       AND GREATEST(l.sender_id, l.receiver_id) = b
     ORDER BY l.created_at DESC, l.id DESC
     LIMIT lim
  )
  SELECT coalesce(jsonb_agg(jsonb_build_object(
      'id', m.id,
      'sender_id', m.sender_id,
      'sender_nickname', sa.nickname,
      'sender_profile', public._gemu_chat_profile(m.sender_id),
      'receiver_id', m.receiver_id,
      'receiver_nickname', ra.nickname,
      'receiver_profile', public._gemu_chat_profile(m.receiver_id),
      'kind', m.kind,
      'body', m.body,
      'meta', m.meta,
      'created_at', m.created_at,
      'read_at', m.read_at
    ) ORDER BY m.created_at ASC, m.id ASC), '[]'::jsonb)
    INTO v_messages
    FROM m
    JOIN public.game_profiles sa ON sa.id = m.sender_id
    JOIN public.game_profiles ra ON ra.id = m.receiver_id;

  RETURN jsonb_build_object('ok', true,
    'a_id', a, 'a_nickname', v_a_nick, 'a_profile', public._gemu_chat_profile(a),
    'b_id', b, 'b_nickname', v_b_nick, 'b_profile', public._gemu_chat_profile(b),
    'messages', v_messages, 'total', v_total, 'limit', lim, 'has_more', v_total > lim);
END $$;
REVOKE ALL ON FUNCTION public.gemu_teacher_chat_messages(text, uuid, uuid, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.gemu_teacher_chat_messages(text, uuid, uuid, integer) TO anon, authenticated;

NOTIFY pgrst, 'reload schema';
COMMIT;
