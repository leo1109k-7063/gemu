-- 게임놀이터 98 / 교사 전용 채팅 관전 — 생성된 모든 1:1 채팅방 목록 · 방별 대화 전체(읽기 전용 관전)
-- 선행: 96(알림·1:1 편지(채팅) game_letters, gemu_teacher_letters_list) · 84(teacher_code_valid)
--  · gemu_teacher_chat_rooms(p_code, p_query, p_limit)    → game_letters를 LEAST/GREATEST 쌍으로 묶은 모든 1:1 채팅방 목록
--  · gemu_teacher_chat_messages(p_code, p_a_id, p_b_id, p_limit) → 두 사용자 사이 대화 전체(오래된 순)
--  · 순수 읽기 전용 관전 — read_at 을 절대 갱신하지 않는다. 기존 96번 표·함수는 변경하지 않는다. 재실행 안전.
BEGIN;
SELECT pg_advisory_xact_lock(691210, 1);

/* ---------- 0. 선행 확인 ---------- */
DO $$ BEGIN
  IF to_regclass('public.game_letters') IS NULL THEN
    RAISE EXCEPTION '96번 알림·편지 SQL 먼저 실행 (game_letters 테이블 없음)';
  END IF;
  IF to_regprocedure('public.teacher_code_valid(text)') IS NULL THEN
    RAISE EXCEPTION '84번 교사 페널티 SQL 먼저 실행 (teacher_code_valid 없음)';
  END IF;
END $$;

/* ---------- 1. 생성된 모든 1:1 채팅방 목록 ---------- */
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
      'b_id', f.b_id, 'b_nickname', pb.nickname,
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

/* ---------- 2. 두 사용자 사이 대화 전체 (오래된 순 · 읽기 전용 — read_at 미변경) ---------- */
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
      'receiver_id', m.receiver_id,
      'receiver_nickname', ra.nickname,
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
    'a_id', a, 'a_nickname', v_a_nick,
    'b_id', b, 'b_nickname', v_b_nick,
    'messages', v_messages, 'total', v_total, 'limit', lim, 'has_more', v_total > lim);
END $$;
REVOKE ALL ON FUNCTION public.gemu_teacher_chat_messages(text, uuid, uuid, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.gemu_teacher_chat_messages(text, uuid, uuid, integer) TO anon, authenticated;

NOTIFY pgrst, 'reload schema';
COMMIT;
