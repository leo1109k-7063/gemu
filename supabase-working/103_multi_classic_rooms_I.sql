-- 게임놀이터 103 / 원카드 · 퐁(PONG) 멀티플레이 공용 방 · RPC
-- 선행: 53·54·74(은행 세션 토큰 _gemu_bank_user) · 100(game_avatar_looks)
--  · public.game_multi_classic_rooms : 원카드(onecard) · 퐁(pong) 공용 멀티 방
--      id uuid PK · code text UNIQUE(6자리) · game('onecard','pong') · host_id uuid · status('waiting','playing','finished')
--      max_players int(2~6) · players jsonb(좌석·닉네임·아바타·준비·점수·손패 수)
--      public_state jsonb(바닥 카드·문양·방향·누적 공격·턴·승자·퐁 점수) · secret_state jsonb(원카드 덱·손패 — 타인 비노출)
--      created_at · updated_at
--  · RLS ON · PUBLIC, anon, authenticated 직접 접근 회수
--  · RPC (SECURITY DEFINER · 은행 세션 토큰 p_token)
--      gemu_mcl_list_rooms(p_token, p_game)                               공개 대기방 목록
--      gemu_mcl_create_room(p_token, p_game, p_max_players DEFAULT 4)      방 생성(퐁은 2인 고정)
--      gemu_mcl_join_room(p_token, p_code)                                 방 코드 참가
--      gemu_mcl_quick_match(p_token, p_game)                               빠른 매칭
--      gemu_mcl_leave_room(p_token, p_room_id)                             나가기
--      gemu_mcl_state(p_token, p_room_id)                                  방 상태(원카드는 본인 손패만 · 타인은 장수만)
--      gemu_mcl_onecard_action(p_token, p_room_id, p_action, p_payload)    start · play · draw · call_onecard · next_round
--      gemu_mcl_pong_finish(p_token, p_room_id, p_host_score, p_guest_score, p_winner_id)  7점 선승 결과 기록(중복 방지)
--      gemu_mcl_pong_rematch(p_token, p_room_id)                           퐁 재경기(점수 초기화 · playing)
--  · 기존 표·함수는 건드리지 않는다. 재실행 안전.
BEGIN;
SELECT pg_advisory_xact_lock(691210,1);

/* ---------- 0. 선행 확인 ---------- */
DO $$ BEGIN
  IF to_regprocedure('public._gemu_bank_user(text)') IS NULL THEN
    RAISE EXCEPTION '53·74번 은행/토큰 SQL 먼저 실행';
  END IF;
  IF to_regclass('public.game_profiles') IS NULL THEN
    RAISE EXCEPTION 'game_profiles 표가 없습니다';
  END IF;
END $$;

/* ---------- 1. 공용 멀티 방 표 ---------- */
CREATE TABLE IF NOT EXISTS public.game_multi_classic_rooms (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE CHECK (code ~ '^[A-Z0-9]{6}$'),
  game text NOT NULL CHECK (game IN ('onecard','pong')),
  host_id uuid NOT NULL REFERENCES public.game_profiles(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'waiting' CHECK (status IN ('waiting','playing','finished')),
  max_players integer NOT NULL DEFAULT 4 CHECK (max_players BETWEEN 2 AND 6),
  players jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(players) = 'array'),
  public_state jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(public_state) = 'object'),
  secret_state jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(secret_state) = 'object'),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS game_multi_classic_rooms_game_status_idx
  ON public.game_multi_classic_rooms(game, status, created_at);
CREATE INDEX IF NOT EXISTS game_multi_classic_rooms_status_updated_idx
  ON public.game_multi_classic_rooms(status, updated_at DESC);

ALTER TABLE public.game_multi_classic_rooms ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.game_multi_classic_rooms FROM PUBLIC, anon, authenticated;

/* ---------- 2. 내부 헬퍼 ---------- */

-- 방 players 배열에서 사용자 위치(0-based) — 없으면 -1
CREATE OR REPLACE FUNCTION public._gemu_mcl_member_index(p_players jsonb, p_uid uuid)
RETURNS integer LANGUAGE sql IMMUTABLE SET search_path=pg_catalog,public AS $$
  SELECT coalesce((
    SELECT (t.ord - 1)::integer
      FROM jsonb_array_elements(coalesce(p_players, '[]'::jsonb)) WITH ORDINALITY t(e, ord)
     WHERE t.e->>'id' = p_uid::text
     LIMIT 1
  ), -1);
$$;
REVOKE ALL ON FUNCTION public._gemu_mcl_member_index(jsonb, uuid) FROM PUBLIC, anon, authenticated;

-- 좌석(seat) 재번호 + 첫 자리를 호스트로
CREATE OR REPLACE FUNCTION public._gemu_mcl_reindex(p_players jsonb)
RETURNS jsonb LANGUAGE sql IMMUTABLE SET search_path=pg_catalog,public AS $$
  SELECT coalesce(jsonb_agg(
      jsonb_set(
        jsonb_set(t.e, '{seat}', to_jsonb((t.ord - 1)::integer), true),
        '{is_host}', to_jsonb(t.ord = 1), true
      ) ORDER BY t.ord
    ), '[]'::jsonb)
    FROM jsonb_array_elements(coalesce(p_players, '[]'::jsonb)) WITH ORDINALITY t(e, ord);
$$;
REVOKE ALL ON FUNCTION public._gemu_mcl_reindex(jsonb) FROM PUBLIC, anon, authenticated;

-- 방 참가자 기본 프로필(닉네임·아바타) — 랭킹과 같은 game_avatar_looks
CREATE OR REPLACE FUNCTION public._gemu_mcl_profile(p_uid uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public AS $$
  SELECT jsonb_build_object(
    'id', p.id,
    'nickname', p.nickname,
    'avatar', CASE WHEN to_regclass('public.game_avatar_looks') IS NOT NULL
                   THEN coalesce((SELECT l.avatar FROM public.game_avatar_looks l WHERE l.profile_id = p.id), '{}'::jsonb)
                   ELSE '{}'::jsonb END
  )
  FROM public.game_profiles p
  WHERE p.id = p_uid;
$$;
REVOKE ALL ON FUNCTION public._gemu_mcl_profile(uuid) FROM PUBLIC, anon, authenticated;

-- 6자리 방 코드(혼동 문자 0/O/1/I 제외)
CREATE OR REPLACE FUNCTION public._gemu_mcl_new_code()
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE
  v_chars text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_code text;
  i int; j int;
BEGIN
  FOR j IN 1..50 LOOP
    v_code := '';
    FOR i IN 1..6 LOOP
      v_code := v_code || substr(v_chars, 1 + floor(random() * length(v_chars))::int, 1);
    END LOOP;
    IF NOT EXISTS (SELECT 1 FROM public.game_multi_classic_rooms WHERE code = v_code) THEN
      RETURN v_code;
    END IF;
  END LOOP;
  RAISE EXCEPTION 'MCL_ROOM_CODE_FAILED';
END $$;
REVOKE ALL ON FUNCTION public._gemu_mcl_new_code() FROM PUBLIC, anon, authenticated;

-- 다른 대기방에서 사용자 빼기(호스트가 나가면 다음 사람이 호스트 · 빈 방은 삭제)
CREATE OR REPLACE FUNCTION public._gemu_mcl_detach_waiting(p_uid uuid, p_keep uuid DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE
  r public.game_multi_classic_rooms%ROWTYPE;
  v_idx int; v_players jsonb;
BEGIN
  FOR r IN
    SELECT * FROM public.game_multi_classic_rooms
     WHERE status = 'waiting' AND (p_keep IS NULL OR id <> p_keep)
     FOR UPDATE
  LOOP
    v_idx := public._gemu_mcl_member_index(r.players, p_uid);
    CONTINUE WHEN v_idx < 0;
    v_players := r.players - v_idx;
    IF jsonb_array_length(v_players) = 0 THEN
      DELETE FROM public.game_multi_classic_rooms WHERE id = r.id;
    ELSE
      v_players := public._gemu_mcl_reindex(v_players);
      UPDATE public.game_multi_classic_rooms
         SET players = v_players,
             host_id = (v_players->0->>'id')::uuid,
             updated_at = now()
       WHERE id = r.id;
    END IF;
  END LOOP;
END $$;
REVOKE ALL ON FUNCTION public._gemu_mcl_detach_waiting(uuid, uuid) FROM PUBLIC, anon, authenticated;

-- 카드 한 장 내기 가능 여부(onecard.js isPlayable 과 같은 규칙)
CREATE OR REPLACE FUNCTION public._gemu_mcl_is_playable(p_card jsonb, p_top jsonb, p_current_color text)
RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path=pg_catalog,public AS $$
  SELECT CASE
    WHEN p_card IS NULL OR jsonb_typeof(p_card) <> 'object' OR p_card = '{}'::jsonb THEN false
    WHEN p_top IS NULL OR jsonb_typeof(p_top) <> 'object' THEN true
    WHEN p_card->>'kind' IN ('joker','wild') THEN true
    WHEN p_card->>'color' = p_current_color THEN true
    WHEN p_card->>'kind' = 'joker' THEN false
    ELSE (p_card->>'value')::int = (p_top->>'value')::int
  END;
$$;
REVOKE ALL ON FUNCTION public._gemu_mcl_is_playable(jsonb, jsonb, text) FROM PUBLIC, anon, authenticated;

-- 카드 뽑기(덱이 비면 버린 카드 더미[맨 위 1장 제외]를 섞어 덱으로) — secret_state 반환
CREATE OR REPLACE FUNCTION public._gemu_mcl_onecard_draw_one(p_secret jsonb, p_uid text, p_count integer)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE
  v_deck jsonb := coalesce(p_secret->'deck', '[]'::jsonb);
  v_discard jsonb := coalesce(p_secret->'discard', '[]'::jsonb);
  v_hands jsonb := coalesce(p_secret->'hands', '{}'::jsonb);
  v_hand jsonb := coalesce(v_hands->p_uid, '[]'::jsonb);
  v_top jsonb; v_pool jsonb; v_card jsonb;
  i int;
BEGIN
  FOR i IN 1..coalesce(p_count, 0) LOOP
    IF jsonb_array_length(v_deck) = 0 THEN
      IF jsonb_array_length(v_discard) <= 1 THEN
        EXIT;
      END IF;
      v_top := v_discard -> (jsonb_array_length(v_discard) - 1);
      SELECT coalesce(jsonb_agg(t.e ORDER BY random()), '[]'::jsonb) INTO v_pool
        FROM jsonb_array_elements(v_discard) WITH ORDINALITY t(e, ord)
       WHERE t.ord < jsonb_array_length(v_discard);
      v_deck := v_pool;
      v_discard := jsonb_build_array(v_top);
    END IF;
    IF jsonb_array_length(v_deck) = 0 THEN
      EXIT;
    END IF;
    v_card := v_deck -> 0;
    v_deck := v_deck - 0;
    v_hand := v_hand || v_card;
  END LOOP;
  v_hands := v_hands || jsonb_build_object(p_uid, v_hand);
  RETURN p_secret || jsonb_build_object('deck', v_deck, 'discard', v_discard, 'hands', v_hands);
END $$;
REVOKE ALL ON FUNCTION public._gemu_mcl_onecard_draw_one(jsonb, text, integer) FROM PUBLIC, anon, authenticated;

-- 새 원카드 판: 덱 구성·섞기·5장 배분·첫 숫자 카드 공개 (players·public_state·secret_state 반환)
CREATE OR REPLACE FUNCTION public._gemu_mcl_onecard_new_round(p_players jsonb, p_round integer)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE
  v_deck jsonb := '[]'::jsonb;
  v_seq int := 0;
  v_color text; v_n text;
  v_hands jsonb := '{}'::jsonb;
  v_declared jsonb := '{}'::jsonb;
  v_players2 jsonb := '[]'::jsonb;
  v_pid text; v_card jsonb; v_hand jsonb;
  v_first jsonb := NULL;
  v_found boolean := false;
  v_count int := jsonb_array_length(p_players);
  i int; c int; k int;
BEGIN
  FOREACH v_color IN ARRAY ARRAY['red','yellow','green','blue'] LOOP
    FOREACH v_n IN ARRAY ARRAY['1','3','4','5','6','8','9'] LOOP
      v_deck := v_deck || jsonb_build_object('id', 'c'||v_seq::text, 'color', v_color, 'kind', 'num', 'label', v_n, 'value', v_n::int);
      v_seq := v_seq + 1;
    END LOOP;
    v_deck := v_deck || jsonb_build_object('id', 'c'||v_seq::text, 'color', v_color, 'kind', 'attack2', 'label', '2', 'value', 2); v_seq := v_seq + 1;
    v_deck := v_deck || jsonb_build_object('id', 'c'||v_seq::text, 'color', v_color, 'kind', 'attack3', 'label', 'A', 'value', 11); v_seq := v_seq + 1;
    v_deck := v_deck || jsonb_build_object('id', 'c'||v_seq::text, 'color', v_color, 'kind', 'skip', 'label', 'J', 'value', 12); v_seq := v_seq + 1;
    v_deck := v_deck || jsonb_build_object('id', 'c'||v_seq::text, 'color', v_color, 'kind', 'reverse', 'label', 'Q', 'value', 13); v_seq := v_seq + 1;
    v_deck := v_deck || jsonb_build_object('id', 'c'||v_seq::text, 'color', v_color, 'kind', 'wild', 'label', '7', 'value', 7); v_seq := v_seq + 1;
  END LOOP;
  FOR i IN 0..3 LOOP
    v_deck := v_deck || jsonb_build_object('id', 'j'||i::text, 'color', 'black', 'kind', 'joker', 'label', '★', 'value', 100);
  END LOOP;
  -- 섞기
  SELECT coalesce(jsonb_agg(t.e ORDER BY random()), '[]'::jsonb) INTO v_deck FROM jsonb_array_elements(v_deck) t(e);

  FOR i IN 0..(v_count-1) LOOP
    v_declared := v_declared || jsonb_build_object(p_players->i->>'id', true);
  END LOOP;
  -- 5장씩 나눠 주기 (덱 맨 앞이 뽑을 카드)
  FOR c IN 1..5 LOOP
    FOR i IN 0..(v_count-1) LOOP
      v_pid := p_players->i->>'id';
      v_card := v_deck -> 0;
      v_deck := v_deck - 0;
      v_hand := coalesce(v_hands->v_pid, '[]'::jsonb) || v_card;
      v_hands := v_hands || jsonb_build_object(v_pid, v_hand);
    END LOOP;
  END LOOP;
  -- 처음 버리는 카드는 숫자 카드로 고정
  FOR i IN 0..(jsonb_array_length(v_deck)-1) LOOP
    IF (v_deck->i->>'kind') = 'num' THEN
      v_first := v_deck->i;
      v_deck := v_deck - i;
      v_found := true;
      EXIT;
    END IF;
  END LOOP;
  IF NOT v_found THEN
    v_first := v_deck->0;
    v_deck := v_deck - 0;
  END IF;

  FOR i IN 0..(v_count-1) LOOP
    v_pid := p_players->i->>'id';
    v_players2 := v_players2 || (jsonb_set(p_players->i, '{left}', 'false'::jsonb, true) || jsonb_build_object(
      'seat', i,
      'hand_count', jsonb_array_length(coalesce(v_hands->v_pid, '[]'::jsonb))
    ));
  END LOOP;

  RETURN jsonb_build_object(
    'players', v_players2,
    'public_state', jsonb_build_object(
      'round', coalesce(p_round, 1),
      'turn', 0,
      'direction', 1,
      'current_color', v_first->>'color',
      'top_card', v_first,
      'pending_draw', 0,
      'deck_count', jsonb_array_length(v_deck),
      'declared', v_declared,
      'drawn_by', NULL,
      'winner_id', NULL,
      'winner_seat', NULL,
      'last_event', jsonb_build_object('type', 'deal', 'text', format('%s차 판을 시작했어요. 내 차례부터!', coalesce(p_round,1))),
      'log', jsonb_build_array(format('%s차 판을 시작했어요.', coalesce(p_round,1)))
    ),
    'secret_state', jsonb_build_object(
      'deck', v_deck,
      'discard', jsonb_build_array(v_first),
      'hands', v_hands
    )
  );
END $$;
REVOKE ALL ON FUNCTION public._gemu_mcl_onecard_new_round(jsonb, integer) FROM PUBLIC, anon, authenticated;

-- 액션 로그에 최근 8줄만 유지
CREATE OR REPLACE FUNCTION public._gemu_mcl_push_log(p_pub jsonb, p_line text)
RETURNS jsonb LANGUAGE plpgsql IMMUTABLE SET search_path=pg_catalog,public AS $$
DECLARE
  v_log jsonb := coalesce(p_pub->'log', '[]'::jsonb) || jsonb_build_array(p_line);
  v_len int;
BEGIN
  v_len := jsonb_array_length(v_log);
  IF v_len > 8 THEN
    SELECT coalesce(jsonb_agg(t.e ORDER BY t.ord), '[]'::jsonb) INTO v_log
      FROM jsonb_array_elements(v_log) WITH ORDINALITY t(e, ord)
     WHERE t.ord > v_len - 8;
  END IF;
  RETURN jsonb_set(p_pub, '{log}', v_log, true);
END $$;
REVOKE ALL ON FUNCTION public._gemu_mcl_push_log(jsonb, text) FROM PUBLIC, anon, authenticated;

-- 방 상태 → 호출자용 뷰. 원카드는 본인 손패만(타인 손패·덱·secret_state 절대 비노출)
CREATE OR REPLACE FUNCTION public._gemu_mcl_view(p_room public.game_multi_classic_rooms, p_uid uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE
  v_idx int := public._gemu_mcl_member_index(p_room.players, p_uid);
  v_players jsonb;
  v_secret jsonb := coalesce(p_room.secret_state, '{}'::jsonb);
  v_pub jsonb := coalesce(p_room.public_state, '{}'::jsonb);
  v_hand jsonb := '[]'::jsonb;
  v_me jsonb := '{}'::jsonb;
  v_out jsonb;
BEGIN
  SELECT coalesce(jsonb_agg(jsonb_build_object(
      'id', e->>'id',
      'nickname', coalesce(e->>'nickname', ''),
      'avatar', coalesce(e->'avatar', '{}'::jsonb),
      'seat', coalesce((e->>'seat')::int, (t.ord - 1)::int),
      'ready', coalesce((e->>'ready')::boolean, true),
      'score', coalesce((e->>'score')::int, 0),
      'hand_count', CASE
        WHEN p_room.game = 'onecard' AND p_room.status <> 'waiting'
        THEN coalesce(jsonb_array_length(v_secret#>ARRAY['hands', e->>'id']), 0)
        ELSE coalesce((e->>'hand_count')::int, 0) END,
      'is_host', coalesce((e->>'is_host')::boolean, false),
      'is_me', (e->>'id') = p_uid::text,
      'left', coalesce((e->>'left')::boolean, false)
    ) ORDER BY coalesce((e->>'seat')::int, (t.ord - 1)::int)), '[]'::jsonb) INTO v_players
    FROM jsonb_array_elements(p_room.players) WITH ORDINALITY t(e, ord);

  IF v_idx >= 0 THEN
    v_me := v_players -> v_idx;
  END IF;

  v_out := jsonb_build_object(
    'ok', true,
    'id', p_room.id,
    'code', p_room.code,
    'game', p_room.game,
    'status', p_room.status,
    'host_id', p_room.host_id,
    'is_host', p_room.host_id = p_uid,
    'max_players', p_room.max_players,
    'you', jsonb_build_object(
      'id', p_uid,
      'seat', v_idx,
      'nickname', coalesce(v_me->>'nickname', ''),
      'is_host', p_room.host_id = p_uid
    ),
    'players', v_players,
    'public_state', v_pub,
    'updated_at', p_room.updated_at,
    'created_at', p_room.created_at
  );

  IF p_room.game = 'onecard' THEN
    IF v_idx >= 0 AND p_room.status <> 'waiting' THEN
      v_hand := coalesce(v_secret#>ARRAY['hands', p_uid::text], '[]'::jsonb);
    END IF;
    v_out := v_out || jsonb_build_object(
      'hand', v_hand,
      'deck_count', coalesce((v_pub->>'deck_count')::int, 0)
    );
  END IF;
  RETURN v_out;
END $$;
REVOKE ALL ON FUNCTION public._gemu_mcl_view(public.game_multi_classic_rooms, uuid) FROM PUBLIC, anon, authenticated;

/* ---------- 3. 공용 RPC ---------- */

-- 3-1. 공개 대기방 목록
CREATE OR REPLACE FUNCTION public.gemu_mcl_list_rooms(p_token text, p_game text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE
  u uuid := public._gemu_bank_user(p_token);
  v_game text := lower(coalesce(p_game, ''));
  v_rooms jsonb;
BEGIN
  IF v_game NOT IN ('onecard','pong') THEN RAISE EXCEPTION 'MCL_BAD_GAME'; END IF;
  SELECT coalesce(jsonb_agg(jsonb_build_object(
      'id', r.id,
      'code', r.code,
      'game', r.game,
      'host_nickname', coalesce(r.players->0->>'nickname', ''),
      'players_count', jsonb_array_length(r.players),
      'max_players', r.max_players,
      'created_at', r.created_at,
      'updated_at', r.updated_at,
      'joined', public._gemu_mcl_member_index(r.players, u) >= 0
    ) ORDER BY r.created_at DESC), '[]'::jsonb) INTO v_rooms
    FROM (
      SELECT * FROM public.game_multi_classic_rooms
       WHERE game = v_game AND status = 'waiting'
       ORDER BY created_at DESC
       LIMIT 30
    ) r;
  RETURN jsonb_build_object('ok', true, 'game', v_game, 'rooms', v_rooms);
END $$;
REVOKE ALL ON FUNCTION public.gemu_mcl_list_rooms(text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.gemu_mcl_list_rooms(text, text) TO anon, authenticated;

-- 3-2. 방 생성
CREATE OR REPLACE FUNCTION public.gemu_mcl_create_room(p_token text, p_game text, p_max_players integer DEFAULT 4)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE
  u uuid := public._gemu_bank_user(p_token);
  v_game text := lower(coalesce(p_game, ''));
  v_max int;
  v_code text;
  v_prof jsonb;
  v_players jsonb;
  v_pub jsonb;
  v_room public.game_multi_classic_rooms%ROWTYPE;
BEGIN
  IF v_game NOT IN ('onecard','pong') THEN RAISE EXCEPTION 'MCL_BAD_GAME'; END IF;
  IF v_game = 'pong' THEN
    v_max := 2;
  ELSE
    IF p_max_players IS NOT NULL AND (p_max_players < 2 OR p_max_players > 6) THEN RAISE EXCEPTION 'MCL_BAD_MAX'; END IF;
    v_max := coalesce(p_max_players, 4);
  END IF;
  PERFORM public._gemu_mcl_detach_waiting(u, NULL);
  v_prof := public._gemu_mcl_profile(u);
  IF v_prof IS NULL THEN RAISE EXCEPTION 'BANK_AUTH_REQUIRED'; END IF;
  v_code := public._gemu_mcl_new_code();
  v_players := jsonb_build_array(v_prof || jsonb_build_object(
    'seat', 0, 'ready', true, 'score', 0, 'hand_count', 0, 'is_host', true, 'left', false, 'joined_at', now()
  ));
  v_pub := jsonb_build_object(
    'round', 0,
    'last_event', jsonb_build_object('type', 'waiting', 'text', '상대를 기다리는 중이에요.'),
    'log', '[]'::jsonb
  );
  IF v_game = 'pong' THEN
    v_pub := v_pub || jsonb_build_object('pong', jsonb_build_object('host_score', 0, 'guest_score', 0, 'round', 0));
  END IF;
  INSERT INTO public.game_multi_classic_rooms(code, game, host_id, status, max_players, players, public_state)
  VALUES (v_code, v_game, u, 'waiting', v_max, v_players, v_pub)
  RETURNING * INTO v_room;
  RETURN public._gemu_mcl_view(v_room, u);
END $$;
REVOKE ALL ON FUNCTION public.gemu_mcl_create_room(text, text, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.gemu_mcl_create_room(text, text, integer) TO anon, authenticated;

-- 3-3. 방 코드 참가
CREATE OR REPLACE FUNCTION public.gemu_mcl_join_room(p_token text, p_code text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE
  u uuid := public._gemu_bank_user(p_token);
  v_code text := upper(btrim(coalesce(p_code, '')));
  r public.game_multi_classic_rooms%ROWTYPE;
  v_idx int;
  v_prof jsonb;
  v_players jsonb;
  v_pub jsonb;
  v_status text;
  v_round int;
BEGIN
  IF v_code !~ '^[A-Z0-9]{6}$' THEN RAISE EXCEPTION 'MCL_BAD_CODE'; END IF;
  SELECT * INTO r FROM public.game_multi_classic_rooms WHERE code = v_code FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'MCL_ROOM_NOT_FOUND'; END IF;
  v_idx := public._gemu_mcl_member_index(r.players, u);
  IF v_idx >= 0 THEN
    RETURN public._gemu_mcl_view(r, u);
  END IF;
  IF r.status <> 'waiting' THEN RAISE EXCEPTION 'MCL_ROOM_CLOSED'; END IF;
  IF jsonb_array_length(r.players) >= r.max_players THEN RAISE EXCEPTION 'MCL_ROOM_FULL'; END IF;
  PERFORM public._gemu_mcl_detach_waiting(u, r.id);
  v_prof := public._gemu_mcl_profile(u);
  IF v_prof IS NULL THEN RAISE EXCEPTION 'BANK_AUTH_REQUIRED'; END IF;
  v_players := r.players || jsonb_build_array(v_prof || jsonb_build_object(
    'seat', jsonb_array_length(r.players), 'ready', true, 'score', 0, 'hand_count', 0,
    'is_host', false, 'left', false, 'joined_at', now()
  ));
  v_status := r.status;
  v_pub := coalesce(r.public_state, '{}'::jsonb);
  IF r.game = 'pong' AND jsonb_array_length(v_players) >= r.max_players THEN
    v_status := 'playing';
    v_round := coalesce((v_pub#>>'{pong,round}')::int, 0) + 1;
    SELECT coalesce(jsonb_agg(jsonb_set(t.e, '{score}', '0'::jsonb, true) || jsonb_build_object('hand_count', 0) ORDER BY (t.e->>'seat')::int), '[]'::jsonb)
      INTO v_players FROM jsonb_array_elements(v_players) t(e);
    v_pub := v_pub || jsonb_build_object(
      'pong', jsonb_build_object('host_score', 0, 'guest_score', 0, 'round', v_round, 'started_at', now()),
      'winner_id', NULL,
      'last_event', jsonb_build_object('type', 'start', 'text', '상대가 입장했어요. 7점 선승 경기 시작!', 'round', v_round)
    );
  END IF;
  UPDATE public.game_multi_classic_rooms
     SET players = v_players, status = v_status, public_state = v_pub, updated_at = now()
   WHERE id = r.id;
  SELECT * INTO r FROM public.game_multi_classic_rooms WHERE id = r.id;
  RETURN public._gemu_mcl_view(r, u);
END $$;
REVOKE ALL ON FUNCTION public.gemu_mcl_join_room(text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.gemu_mcl_join_room(text, text) TO anon, authenticated;

-- 3-4. 빠른 매칭(대기방 있으면 참가, 없으면 생성)
CREATE OR REPLACE FUNCTION public.gemu_mcl_quick_match(p_token text, p_game text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE
  u uuid := public._gemu_bank_user(p_token);
  v_game text := lower(coalesce(p_game, ''));
  v_room_id uuid;
  v_code text;
BEGIN
  IF v_game NOT IN ('onecard','pong') THEN RAISE EXCEPTION 'MCL_BAD_GAME'; END IF;
  SELECT r.id, r.code INTO v_room_id, v_code
    FROM public.game_multi_classic_rooms r
   WHERE r.game = v_game
     AND r.status = 'waiting'
     AND jsonb_array_length(r.players) < r.max_players
     AND public._gemu_mcl_member_index(r.players, u) < 0
   ORDER BY r.created_at ASC
   LIMIT 1
   FOR UPDATE;
  IF v_room_id IS NOT NULL THEN
    RETURN public.gemu_mcl_join_room(p_token, v_code);
  END IF;
  RETURN public.gemu_mcl_create_room(p_token, v_game, CASE WHEN v_game = 'onecard' THEN 4 ELSE 2 END);
END $$;
REVOKE ALL ON FUNCTION public.gemu_mcl_quick_match(text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.gemu_mcl_quick_match(text, text) TO anon, authenticated;

-- 3-5. 나가기
CREATE OR REPLACE FUNCTION public.gemu_mcl_leave_room(p_token text, p_room_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE
  u uuid := public._gemu_bank_user(p_token);
  r public.game_multi_classic_rooms%ROWTYPE;
  v_idx int;
  v_players jsonb;
  v_pub jsonb;
  v_rem jsonb;
  v_rem_id uuid;
  v_rem_seat int;
  v_nick text;
BEGIN
  SELECT * INTO r FROM public.game_multi_classic_rooms WHERE id = p_room_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'MCL_ROOM_NOT_FOUND'; END IF;
  v_idx := public._gemu_mcl_member_index(r.players, u);
  IF v_idx < 0 THEN RAISE EXCEPTION 'MCL_NOT_IN_ROOM'; END IF;
  v_nick := coalesce(r.players->v_idx->>'nickname', '플레이어');

  IF r.status = 'playing' THEN
    -- 진행 중 나가면 기권 — 남은 사람 중 첫 번째(호스트 우선) 승리 처리
    v_players := jsonb_set(r.players, ARRAY[v_idx::text, 'left'], 'true'::jsonb, true);
    v_players := jsonb_set(v_players, ARRAY[v_idx::text, 'hand_count'], '0'::jsonb, true);
    SELECT t.e INTO v_rem FROM jsonb_array_elements(v_players) WITH ORDINALITY t(e, ord)
     WHERE (t.e->>'id') <> u::text AND coalesce((t.e->>'left')::boolean, false) = false
     ORDER BY t.ord LIMIT 1;
    v_pub := coalesce(r.public_state, '{}'::jsonb);
    IF v_rem IS NOT NULL THEN
      v_rem_id := (v_rem->>'id')::uuid;
      v_rem_seat := (v_rem->>'seat')::int;
      v_pub := v_pub || jsonb_build_object(
        'winner_id', v_rem_id,
        'winner_seat', v_rem_seat,
        'pending_draw', 0,
        'last_event', jsonb_build_object('type', 'forfeit', 'text', format('%s님이 나가서 경기가 끝났어요.', v_nick))
      );
      v_pub := public._gemu_mcl_push_log(v_pub, format('%s님이 기권했어요.', v_nick));
    ELSE
      v_pub := v_pub || jsonb_build_object(
        'winner_id', NULL,
        'winner_seat', NULL,
        'last_event', jsonb_build_object('type', 'forfeit', 'text', format('%s님이 나가서 경기가 끝났어요.', v_nick))
      );
    END IF;
    UPDATE public.game_multi_classic_rooms
       SET status = 'finished', players = v_players, public_state = v_pub, updated_at = now()
     WHERE id = r.id;
    RETURN jsonb_build_object('ok', true, 'left', true, 'forfeit', true);
  END IF;

  v_players := r.players - v_idx;
  IF jsonb_array_length(v_players) = 0 THEN
    DELETE FROM public.game_multi_classic_rooms WHERE id = r.id;
    RETURN jsonb_build_object('ok', true, 'left', true, 'deleted', true);
  END IF;
  v_players := public._gemu_mcl_reindex(v_players);
  UPDATE public.game_multi_classic_rooms
     SET players = v_players,
         host_id = (v_players->0->>'id')::uuid,
         updated_at = now()
   WHERE id = r.id;
  RETURN jsonb_build_object('ok', true, 'left', true);
END $$;
REVOKE ALL ON FUNCTION public.gemu_mcl_leave_room(text, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.gemu_mcl_leave_room(text, uuid) TO anon, authenticated;

-- 3-6. 방 상태 조회 (원카드는 본인 손패만 · 타인은 카드 장수만)
CREATE OR REPLACE FUNCTION public.gemu_mcl_state(p_token text, p_room_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE
  u uuid := public._gemu_bank_user(p_token);
  r public.game_multi_classic_rooms%ROWTYPE;
BEGIN
  IF p_room_id IS NULL THEN RAISE EXCEPTION 'MCL_ROOM_NOT_FOUND'; END IF;
  SELECT * INTO r FROM public.game_multi_classic_rooms WHERE id = p_room_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'MCL_ROOM_NOT_FOUND'; END IF;
  IF public._gemu_mcl_member_index(r.players, u) < 0 THEN RAISE EXCEPTION 'MCL_NOT_IN_ROOM'; END IF;
  RETURN public._gemu_mcl_view(r, u);
END $$;
REVOKE ALL ON FUNCTION public.gemu_mcl_state(text, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.gemu_mcl_state(text, uuid) TO anon, authenticated;

/* ---------- 4. 원카드 액션 (서버 검증) ---------- */
CREATE OR REPLACE FUNCTION public.gemu_mcl_onecard_action(p_token text, p_room_id uuid, p_action text, p_payload jsonb DEFAULT '{}'::jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE
  u uuid := public._gemu_bank_user(p_token);
  r public.game_multi_classic_rooms%ROWTYPE;
  v_action text := lower(coalesce(p_action, ''));
  v_payload jsonb := coalesce(p_payload, '{}'::jsonb);
  v_pid text := u::text;
  v_nick text;
  v_idx int; v_seat int; v_n int;
  v_players jsonb; v_pub jsonb; v_sec jsonb;
  v_hands jsonb; v_hand jsonb; v_declared jsonb;
  v_card jsonb; v_top jsonb; v_drawn_card jsonb;
  v_idx_card int; v_i int;
  v_kind text; v_color text; v_dir int; v_turn int; v_newturn int; v_base int;
  v_amount int; v_draw int; v_round int;
  v_win boolean := false; v_penalty boolean := false; v_drawn_playable boolean := false;
  v_newsec jsonb; v_event jsonb; v_text text; v_log jsonb;
  v_handlen int;
BEGIN
  IF v_action NOT IN ('start','play','draw','call_onecard','next_round') THEN RAISE EXCEPTION 'MCL_BAD_ACTION'; END IF;
  SELECT * INTO r FROM public.game_multi_classic_rooms WHERE id = p_room_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'MCL_ROOM_NOT_FOUND'; END IF;
  IF r.game <> 'onecard' THEN RAISE EXCEPTION 'MCL_WRONG_GAME'; END IF;
  v_idx := public._gemu_mcl_member_index(r.players, u);
  IF v_idx < 0 THEN RAISE EXCEPTION 'MCL_NOT_IN_ROOM'; END IF;
  v_players := r.players;
  v_pub := coalesce(r.public_state, '{}'::jsonb);
  v_sec := coalesce(r.secret_state, '{}'::jsonb);
  v_nick := coalesce(v_players->v_idx->>'nickname', '플레이어');
  v_n := jsonb_array_length(v_players);

  /* ---- start / next_round ---- */
  IF v_action IN ('start', 'next_round') THEN
    IF r.host_id <> u THEN RAISE EXCEPTION 'MCL_HOST_ONLY'; END IF;
    IF v_action = 'next_round' AND r.status <> 'finished' THEN RAISE EXCEPTION 'MCL_NOT_FINISHED'; END IF;
    IF v_action = 'start' AND r.status = 'playing' THEN RAISE EXCEPTION 'MCL_ALREADY_PLAYING'; END IF;
    IF v_action = 'start' AND r.status = 'finished' THEN RAISE EXCEPTION 'MCL_USE_NEXT_ROUND'; END IF;
    SELECT coalesce(jsonb_agg(t.e ORDER BY (t.e->>'seat')::int), '[]'::jsonb) INTO v_players
      FROM jsonb_array_elements(v_players) t(e)
     WHERE coalesce((t.e->>'left')::boolean, false) = false;
    v_players := public._gemu_mcl_reindex(v_players);
    v_n := jsonb_array_length(v_players);
    IF v_n < 2 THEN RAISE EXCEPTION 'MCL_NEED_PLAYERS'; END IF;
    v_round := coalesce((v_pub->>'round')::int, 0) + 1;
    v_newsec := public._gemu_mcl_onecard_new_round(v_players, v_round);
    v_players := v_newsec->'players';
    v_pub := v_newsec->'public_state';
    v_sec := v_newsec->'secret_state';
    UPDATE public.game_multi_classic_rooms
       SET status = 'playing',
           host_id = (v_players->0->>'id')::uuid,
           players = v_players, public_state = v_pub, secret_state = v_sec, updated_at = now()
     WHERE id = r.id;
    SELECT * INTO r FROM public.game_multi_classic_rooms WHERE id = r.id;
    RETURN public._gemu_mcl_view(r, u);
  END IF;

  IF r.status <> 'playing' THEN RAISE EXCEPTION 'MCL_NOT_PLAYING'; END IF;
  v_turn := coalesce((v_pub->>'turn')::int, 0);
  v_dir := coalesce((v_pub->>'direction')::int, 1);
  v_seat := coalesce((v_players->v_idx->>'seat')::int, v_idx);
  v_hands := coalesce(v_sec->'hands', '{}'::jsonb);
  v_declared := coalesce(v_pub->'declared', '{}'::jsonb);
  v_top := v_pub->'top_card';

  /* ---- call_onecard ---- */
  IF v_action = 'call_onecard' THEN
    v_hand := coalesce(v_hands->v_pid, '[]'::jsonb);
    IF jsonb_array_length(v_hand) <> 1 THEN RAISE EXCEPTION 'MCL_NOT_ONE_CARD'; END IF;
    IF coalesce((v_declared->>v_pid)::boolean, false) = true THEN
      RETURN public._gemu_mcl_view(r, u);
    END IF;
    v_declared := jsonb_set(v_declared, ARRAY[v_pid], 'true'::jsonb, true);
    v_pub := jsonb_set(v_pub, '{declared}', v_declared, true);
    v_text := format('%s: 원카드!', v_nick);
    v_pub := public._gemu_mcl_push_log(v_pub, v_text);
    v_pub := jsonb_set(v_pub, '{last_event}', jsonb_build_object('type', 'declare', 'actor_seat', v_seat, 'actor_id', v_pid, 'text', v_text), true);
    UPDATE public.game_multi_classic_rooms SET public_state = v_pub, updated_at = now() WHERE id = r.id;
    SELECT * INTO r FROM public.game_multi_classic_rooms WHERE id = r.id;
    RETURN public._gemu_mcl_view(r, u);
  END IF;

  /* ---- 내 차례 확인 ---- */
  IF v_turn <> v_seat THEN RAISE EXCEPTION 'MCL_NOT_YOUR_TURN'; END IF;

  /* ---- draw ---- */
  IF v_action = 'draw' THEN
    IF coalesce((v_pub->>'pending_draw')::int, 0) > 0 THEN
      v_draw := (v_pub->>'pending_draw')::int;
      v_sec := public._gemu_mcl_onecard_draw_one(v_sec, v_pid, v_draw);
      v_hand := v_sec->'hands'->v_pid;
      v_pub := jsonb_set(v_pub, '{pending_draw}', '0'::jsonb, true);
      v_pub := jsonb_set(v_pub, '{drawn_by}', 'null'::jsonb, true);
      v_text := format('%s님이 공격 %d장을 받았어요.', v_nick, v_draw);
      v_newturn := (v_turn + v_dir + v_n) % v_n;
      v_event := jsonb_build_object('type', 'draw', 'actor_seat', v_seat, 'actor_id', v_pid, 'count', v_draw, 'text', v_text);
    ELSIF (v_pub->>'drawn_by') = v_pid THEN
      -- 이미 한 장 뽑아서 낼 수 있는 상태 — 다시 받기 누르면 차례 넘김
      v_pub := jsonb_set(v_pub, '{drawn_by}', 'null'::jsonb, true);
      v_text := format('%s님이 차례를 넘겼어요.', v_nick);
      v_newturn := (v_turn + v_dir + v_n) % v_n;
      v_event := jsonb_build_object('type', 'pass', 'actor_seat', v_seat, 'actor_id', v_pid, 'text', v_text);
      v_hand := v_hands->v_pid;
    ELSE
      v_sec := public._gemu_mcl_onecard_draw_one(v_sec, v_pid, 1);
      v_hand := v_sec->'hands'->v_pid;
      v_handlen := jsonb_array_length(v_hand);
      IF v_handlen = 0 THEN RAISE EXCEPTION 'MCL_DECK_EMPTY'; END IF;
      v_drawn_card := v_hand->(v_handlen - 1);
      v_drawn_playable := public._gemu_mcl_is_playable(v_drawn_card, v_top, v_pub->>'current_color');
      IF v_drawn_playable THEN
        v_newturn := v_turn;
        v_pub := jsonb_set(v_pub, '{drawn_by}', to_jsonb(v_pid), true);
        v_text := format('%s님이 카드 한 장을 뽑았어요. 바로 낼 수 있어요!', v_nick);
      ELSE
        v_newturn := (v_turn + v_dir + v_n) % v_n;
        v_pub := jsonb_set(v_pub, '{drawn_by}', 'null'::jsonb, true);
        v_text := format('%s님이 카드 한 장을 뽑고 차례를 넘겼어요.', v_nick);
      END IF;
      v_event := jsonb_build_object('type', 'draw', 'actor_seat', v_seat, 'actor_id', v_pid, 'count', 1,
        'playable', v_drawn_playable, 'text', v_text);
    END IF;
    -- 뽑은 뒤 손패 장수에 따라 원카드 선언 상태 갱신
    IF jsonb_array_length(v_hand) > 1 THEN
      v_declared := jsonb_set(v_declared, ARRAY[v_pid], 'true'::jsonb, true);
    ELSIF jsonb_array_length(v_hand) = 1 THEN
      v_declared := jsonb_set(v_declared, ARRAY[v_pid], 'false'::jsonb, true);
    END IF;
    v_pub := jsonb_set(v_pub, '{declared}', v_declared, true);
    v_pub := jsonb_set(v_pub, '{turn}', to_jsonb(v_newturn), true);
    v_pub := jsonb_set(v_pub, '{deck_count}', to_jsonb(jsonb_array_length(coalesce(v_sec->'deck', '[]'::jsonb))), true);
    v_pub := jsonb_set(v_pub, '{last_event}', v_event, true);
    v_pub := public._gemu_mcl_push_log(v_pub, v_text);
    v_players := jsonb_set(v_players, ARRAY[v_idx::text, 'hand_count'], to_jsonb(jsonb_array_length(v_hand)), true);
    UPDATE public.game_multi_classic_rooms
       SET players = v_players, public_state = v_pub, secret_state = v_sec, updated_at = now()
     WHERE id = r.id;
    SELECT * INTO r FROM public.game_multi_classic_rooms WHERE id = r.id;
    RETURN public._gemu_mcl_view(r, u);
  END IF;

  /* ---- play ---- */
  IF v_action = 'play' THEN
    v_hand := coalesce(v_hands->v_pid, '[]'::jsonb);
    v_idx_card := -1;
    FOR v_i IN 0..(jsonb_array_length(v_hand) - 1) LOOP
      IF (v_hand->v_i->>'id') = coalesce(v_payload->>'card_id', '') THEN
        v_idx_card := v_i;
        EXIT;
      END IF;
    END LOOP;
    IF v_idx_card < 0 THEN RAISE EXCEPTION 'MCL_NO_SUCH_CARD'; END IF;
    v_card := v_hand->v_idx_card;
    v_kind := v_card->>'kind';
    v_color := lower(coalesce(v_payload->>'color', ''));

    -- 누적 공격 중에는 공격 카드로만 방어(누적) 가능
    IF coalesce((v_pub->>'pending_draw')::int, 0) > 0 THEN
      IF v_kind NOT IN ('attack2', 'attack3', 'joker') THEN RAISE EXCEPTION 'MCL_MUST_DEFEND'; END IF;
    ELSE
      IF NOT public._gemu_mcl_is_playable(v_card, v_top, v_pub->>'current_color') THEN
        RAISE EXCEPTION 'MCL_NOT_PLAYABLE';
      END IF;
    END IF;
    IF v_kind IN ('wild', 'joker') AND v_color NOT IN ('red', 'yellow', 'green', 'blue') THEN
      RAISE EXCEPTION 'MCL_NEED_COLOR';
    END IF;

    -- 손패에서 제거 → 버린 더미 맨 위로
    v_hand := v_hand - v_idx_card;
    v_hands := v_hands || jsonb_build_object(v_pid, v_hand);
    v_sec := v_sec || jsonb_build_object(
      'hands', v_hands,
      'discard', coalesce(v_sec->'discard', '[]'::jsonb) || v_card
    );
    v_pub := jsonb_set(v_pub, '{top_card}', v_card, true);
    v_pub := jsonb_set(v_pub, '{current_color}', to_jsonb(CASE WHEN v_kind IN ('wild', 'joker') THEN v_color ELSE v_card->>'color' END), true);

    v_amount := CASE v_kind WHEN 'attack2' THEN 2 WHEN 'attack3' THEN 3 WHEN 'joker' THEN 4 ELSE 0 END;
    IF v_amount > 0 THEN
      v_draw := coalesce((v_pub->>'pending_draw')::int, 0) + v_amount;
      v_pub := jsonb_set(v_pub, '{pending_draw}', to_jsonb(v_draw), true);
    END IF;

    v_text := format('%s님이 %s 카드를 냈어요.', v_nick, v_card->>'label');

    -- 승리 / 원카드 선언 누락 체크
    IF jsonb_array_length(v_hand) = 0 THEN
      IF coalesce((v_declared->>v_pid)::boolean, true) = false THEN
        -- 원카드 선언을 잊음 → 카드 2장 받고 차례 넘김(승리 취소)
        v_sec := public._gemu_mcl_onecard_draw_one(v_sec, v_pid, 2);
        v_hand := v_sec->'hands'->v_pid;
        v_hands := v_sec->'hands';
        v_declared := jsonb_set(v_declared, ARRAY[v_pid], 'true'::jsonb, true);
        v_penalty := true;
        v_text := format('%s님이 원카드 선언을 잊어서 카드 2장을 받았어요!', v_nick);
      ELSE
        v_win := true;
      END IF;
    ELSIF jsonb_array_length(v_hand) = 1 THEN
      v_declared := jsonb_set(v_declared, ARRAY[v_pid], 'false'::jsonb, true);
    END IF;
    v_pub := jsonb_set(v_pub, '{declared}', v_declared, true);

    IF v_win THEN
      v_pub := jsonb_set(v_pub, '{winner_id}', to_jsonb(v_pid), true);
      v_pub := jsonb_set(v_pub, '{winner_seat}', to_jsonb(v_seat), true);
      v_pub := jsonb_set(v_pub, '{drawn_by}', 'null'::jsonb, true);
      v_pub := jsonb_set(v_pub, '{deck_count}', to_jsonb(jsonb_array_length(coalesce(v_sec->'deck', '[]'::jsonb))), true);
      v_text := format('%s님이 승리했어요!', v_nick);
      v_pub := jsonb_set(v_pub, '{last_event}', jsonb_build_object('type', 'win', 'actor_seat', v_seat, 'actor_id', v_pid, 'card', v_card, 'text', v_text), true);
      v_pub := public._gemu_mcl_push_log(v_pub, v_text);
      v_players := jsonb_set(v_players, ARRAY[v_idx::text, 'hand_count'], '0'::jsonb, true);
      SELECT coalesce(jsonb_agg(CASE WHEN (t.e->>'id') = v_pid
                    THEN jsonb_set(t.e, '{score}', to_jsonb(coalesce((t.e->>'score')::int, 0) + 1), true)
                    ELSE t.e END ORDER BY (t.e->>'seat')::int), '[]'::jsonb) INTO v_players
        FROM jsonb_array_elements(v_players) t(e);
      UPDATE public.game_multi_classic_rooms
         SET status = 'finished', players = v_players, public_state = v_pub, secret_state = v_sec, updated_at = now()
       WHERE id = r.id;
      SELECT * INTO r FROM public.game_multi_classic_rooms WHERE id = r.id;
      RETURN public._gemu_mcl_view(r, u);
    END IF;

    -- 다음 차례 계산
    v_base := (v_turn + v_dir + v_n) % v_n;
    IF v_penalty THEN
      v_newturn := v_base;
    ELSIF v_kind = 'skip' THEN
      v_newturn := (v_base + v_dir + v_n) % v_n;           -- J: 다음 사람 점프
    ELSIF v_kind = 'reverse' THEN
      IF v_n <= 2 THEN
        v_newturn := (v_base + v_dir + v_n) % v_n;         -- 2인: 한 번 더
      ELSE
        v_dir := -v_dir;
        v_newturn := (v_turn + v_dir + v_n) % v_n;         -- 3인 이상: 방향 반전
      END IF;
    ELSE
      v_newturn := v_base;                                  -- 숫자·7·공격(공격 누적은 다음 사람이 방어/수령)
    END IF;

    v_pub := jsonb_set(v_pub, '{turn}', to_jsonb(v_newturn), true);
    v_pub := jsonb_set(v_pub, '{direction}', to_jsonb(v_dir), true);
    v_pub := jsonb_set(v_pub, '{drawn_by}', 'null'::jsonb, true);
    v_pub := jsonb_set(v_pub, '{deck_count}', to_jsonb(jsonb_array_length(coalesce(v_sec->'deck', '[]'::jsonb))), true);
    v_pub := jsonb_set(v_pub, '{last_event}', jsonb_build_object(
      'type', CASE WHEN v_amount > 0 THEN 'attack' WHEN v_kind = 'skip' THEN 'skip' WHEN v_kind = 'reverse' THEN 'reverse' WHEN v_kind IN ('wild','joker') THEN 'wild' ELSE 'play' END,
      'actor_seat', v_seat, 'actor_id', v_pid, 'card', v_card,
      'pending_draw', coalesce((v_pub->>'pending_draw')::int, 0),
      'text', v_text
    ), true);
    v_pub := public._gemu_mcl_push_log(v_pub, v_text);
    v_players := jsonb_set(v_players, ARRAY[v_idx::text, 'hand_count'], to_jsonb(jsonb_array_length(v_hand)), true);
    UPDATE public.game_multi_classic_rooms
       SET players = v_players, public_state = v_pub, secret_state = v_sec, updated_at = now()
     WHERE id = r.id;
    SELECT * INTO r FROM public.game_multi_classic_rooms WHERE id = r.id;
    RETURN public._gemu_mcl_view(r, u);
  END IF;

  RAISE EXCEPTION 'MCL_BAD_ACTION';
END $$;
REVOKE ALL ON FUNCTION public.gemu_mcl_onecard_action(text, uuid, text, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.gemu_mcl_onecard_action(text, uuid, text, jsonb) TO anon, authenticated;

/* ---------- 5. 퐁 결과 기록 · 재경기 ---------- */
CREATE OR REPLACE FUNCTION public.gemu_mcl_pong_finish(p_token text, p_room_id uuid, p_host_score integer, p_guest_score integer, p_winner_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE
  u uuid := public._gemu_bank_user(p_token);
  r public.game_multi_classic_rooms%ROWTYPE;
  v_idxs int; v_host uuid; v_guest uuid;
  v_players jsonb; v_pub jsonb; v_round int;
BEGIN
  SELECT * INTO r FROM public.game_multi_classic_rooms WHERE id = p_room_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'MCL_ROOM_NOT_FOUND'; END IF;
  IF r.game <> 'pong' THEN RAISE EXCEPTION 'MCL_WRONG_GAME'; END IF;
  v_idxs := public._gemu_mcl_member_index(r.players, u);
  IF v_idxs < 0 THEN RAISE EXCEPTION 'MCL_NOT_IN_ROOM'; END IF;
  IF r.status = 'finished' THEN
    SELECT * INTO r FROM public.game_multi_classic_rooms WHERE id = p_room_id;
    RETURN public._gemu_mcl_view(r, u) || jsonb_build_object('duplicate', true);
  END IF;
  IF r.status <> 'playing' THEN RAISE EXCEPTION 'MCL_NOT_PLAYING'; END IF;
  IF jsonb_array_length(r.players) < 2 THEN RAISE EXCEPTION 'MCL_NEED_PLAYERS'; END IF;
  v_host := (r.players->0->>'id')::uuid;
  v_guest := (r.players->1->>'id')::uuid;
  IF p_winner_id IS NULL OR (p_winner_id <> v_host AND p_winner_id <> v_guest) THEN RAISE EXCEPTION 'MCL_BAD_WINNER'; END IF;
  IF p_host_score IS NULL OR p_guest_score IS NULL
     OR p_host_score < 0 OR p_guest_score < 0 OR p_host_score > 7 OR p_guest_score > 7 THEN
    RAISE EXCEPTION 'MCL_BAD_SCORE';
  END IF;
  IF NOT ((p_winner_id = v_host AND p_host_score = 7 AND p_guest_score < 7)
       OR (p_winner_id = v_guest AND p_guest_score = 7 AND p_host_score < 7)) THEN
    RAISE EXCEPTION 'MCL_BAD_SCORE';
  END IF;
  v_players := jsonb_set(r.players, ARRAY['0', 'score'], to_jsonb(p_host_score), true);
  v_players := jsonb_set(v_players, ARRAY['1', 'score'], to_jsonb(p_guest_score), true);
  v_round := coalesce((r.public_state#>>'{pong,round}')::int, 1);
  v_pub := coalesce(r.public_state, '{}'::jsonb) || jsonb_build_object(
    'winner_id', p_winner_id,
    'pong', jsonb_build_object(
      'host_score', p_host_score,
      'guest_score', p_guest_score,
      'winner_id', p_winner_id,
      'round', v_round,
      'finished_at', now()
    ),
    'last_event', jsonb_build_object('type', 'finish', 'text', format('경기 종료! %d - %d', p_host_score, p_guest_score))
  );
  v_pub := public._gemu_mcl_push_log(v_pub, format('경기 종료! %d - %d', p_host_score, p_guest_score));
  UPDATE public.game_multi_classic_rooms
     SET status = 'finished', players = v_players, public_state = v_pub, updated_at = now()
   WHERE id = r.id;
  SELECT * INTO r FROM public.game_multi_classic_rooms WHERE id = r.id;
  RETURN public._gemu_mcl_view(r, u) || jsonb_build_object('recorded', true);
END $$;
REVOKE ALL ON FUNCTION public.gemu_mcl_pong_finish(text, uuid, integer, integer, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.gemu_mcl_pong_finish(text, uuid, integer, integer, uuid) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.gemu_mcl_pong_rematch(p_token text, p_room_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE
  u uuid := public._gemu_bank_user(p_token);
  r public.game_multi_classic_rooms%ROWTYPE;
  v_idxs int; v_players jsonb; v_pub jsonb; v_round int;
BEGIN
  SELECT * INTO r FROM public.game_multi_classic_rooms WHERE id = p_room_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'MCL_ROOM_NOT_FOUND'; END IF;
  IF r.game <> 'pong' THEN RAISE EXCEPTION 'MCL_WRONG_GAME'; END IF;
  v_idxs := public._gemu_mcl_member_index(r.players, u);
  IF v_idxs < 0 THEN RAISE EXCEPTION 'MCL_NOT_IN_ROOM'; END IF;
  IF r.status <> 'finished' THEN RAISE EXCEPTION 'MCL_NOT_FINISHED'; END IF;
  IF jsonb_array_length(r.players) < 2 THEN RAISE EXCEPTION 'MCL_NEED_PLAYERS'; END IF;
  v_round := coalesce((r.public_state#>>'{pong,round}')::int, 1) + 1;
  SELECT coalesce(jsonb_agg(t.e || jsonb_build_object('score', 0, 'left', false) ORDER BY (t.e->>'seat')::int), '[]'::jsonb)
    INTO v_players FROM jsonb_array_elements(r.players) t(e);
  v_pub := coalesce(r.public_state, '{}'::jsonb) || jsonb_build_object(
    'winner_id', NULL,
    'pong', jsonb_build_object('host_score', 0, 'guest_score', 0, 'round', v_round, 'started_at', now()),
    'last_event', jsonb_build_object('type', 'rematch', 'text', format('%d차 재경기 시작!', v_round), 'round', v_round)
  );
  v_pub := public._gemu_mcl_push_log(v_pub, format('%d차 재경기 시작!', v_round));
  UPDATE public.game_multi_classic_rooms
     SET status = 'playing', players = v_players, public_state = v_pub, updated_at = now()
   WHERE id = r.id;
  SELECT * INTO r FROM public.game_multi_classic_rooms WHERE id = r.id;
  RETURN public._gemu_mcl_view(r, u);
END $$;
REVOKE ALL ON FUNCTION public.gemu_mcl_pong_rematch(text, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.gemu_mcl_pong_rematch(text, uuid) TO anon, authenticated;

NOTIFY pgrst, 'reload schema';
COMMIT;
