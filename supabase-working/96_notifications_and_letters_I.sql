-- 게임놀이터 96 / 홈 알림함 · 1:1 편지(채팅) · 대화창 바로 송금 · 교사 편지·대화 기록 조회
-- 선행: 18·52(교사 지급) · 53·54·74(은행·실버 토큰 _gemu_bank_user / gemu_silver_move) · 84(페널티 로그·교사 코드 teacher_code_valid)
--       · 90(도박 근절 서명 보상 coin_transactions) · 93(coin_restore)
--  · game_letters              : 1:1 편지/채팅 메시지. kind('letter','transfer','system') · meta(송금 메타) · read_at(읽음 시각)
--  · game_notification_reads   : 알림 읽음 표시(profile_id, notif_key). 기존 페널티·은행·코인 테이블은 건드리지 않는다.
--  · RPC (모두 SECURITY DEFINER · 은행 세션 토큰 p_token 검증)
--      gemu_inbox_badge(p_token)                         → 홈 우상단 알림 버튼 배지(안 읽은 알림 + 안 읽은 편지)
--      gemu_notifications_list(p_token, p_limit)         → 페널티(환수·복구·정지·금지·해제) + 송금(수신·발신) + 도박 근절 서명 완료 최신순 + 읽음 여부
--      gemu_notification_mark_read(p_token, p_keys)      → 특정 키(또는 전체 null) 읽음 처리
--      gemu_letter_recipients(p_token, p_query)          → 편지 보낼 플레이어 닉네임 검색(본인 제외, 최대 20명)
--      gemu_letter_threads(p_token)                      → 상대별 대화 목록(최신 메시지·시각·안 읽은 수)
--      gemu_letter_messages(p_token, p_peer_id, p_limit) → 1:1 대화 전체(오래된 순) + 상대가 보낸 안 읽은 메시지 자동 읽음
--      gemu_letter_send(p_token, p_to_nickname, p_body)  → 1:1 편지 전송(1~1000자, 본인·없는 닉네임 차단)
--      gemu_letter_transfer(p_token, p_to_id, p_amount, p_memo, p_idem_key) → 대화창에서 바로 송금(기존 은행 송금 규칙 통과 후 kind='transfer' 카드 기록)
--      gemu_teacher_letters_list(p_code, p_query, p_kind, p_limit) → 교사/개발자 전용 편지·대화 기록 조회
--  · 기존 84·86·90·92·93·94·95 함수/표는 변경하지 않는다. 재실행 안전.
BEGIN;
SELECT pg_advisory_xact_lock(691210,1);

/* ---------- 0. 선행 확인 ---------- */
DO $$ BEGIN
  IF to_regclass('public.game_profiles') IS NULL OR to_regclass('public.game_bank_ledger') IS NULL THEN
    RAISE EXCEPTION '기본 게임/은행 테이블이 없습니다';
  END IF;
  IF to_regprocedure('public._gemu_bank_user(text)') IS NULL OR to_regprocedure('public.gemu_silver_move(text,text,bigint,uuid,uuid,text)') IS NULL THEN
    RAISE EXCEPTION '53·54·74번 은행/실버 SQL 먼저 실행';
  END IF;
  IF to_regclass('public.game_penalty_logs') IS NULL OR to_regprocedure('public.teacher_code_valid(text)') IS NULL THEN
    RAISE EXCEPTION '84번 교사 페널티 SQL 먼저 실행';
  END IF;
  IF to_regclass('public.coin_transactions') IS NULL THEN
    RAISE EXCEPTION 'coin_transactions 테이블이 없습니다';
  END IF;
END $$;

/* ---------- 1. 편지(채팅) 표 · 알림 읽음 표 ---------- */
CREATE TABLE IF NOT EXISTS public.game_letters (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  sender_id uuid NOT NULL REFERENCES public.game_profiles(id) ON DELETE CASCADE,
  receiver_id uuid NOT NULL REFERENCES public.game_profiles(id) ON DELETE CASCADE,
  body text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 1000),
  kind text NOT NULL DEFAULT 'letter' CHECK (kind IN ('letter','transfer','system')),
  meta jsonb NOT NULL DEFAULT '{}'::jsonb,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT game_letters_not_self CHECK (sender_id <> receiver_id)
);
CREATE INDEX IF NOT EXISTS game_letters_sender_idx ON public.game_letters(sender_id, receiver_id, created_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS game_letters_receiver_idx ON public.game_letters(receiver_id, sender_id, created_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS game_letters_unread_idx ON public.game_letters(receiver_id, created_at DESC) WHERE read_at IS NULL;
CREATE INDEX IF NOT EXISTS game_letters_created_idx ON public.game_letters(created_at DESC, id DESC);

CREATE TABLE IF NOT EXISTS public.game_notification_reads (
  profile_id uuid NOT NULL REFERENCES public.game_profiles(id) ON DELETE CASCADE,
  notif_key text NOT NULL CHECK (char_length(notif_key) BETWEEN 1 AND 200),
  read_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (profile_id, notif_key)
);

ALTER TABLE public.game_letters ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.game_notification_reads ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.game_letters, public.game_notification_reads FROM PUBLIC, anon, authenticated;

/* ---------- 1-b. 편지(채팅) 기능 켜기/끄기 설정 (개발자 토글 · 기본 켜짐) ---------- */
CREATE TABLE IF NOT EXISTS public.game_letter_settings (
  id integer PRIMARY KEY CHECK (id = 1),
  letters_enabled boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid REFERENCES public.game_profiles(id) ON DELETE SET NULL
);
INSERT INTO public.game_letter_settings(id, letters_enabled) VALUES (1, true) ON CONFLICT (id) DO NOTHING;
ALTER TABLE public.game_letter_settings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.game_letter_settings FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public._gemu_letters_enabled() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public AS $$
  SELECT coalesce((SELECT letters_enabled FROM public.game_letter_settings WHERE id = 1), true);
$$;
REVOKE ALL ON FUNCTION public._gemu_letters_enabled() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public._gemu_assert_letters_enabled() RETURNS void
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,public AS $$
BEGIN
  IF NOT public._gemu_letters_enabled() THEN RAISE EXCEPTION 'LETTERS_DISABLED'; END IF;
END $$;
REVOKE ALL ON FUNCTION public._gemu_assert_letters_enabled() FROM PUBLIC, anon, authenticated;

/* 개발자 전용: 편지·채팅 기능 켜기/끄기 (game_profiles.is_developer) */
CREATE OR REPLACE FUNCTION public.gemu_dev_set_letters_enabled(p_token text, p_enabled boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE u uuid := public._gemu_bank_user(p_token); v_dev boolean := false; v_at timestamptz := now();
BEGIN
  SELECT coalesce(is_developer, false) INTO v_dev FROM public.game_profiles WHERE id = u;
  IF v_dev IS NOT TRUE THEN RAISE EXCEPTION 'LETTERS_DEV_ONLY'; END IF;
  IF p_enabled IS NULL THEN RAISE EXCEPTION 'LETTERS_BAD_REQUEST'; END IF;
  INSERT INTO public.game_letter_settings(id, letters_enabled, updated_at, updated_by)
  VALUES (1, p_enabled, v_at, u)
  ON CONFLICT (id) DO UPDATE SET letters_enabled = excluded.letters_enabled, updated_at = excluded.updated_at, updated_by = excluded.updated_by;
  RETURN jsonb_build_object('ok', true, 'letters_enabled', p_enabled, 'updated_at', v_at, 'updated_by', u);
END $$;
REVOKE ALL ON FUNCTION public.gemu_dev_set_letters_enabled(text, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.gemu_dev_set_letters_enabled(text, boolean) TO anon, authenticated;

/* ---------- 2. 알림 원천 항목(내부) — 페널티 로그 · 송금 원장 · 도박 근절 서명 보상 ---------- */
CREATE OR REPLACE FUNCTION public._gemu_notification_items(p_uid uuid)
RETURNS TABLE(notif_key text, ntype text, action text, amount_silver bigint, amount_xp integer,
              reason text, counterparty text, detail jsonb, created_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public AS $$
  SELECT 'penalty:'||l.id::text, 'penalty'::text, l.action,
         l.amount_silver, l.amount_xp, l.reason, NULL::text, coalesce(l.detail, '{}'::jsonb), l.created_at
    FROM public.game_penalty_logs l
   WHERE l.profile_id = p_uid
  UNION ALL
  SELECT 'bank:'||h.id::text,
         CASE WHEN h.kind = 'receive' THEN 'transfer_in' ELSE 'transfer_out' END,
         h.kind, (abs(h.amount) * 1000)::bigint, NULL::integer, NULL::text, h.counterparty,
         jsonb_build_object('amount', abs(h.amount)::numeric(24,3)::text,
                            'balance_after', h.balance_after::numeric(24,3)::text), h.created_at
    FROM public.game_bank_ledger h
   WHERE h.profile_id = p_uid AND h.kind IN ('receive','send')
  UNION ALL
  SELECT 'coin:'||ct.id::text, 'pledge'::text, 'pledge'::text,
         (ct.amount::bigint * 1000), NULL::integer, ct.reason, NULL::text,
         jsonb_build_object('reward_coins', ct.amount, 'amount', ct.amount::text), ct.created_at
    FROM public.coin_transactions ct
   WHERE ct.profile_id = p_uid AND ct.reason = '도박 근절 서명 보상';
$$;
REVOKE ALL ON FUNCTION public._gemu_notification_items(uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public._gemu_unread_notifications(p_uid uuid) RETURNS integer
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public AS $$
  SELECT count(*)::integer FROM public._gemu_notification_items(p_uid) i
   WHERE NOT EXISTS (SELECT 1 FROM public.game_notification_reads r
                      WHERE r.profile_id = p_uid AND r.notif_key = i.notif_key);
$$;
REVOKE ALL ON FUNCTION public._gemu_unread_notifications(uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public._gemu_unread_letters(p_uid uuid) RETURNS integer
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public AS $$
  SELECT count(*)::integer FROM public.game_letters WHERE receiver_id = p_uid AND read_at IS NULL;
$$;
REVOKE ALL ON FUNCTION public._gemu_unread_letters(uuid) FROM PUBLIC, anon, authenticated;

/* ---------- 3. 홈 우상단 원형 알림 버튼 배지 ---------- */
CREATE OR REPLACE FUNCTION public.gemu_inbox_badge(p_token text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE u uuid := public._gemu_bank_user(p_token);
  vn integer := public._gemu_unread_notifications(u);
  vl integer := public._gemu_unread_letters(u);
  ve boolean := public._gemu_letters_enabled();
BEGIN
  -- 편지(채팅) 기능이 꺼져 있으면 배지 합계에서 안 읽은 편지 수를 제외하고 알림 수만 표시한다.
  RETURN jsonb_build_object('ok', true, 'unread_notifications', vn, 'unread_letters', vl,
    'letters_enabled', ve, 'total', vn + CASE WHEN ve THEN vl ELSE 0 END);
END $$;
REVOKE ALL ON FUNCTION public.gemu_inbox_badge(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.gemu_inbox_badge(text) TO anon, authenticated;

/* ---------- 4. 알림 목록 (페널티 · 송금 · 도박 근절 서명 완료, 최신순 + 읽음 여부) ---------- */
CREATE OR REPLACE FUNCTION public.gemu_notifications_list(p_token text, p_limit integer DEFAULT 80)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE
  u uuid := public._gemu_bank_user(p_token);
  lim integer := greatest(1, least(coalesce(p_limit, 80), 200));
  v_items jsonb;
BEGIN
  WITH it AS (
    SELECT i.*, EXISTS(SELECT 1 FROM public.game_notification_reads r
                        WHERE r.profile_id = u AND r.notif_key = i.notif_key) AS is_read
      FROM public._gemu_notification_items(u) i
     ORDER BY i.created_at DESC, i.notif_key DESC
     LIMIT lim
  )
  SELECT coalesce(jsonb_agg(jsonb_build_object(
      'key', notif_key, 'type', ntype, 'action', action,
      'amount_silver', amount_silver, 'amount_xp', amount_xp,
      'reason', reason, 'counterparty', counterparty, 'detail', detail,
      'created_at', created_at, 'is_read', is_read
    ) ORDER BY created_at DESC, notif_key DESC), '[]'::jsonb)
    INTO v_items
    FROM it;
  RETURN jsonb_build_object('ok', true, 'items', v_items, 'limit', lim,
    'unread_notifications', public._gemu_unread_notifications(u),
    'unread_letters', public._gemu_unread_letters(u),
    'letters_enabled', public._gemu_letters_enabled());
END $$;
REVOKE ALL ON FUNCTION public.gemu_notifications_list(text, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.gemu_notifications_list(text, integer) TO anon, authenticated;

/* ---------- 5. 알림 읽음 처리 (p_keys NULL = 내 알림 전체 읽음) ---------- */
CREATE OR REPLACE FUNCTION public.gemu_notification_mark_read(p_token text, p_keys text[] DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE
  u uuid := public._gemu_bank_user(p_token);
  vn integer := 0;
BEGIN
  IF p_keys IS NULL THEN
    INSERT INTO public.game_notification_reads(profile_id, notif_key)
    SELECT u, i.notif_key FROM public._gemu_notification_items(u) i
    ON CONFLICT (profile_id, notif_key) DO NOTHING;
    GET DIAGNOSTICS vn = ROW_COUNT;
  ELSE
    INSERT INTO public.game_notification_reads(profile_id, notif_key)
    SELECT u, i.notif_key FROM public._gemu_notification_items(u) i
     WHERE i.notif_key = ANY(p_keys) AND char_length(i.notif_key) BETWEEN 1 AND 200
    ON CONFLICT (profile_id, notif_key) DO NOTHING;
    GET DIAGNOSTICS vn = ROW_COUNT;
  END IF;
  RETURN jsonb_build_object('ok', true, 'marked', vn,
    'unread_notifications', public._gemu_unread_notifications(u),
    'unread_letters', public._gemu_unread_letters(u));
END $$;
REVOKE ALL ON FUNCTION public.gemu_notification_mark_read(text, text[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.gemu_notification_mark_read(text, text[]) TO anon, authenticated;

/* ---------- 6. 편지 보낼 플레이어 검색 (닉네임, 본인 제외, 최대 20명) ---------- */
CREATE OR REPLACE FUNCTION public.gemu_letter_recipients(p_token text, p_query text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE
  u uuid := public._gemu_bank_user(p_token);
  q text := lower(btrim(coalesce(p_query, '')));
BEGIN
  RETURN jsonb_build_object('ok', true, 'query', q, 'results', coalesce((
    SELECT jsonb_agg(jsonb_build_object('id', s.id, 'nickname', s.nickname) ORDER BY s.exact DESC, s.nickname_l, s.id)
    FROM (SELECT p.id, p.nickname, lower(p.nickname) AS nickname_l,
                 (lower(p.nickname) = q) AS exact
            FROM public.game_profiles p
           WHERE p.id <> u AND p.password_hash IS NOT NULL
             AND (q = '' OR strpos(lower(p.nickname), q) > 0)
           ORDER BY (lower(p.nickname) = q) DESC, lower(p.nickname), p.id
           LIMIT 20) s
  ), '[]'::jsonb));
END $$;
REVOKE ALL ON FUNCTION public.gemu_letter_recipients(text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.gemu_letter_recipients(text, text) TO anon, authenticated;

/* ---------- 7. 1:1 대화 목록 (상대별 최신 메시지·시각·안 읽은 수) ---------- */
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
    'my_nickname', (SELECT nickname FROM public.game_profiles WHERE id = u));
END $$;
REVOKE ALL ON FUNCTION public.gemu_letter_threads(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.gemu_letter_threads(text) TO anon, authenticated;

/* ---------- 8. 1:1 대화 메시지 (오래된 순) + 상대가 보낸 안 읽은 메시지 자동 읽음 ---------- */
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
    'messages', v_messages, 'newly_read', v_read,
    'my_nickname', (SELECT nickname FROM public.game_profiles WHERE id = u),
    'unread_letters', public._gemu_unread_letters(u));
END $$;
REVOKE ALL ON FUNCTION public.gemu_letter_messages(text, uuid, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.gemu_letter_messages(text, uuid, integer) TO anon, authenticated;

/* ---------- 9. 1:1 편지 전송 (1~1000자 · 본인/없는 닉네임 차단) ---------- */
CREATE OR REPLACE FUNCTION public.gemu_letter_send(p_token text, p_to_nickname text, p_body text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE
  u uuid := public._gemu_bank_user(p_token);
  v_body text := btrim(coalesce(p_body, ''));
  v_to_nick text := btrim(coalesce(p_to_nickname, ''));
  v_to_id uuid;
  v_row public.game_letters%ROWTYPE;
BEGIN
  IF NOT public._gemu_letters_enabled() THEN RAISE EXCEPTION 'LETTERS_DISABLED'; END IF;
  IF char_length(v_body) < 1 OR char_length(v_body) > 1000 THEN RAISE EXCEPTION 'LETTER_BAD_BODY'; END IF;
  IF char_length(v_to_nick) < 1 OR char_length(v_to_nick) > 16 THEN RAISE EXCEPTION 'LETTER_BAD_RECIPIENT'; END IF;
  SELECT id INTO v_to_id FROM public.game_profiles
   WHERE lower(nickname) = lower(v_to_nick) AND password_hash IS NOT NULL;
  IF NOT FOUND THEN RAISE EXCEPTION 'LETTER_BAD_RECIPIENT'; END IF;
  IF v_to_id = u THEN RAISE EXCEPTION 'LETTER_SELF'; END IF;

  INSERT INTO public.game_letters(sender_id, receiver_id, body, kind)
  VALUES (u, v_to_id, v_body, 'letter')
  RETURNING * INTO v_row;

  RETURN jsonb_build_object('ok', true, 'peer_id', v_to_id,
    'peer_nickname', (SELECT nickname FROM public.game_profiles WHERE id = v_to_id),
    'message', jsonb_build_object(
      'id', v_row.id, 'sender_id', v_row.sender_id, 'receiver_id', v_row.receiver_id,
      'body', v_row.body, 'kind', v_row.kind, 'meta', v_row.meta,
      'read_at', v_row.read_at, 'created_at', v_row.created_at, 'is_mine', true));
END $$;
REVOKE ALL ON FUNCTION public.gemu_letter_send(text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.gemu_letter_send(text, text, text) TO anon, authenticated;

/* ---------- 10. 대화창에서 바로 송금 — 기존 은행 송금(gemu_silver_move send) 규칙 통과 + kind='transfer' 카드 기록 ---------- */
CREATE OR REPLACE FUNCTION public.gemu_letter_transfer(
  p_token text, p_to_id uuid, p_amount numeric, p_memo text DEFAULT '', p_idem_key uuid DEFAULT NULL
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE
  u uuid := public._gemu_bank_user(p_token);
  v_silver bigint;
  v_memo text := left(btrim(coalesce(p_memo, '')), 200);
  v_req uuid := coalesce(p_idem_key, gen_random_uuid());
  v_to_nick text;
  v_existing public.game_letters%ROWTYPE;
  v_msg public.game_letters%ROWTYPE;
  v_snap jsonb;
BEGIN
  IF NOT public._gemu_letters_enabled() THEN RAISE EXCEPTION 'LETTERS_DISABLED'; END IF;
  IF p_amount IS NULL OR p_amount <= 0 OR p_amount <> round(p_amount, 3) THEN
    RAISE EXCEPTION 'LETTER_BAD_AMOUNT';
  END IF;
  v_silver := round(p_amount * 1000)::bigint;
  IF v_silver < 1 OR v_silver > 2147483647999 THEN RAISE EXCEPTION 'LETTER_BAD_AMOUNT'; END IF;
  IF p_to_id IS NULL OR p_to_id = u THEN RAISE EXCEPTION 'LETTER_BAD_RECIPIENT'; END IF;
  SELECT nickname INTO v_to_nick FROM public.game_profiles WHERE id = p_to_id AND password_hash IS NOT NULL;
  IF NOT FOUND THEN RAISE EXCEPTION 'LETTER_BAD_RECIPIENT'; END IF;

  -- 같은 요청 키(p_idem_key)로 이미 송금 카드가 만들어졌으면 중복 송금하지 않고 그 카드를 돌려준다.
  SELECT * INTO v_existing FROM public.game_letters l
   WHERE l.sender_id = u AND l.kind = 'transfer' AND l.meta->>'request_id' = v_req::text
   ORDER BY l.id LIMIT 1;
  IF FOUND THEN
    RETURN jsonb_build_object('ok', true, 'duplicate', true, 'peer_id', v_existing.receiver_id,
      'peer_nickname', (SELECT nickname FROM public.game_profiles WHERE id = v_existing.receiver_id),
      'message', jsonb_build_object(
        'id', v_existing.id, 'sender_id', v_existing.sender_id, 'receiver_id', v_existing.receiver_id,
        'body', v_existing.body, 'kind', v_existing.kind, 'meta', v_existing.meta,
        'read_at', v_existing.read_at, 'created_at', v_existing.created_at, 'is_mine', true));
  END IF;

  -- 계좌 정지(ACCOUNT_FROZEN) · 통장 잔고 부족(BANK_NO_BALANCE) · 받는 사람 검증 등은 기존 은행 송금 RPC가 그대로 검사한다.
  v_snap := public.gemu_silver_move(p_token, 'send', v_silver, v_req, p_to_id, v_to_nick);

  INSERT INTO public.game_letters(sender_id, receiver_id, body, kind, meta)
  VALUES (u, p_to_id, coalesce(nullif(v_memo, ''), '송금'), 'transfer',
          jsonb_build_object(
            'amount_silver', v_silver::text,
            'amount', (v_silver / 1000.0)::numeric(24,3)::text,
            'memo', v_memo,
            'request_id', v_req::text,
            'balance_after', v_snap->>'balance',
            'cash_after', v_snap->>'cash'
          ))
  RETURNING * INTO v_msg;

  RETURN jsonb_build_object('ok', true, 'duplicate', false, 'peer_id', p_to_id, 'peer_nickname', v_to_nick,
    'message', jsonb_build_object(
      'id', v_msg.id, 'sender_id', v_msg.sender_id, 'receiver_id', v_msg.receiver_id,
      'body', v_msg.body, 'kind', v_msg.kind, 'meta', v_msg.meta,
      'read_at', v_msg.read_at, 'created_at', v_msg.created_at, 'is_mine', true),
    'bank', v_snap);
END $$;
REVOKE ALL ON FUNCTION public.gemu_letter_transfer(text, uuid, numeric, text, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.gemu_letter_transfer(text, uuid, numeric, text, uuid) TO anon, authenticated;

/* ---------- 11. 교사/개발자 전용 편지·대화 기록 조회 ---------- */
CREATE OR REPLACE FUNCTION public.gemu_teacher_letters_list(
  p_code text, p_query text DEFAULT NULL, p_kind text DEFAULT NULL, p_limit integer DEFAULT 120
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE
  q text := lower(btrim(coalesce(p_query, '')));
  lim integer := greatest(1, least(coalesce(p_limit, 120), 300));
  k text := nullif(btrim(coalesce(p_kind, '')), '');
  v_ok boolean := false;
  v_uid uuid;
  v_total bigint := 0;
  v_entries jsonb := '[]'::jsonb;
BEGIN
  -- 84번 교사 RPC와 같은 교사 코드 검증. 개발자·교사 계정의 은행 세션 토큰(64자리 hex)도 허용한다.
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
  IF k IS NOT NULL AND k NOT IN ('letter', 'transfer') THEN
    RETURN jsonb_build_object('ok', false, 'message', '조회 종류가 올바르지 않습니다.');
  END IF;

  SELECT count(*) INTO v_total
    FROM public.game_letters l
    JOIN public.game_profiles s ON s.id = l.sender_id
    JOIN public.game_profiles r ON r.id = l.receiver_id
   WHERE (k IS NULL OR (k = 'transfer' AND l.kind = 'transfer') OR (k = 'letter' AND l.kind <> 'transfer'))
     AND (q = '' OR strpos(lower(s.nickname), q) > 0 OR strpos(lower(r.nickname), q) > 0
          OR strpos(lower(l.body), q) > 0);

  SELECT coalesce(jsonb_agg(jsonb_build_object(
      'id', x.id,
      'sender_id', x.sender_id, 'sender_nickname', x.sender_nickname,
      'receiver_id', x.receiver_id, 'receiver_nickname', x.receiver_nickname,
      'body', x.body, 'kind', x.kind, 'meta', x.meta,
      'amount', x.meta->>'amount', 'amount_silver', x.meta->>'amount_silver', 'memo', x.meta->>'memo',
      'read_at', x.read_at, 'created_at', x.created_at
    ) ORDER BY x.created_at DESC, x.id DESC), '[]'::jsonb)
    INTO v_entries
    FROM (
      SELECT l.id, l.sender_id, s.nickname AS sender_nickname, l.receiver_id, r.nickname AS receiver_nickname,
             l.body, l.kind, l.meta, l.read_at, l.created_at
        FROM public.game_letters l
        JOIN public.game_profiles s ON s.id = l.sender_id
        JOIN public.game_profiles r ON r.id = l.receiver_id
       WHERE (k IS NULL OR (k = 'transfer' AND l.kind = 'transfer') OR (k = 'letter' AND l.kind <> 'transfer'))
         AND (q = '' OR strpos(lower(s.nickname), q) > 0 OR strpos(lower(r.nickname), q) > 0
              OR strpos(lower(l.body), q) > 0)
       ORDER BY l.created_at DESC, l.id DESC
       LIMIT lim
    ) x;

  RETURN jsonb_build_object('ok', true, 'kind', k, 'filter', q, 'entries', v_entries,
    'total', v_total, 'limit', lim, 'has_more', jsonb_array_length(v_entries) < v_total);
END $$;
REVOKE ALL ON FUNCTION public.gemu_teacher_letters_list(text, text, text, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.gemu_teacher_letters_list(text, text, text, integer) TO anon, authenticated;

NOTIFY pgrst, 'reload schema';
COMMIT;
