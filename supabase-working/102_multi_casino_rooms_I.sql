-- 게임놀이터 102 / 블랙잭·포커 멀티플레이 (실시간 대전 방 · 서버 권한 칩 정산)
-- 선행: 53(_gemu_bank_user) · 69·70·73·80·94(카지노 지갑·원장·설정 max_stake) · 84(_penalty_assert_casino_allowed) · 90(_pledge_assert_casino_allowed) · 100(_gemu_chat_profile)
--  · public.game_multi_casino_rooms : 방 1개 = 행 1개 (code 6자리 · game 'blackjack'|'poker' · status waiting|playing|finished
--      players jsonb[좌석·닉네임·아바타·준비] · public_state jsonb[공개 상태] · secret_state jsonb[덱·딜러 홀카드·유저별 홀카드 — 절대 비노출])
--      RLS ON, PUBLIC/anon/authenticated 직접 접근 전면 회수. 접근은 모두 SECURITY DEFINER RPC 로만.
--  · RPC(모두 SECURITY DEFINER · 은행 세션 토큰 p_token):
--      gemu_mc_list_rooms(p_token,p_game DEFAULT NULL)      공개 대기방 목록(+현재 max_stake)
--      gemu_mc_create_room(p_token,p_game,p_max_players DEFAULT 4,p_min_bet DEFAULT NULL,p_max_bet DEFAULT NULL)
--      gemu_mc_join_room(p_token,p_code) / gemu_mc_quick_match(p_token,p_game) / gemu_mc_leave_room(p_token,p_room_id)
--      gemu_mc_state(p_token,p_room_id)   — 본인 홀카드 + 공개 상태만 필터링(타인 홀카드·남은 덱·딜러 홀카드 비노출)
--      gemu_mc_action(p_token,p_room_id,p_action,p_payload)
--        블랙잭: ready, start, bet, hit, stand, double, next_round
--        포커  : ready, start, check, call, raise, fold, next_round  (텍사스 홀덤 · 블라인드 → 프리플롭/플롭/턴/리버/쇼다운)
--  · 칩 이동은 game_casino_wallets(차감/지급) + game_casino_ledger(kind 'stake'/'settle') 로만 — 기존 카지노 원장과 동일.
--    (게임 티켓 game_casino_tickets 는 만들지 않아 기존 싱글 플레이의 pending 티켓과 충돌하지 않는다.)
--  · 차단: 방 생성·참가·빠른매칭·블랙잭 베팅/더블다운·포커 블라인드/콜/레이즈마다
--    84번 _penalty_assert_casino_allowed(CASINO_BANNED) · 90번 _pledge_assert_casino_allowed(GAMBLING_PLEDGE_BLOCKED) 검사.
--  · 최대 베팅: 방 생성 시 game_casino_settings.max_stake(94번) 스냅샷 + 베팅/레이즈/더블다운 시 min(방 max_bet, 현재 max_stake) 로 재검사.
--  · 폴링 조회(gemu_mc_state)는 상태를 바꾸지 않으며 secret_state 원본을 절대 반환하지 않는다.
-- 재실행 안전(CREATE TABLE IF NOT EXISTS / CREATE OR REPLACE / DROP FUNCTION IF EXISTS).
BEGIN;
SELECT pg_advisory_xact_lock(691210, 102);

/* ---------- 0. 선행 확인 ---------- */
DO $$ BEGIN
  IF to_regclass('public.game_profiles') IS NULL OR to_regclass('public.game_casino_wallets') IS NULL THEN
    RAISE EXCEPTION '기본 게임·카지노 테이블이 없습니다';
  END IF;
  IF to_regprocedure('public._gemu_bank_user(text)') IS NULL THEN RAISE EXCEPTION '53번 은행 SQL 먼저 실행'; END IF;
  IF to_regprocedure('public._gemu_chat_profile(uuid)') IS NULL THEN RAISE EXCEPTION '100번 전체 채팅 프로필 SQL 먼저 실행'; END IF;
  IF to_regprocedure('public._penalty_assert_casino_allowed(uuid)') IS NULL THEN RAISE EXCEPTION '84번 교사 페널티 SQL 먼저 실행'; END IF;
  IF to_regprocedure('public._pledge_assert_casino_allowed(uuid)') IS NULL THEN RAISE EXCEPTION '90번 도박 근절 SQL 먼저 실행'; END IF;
  IF NOT EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='game_casino_settings' AND column_name='max_stake') THEN
    RAISE EXCEPTION '94번 최대 베팅 설정 SQL 먼저 실행';
  END IF;
END $$;

/* ---------- 1. 멀티 카지노 방 표 ---------- */
CREATE TABLE IF NOT EXISTS public.game_multi_casino_rooms (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE,
  game text NOT NULL CHECK (game IN ('blackjack','poker')),
  host_id uuid NOT NULL REFERENCES public.game_profiles(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'waiting' CHECK (status IN ('waiting','playing','finished')),
  max_players integer NOT NULL DEFAULT 4 CHECK (max_players BETWEEN 2 AND 4),
  min_bet bigint NOT NULL DEFAULT 10 CHECK (min_bet >= 1),
  max_bet bigint NOT NULL DEFAULT 1500 CHECK (max_bet >= 1),
  players jsonb NOT NULL DEFAULT '[]'::jsonb,
  public_state jsonb NOT NULL DEFAULT '{}'::jsonb,
  secret_state jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT game_multi_casino_rooms_bet_range_check CHECK (min_bet <= max_bet)
);
CREATE INDEX IF NOT EXISTS game_multi_casino_rooms_game_status_idx
  ON public.game_multi_casino_rooms(game, status, created_at DESC);
CREATE INDEX IF NOT EXISTS game_multi_casino_rooms_host_idx ON public.game_multi_casino_rooms(host_id);
ALTER TABLE public.game_multi_casino_rooms ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.game_multi_casino_rooms FROM PUBLIC, anon, authenticated;

/* ---------- 2. 내부 도우미 ---------- */

-- 6자리 방 코드 (0/O/1/I 제외 32글자)
CREATE OR REPLACE FUNCTION public._gemu_mc_gen_code() RETURNS text
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=pg_catalog,public,extensions AS $$
DECLARE a text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; r text := ''; i int;
BEGIN
  FOR i IN 1..6 LOOP
    r := r || substr(a, (get_byte(gen_random_bytes(1), 0) % 32) + 1, 1);
  END LOOP;
  RETURN r;
END $$;

-- 섞인 카드 덱 (52장 × p_decks)
CREATE OR REPLACE FUNCTION public._gemu_mc_shuffled_deck(p_decks integer) RETURNS jsonb
LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path=pg_catalog,public AS $$
  SELECT coalesce(jsonb_agg(c ORDER BY random()), '[]'::jsonb) FROM (
    SELECT jsonb_build_object('r', r, 's', s) AS c
    FROM generate_series(1, p_decks) AS d,
         unnest(ARRAY['S','H','D','C']) AS s,
         generate_series(1, 13) AS r
  ) x;
$$;

-- 블랙잭 손패 합계 (A = 1 또는 11, 21 초과 시 A를 1로 낮춤)
CREATE OR REPLACE FUNCTION public._gemu_mc_bj_total(p_cards jsonb) RETURNS integer
LANGUAGE sql IMMUTABLE SET search_path=pg_catalog,public AS $$
  SELECT CASE WHEN x.total <= 21 THEN x.total
              ELSE x.total - 10 * LEAST(x.aces, CEIL((x.total - 21) / 10.0)::int) END
  FROM (
    SELECT coalesce(sum(CASE WHEN (c->>'r')::int = 1 THEN 11 WHEN (c->>'r')::int >= 10 THEN 10 ELSE (c->>'r')::int END), 0)::int AS total,
           count(*) FILTER (WHERE (c->>'r')::int = 1)::int AS aces
    FROM jsonb_array_elements(coalesce(p_cards, '[]'::jsonb)) c
  ) x;
$$;

-- 5장 포커 족보 점수 [rank(0~9), tie1..tie5] — 배열 비교로 높낮이를 비교할 수 있다.
-- 0 하이카드 · 1 원페어 · 2 투페어 · 3 트리플 · 4 스트레이트 · 5 플러시 · 6 풀하우스 · 7 포카드 · 8 스트레이트 플러시 · 9 로열 플러시
CREATE OR REPLACE FUNCTION public._gemu_mc_eval5(p_cards jsonb) RETURNS integer[]
LANGUAGE plpgsql IMMUTABLE SET search_path=pg_catalog,public AS $$
DECLARE
  rs integer[]; suits text[]; uniq integer[]; flush boolean; straight_high integer := 0;
  r integer; cnt integer; quads integer := NULL; trips integer := NULL;
  pairs integer[] := ARRAY[]::integer[]; kickers integer[] := ARRAY[]::integer[];
BEGIN
  SELECT array_agg(x ORDER BY x DESC), array_agg(s)
    INTO rs, suits
    FROM (SELECT CASE WHEN (c->>'r')::int = 1 THEN 14 ELSE (c->>'r')::int END AS x, c->>'s' AS s
            FROM jsonb_array_elements(p_cards) c) z;
  flush := suits[1] = suits[2] AND suits[1] = suits[3] AND suits[1] = suits[4] AND suits[1] = suits[5];
  SELECT array_agg(DISTINCT x ORDER BY x DESC) INTO uniq FROM unnest(rs) x;
  IF array_length(uniq, 1) = 5 THEN
    IF uniq[1] - uniq[5] = 4 THEN straight_high := uniq[1];
    ELSIF uniq[1] = 14 AND uniq[2] = 5 AND uniq[5] = 2 THEN straight_high := 5;
    END IF;
  END IF;
  FOR r, cnt IN SELECT x, count(*)::int FROM unnest(rs) x GROUP BY x ORDER BY count(*) DESC, x DESC LOOP
    IF cnt = 4 THEN quads := r;
    ELSIF cnt = 3 THEN trips := r;
    ELSIF cnt = 2 THEN pairs := array_append(pairs, r);
    ELSE kickers := array_append(kickers, r);
    END IF;
  END LOOP;
  IF straight_high > 0 AND flush THEN
    RETURN ARRAY[CASE WHEN straight_high = 14 THEN 9 ELSE 8 END, straight_high, 0, 0, 0, 0];
  ELSIF quads IS NOT NULL THEN
    RETURN ARRAY[7, quads, coalesce(kickers[1], 0), 0, 0, 0];
  ELSIF trips IS NOT NULL AND coalesce(array_length(pairs, 1), 0) >= 1 THEN
    RETURN ARRAY[6, trips, pairs[1], 0, 0, 0];
  ELSIF flush THEN
    RETURN ARRAY[5, rs[1], rs[2], rs[3], rs[4], rs[5]];
  ELSIF straight_high > 0 THEN
    RETURN ARRAY[4, straight_high, 0, 0, 0, 0];
  ELSIF trips IS NOT NULL THEN
    RETURN ARRAY[3, trips, coalesce(kickers[1], 0), coalesce(kickers[2], 0), 0, 0];
  ELSIF coalesce(array_length(pairs, 1), 0) >= 2 THEN
    RETURN ARRAY[2, pairs[1], pairs[2], coalesce(kickers[1], 0), 0, 0];
  ELSIF coalesce(array_length(pairs, 1), 0) = 1 THEN
    RETURN ARRAY[1, pairs[1], coalesce(kickers[1], 0), coalesce(kickers[2], 0), coalesce(kickers[3], 0), 0];
  ELSE
    RETURN ARRAY[0, rs[1], rs[2], rs[3], rs[4], rs[5]];
  END IF;
END $$;

-- 5~7장 중 최고 5장 조합의 족보 점수
CREATE OR REPLACE FUNCTION public._gemu_mc_eval7(p_cards jsonb) RETURNS integer[]
LANGUAGE plpgsql IMMUTABLE SET search_path=pg_catalog,public AS $$
DECLARE n int := coalesce(jsonb_array_length(p_cards), 0); best integer[] := NULL; s integer[]; i int; j int; k int; l int; m int;
BEGIN
  IF n < 5 THEN RETURN NULL; END IF;
  IF n = 5 THEN RETURN public._gemu_mc_eval5(p_cards); END IF;
  FOR i IN 0..(n - 5) LOOP
    FOR j IN (i + 1)..(n - 4) LOOP
      FOR k IN (j + 1)..(n - 3) LOOP
        FOR l IN (k + 1)..(n - 2) LOOP
          FOR m IN (l + 1)..(n - 1) LOOP
            s := public._gemu_mc_eval5(jsonb_build_array(p_cards->i, p_cards->j, p_cards->k, p_cards->l, p_cards->m));
            IF best IS NULL OR s > best THEN best := s; END IF;
          END LOOP;
        END LOOP;
      END LOOP;
    END LOOP;
  END LOOP;
  RETURN best;
END $$;

CREATE OR REPLACE FUNCTION public._gemu_mc_hand_name(p_score integer[]) RETURNS text
LANGUAGE sql IMMUTABLE SET search_path=pg_catalog,public AS $$
  SELECT CASE coalesce(p_score[1], -1)
    WHEN 9 THEN '로열 플러시' WHEN 8 THEN '스트레이트 플러시' WHEN 7 THEN '포카드'
    WHEN 6 THEN '풀하우스' WHEN 5 THEN '플러시' WHEN 4 THEN '스트레이트' WHEN 3 THEN '트리플'
    WHEN 2 THEN '투페어' WHEN 1 THEN '원페어' WHEN 0 THEN '하이카드' ELSE '—' END;
$$;

-- 덱에서 카드 1장 뽑기 → {card, sec}
CREATE OR REPLACE FUNCTION public._gemu_mc_draw(p_sec jsonb) RETURNS jsonb
LANGUAGE plpgsql IMMUTABLE SET search_path=pg_catalog,public AS $$
DECLARE n int := jsonb_array_length(coalesce(p_sec->'deck', '[]'::jsonb)); c jsonb;
BEGIN
  IF n = 0 THEN RETURN jsonb_build_object('card', NULL, 'sec', p_sec); END IF;
  c := p_sec->'deck'->(n - 1);
  RETURN jsonb_build_object('card', c, 'sec', jsonb_set(p_sec, '{deck}', (p_sec->'deck') #- ARRAY[(n - 1)::text], false));
END $$;

-- 공개 상태에 로그 한 줄 추가 (최근 30줄 유지)
CREATE OR REPLACE FUNCTION public._gemu_mc_log(p_pub jsonb, p_text text) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SET search_path=pg_catalog,public AS $$
DECLARE v jsonb := coalesce(p_pub->'log', '[]'::jsonb);
BEGIN
  v := v || jsonb_build_array(jsonb_build_object('t', to_char(now() AT TIME ZONE 'Asia/Seoul', 'HH24:MI:SS'), 'text', p_text));
  IF jsonb_array_length(v) > 30 THEN
    v := (SELECT coalesce(jsonb_agg(x ORDER BY i), '[]'::jsonb)
            FROM jsonb_array_elements(v) WITH ORDINALITY t(x, i)
           WHERE i > jsonb_array_length(v) - 30);
  END IF;
  RETURN jsonb_set(coalesce(p_pub, '{}'::jsonb), '{log}', v, true);
END $$;

-- 칩 차감 / 지급 — 지갑 + 원장(game_casino_ledger kind stake/settle). 호출 전 잔액·상한 검사를 끝낸다.
CREATE OR REPLACE FUNCTION public._gemu_mc_take(p_uid uuid, p_amount bigint, p_req uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
BEGIN
  IF p_amount <= 0 THEN RETURN; END IF;
  INSERT INTO public.game_casino_wallets(profile_id) VALUES(p_uid) ON CONFLICT (profile_id) DO NOTHING;
  UPDATE public.game_casino_wallets SET chips = chips - p_amount WHERE profile_id = p_uid;
  INSERT INTO public.game_casino_ledger(profile_id, request_id, kind, chips_delta)
  VALUES (p_uid, p_req, 'stake', -p_amount);
END $$;

CREATE OR REPLACE FUNCTION public._gemu_mc_give(p_uid uuid, p_amount bigint, p_req uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
BEGIN
  IF p_amount <= 0 THEN RETURN; END IF;
  INSERT INTO public.game_casino_wallets(profile_id) VALUES(p_uid) ON CONFLICT (profile_id) DO NOTHING;
  UPDATE public.game_casino_wallets SET chips = chips + p_amount WHERE profile_id = p_uid;
  INSERT INTO public.game_casino_ledger(profile_id, request_id, kind, chips_delta)
  VALUES (p_uid, p_req, 'settle', p_amount);
END $$;

-- 대기방 정리: 이 사용자가 호스트인 다른 대기방은 삭제, 참가 중인 다른 대기방에서는 제거
CREATE OR REPLACE FUNCTION public._gemu_mc_detach_waiting(p_uid uuid, p_keep uuid DEFAULT NULL) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
BEGIN
  DELETE FROM public.game_multi_casino_rooms r
   WHERE r.status = 'waiting' AND r.host_id = p_uid AND (p_keep IS NULL OR r.id <> p_keep);
  UPDATE public.game_multi_casino_rooms r
     SET players = coalesce((SELECT jsonb_agg(p ORDER BY (p->>'seat')::int) FROM jsonb_array_elements(r.players) p WHERE p->>'id' <> p_uid::text), '[]'::jsonb),
         updated_at = now()
   WHERE r.status = 'waiting' AND (p_keep IS NULL OR r.id <> p_keep)
     AND EXISTS (SELECT 1 FROM jsonb_array_elements(r.players) p WHERE p->>'id' = p_uid::text);
END $$;

CREATE OR REPLACE FUNCTION public._gemu_mc_assert_not_playing(p_uid uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.game_multi_casino_rooms r
              WHERE r.status = 'playing'
                AND EXISTS (SELECT 1 FROM jsonb_array_elements(r.players) p
                             WHERE p->>'id' = p_uid::text AND NOT coalesce((p->>'left')::boolean, false))) THEN
    RAISE EXCEPTION 'MC_ALREADY_PLAYING';
  END IF;
END $$;

-- 뷰어에게 공개해도 되는 상태만 조립 (secret_state 의 덱·딜러 홀카드·타인 홀카드는 절대 포함하지 않음)
CREATE OR REPLACE FUNCTION public._gemu_mc_state_json(p_room public.game_multi_casino_rooms, p_viewer uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE
  v_players jsonb; v_me jsonb; v_hand jsonb; v_chips bigint; v_cfg public.game_casino_settings%ROWTYPE;
BEGIN
  SELECT jsonb_agg(p || jsonb_build_object('chips', coalesce(w.chips, 0), 'is_host', ((p->>'id') = p_room.host_id::text)) ORDER BY (p->>'seat')::int)
    INTO v_players
    FROM jsonb_array_elements(p_room.players) p
    LEFT JOIN public.game_casino_wallets w ON w.profile_id = (p->>'id')::uuid;
  SELECT p INTO v_me FROM jsonb_array_elements(p_room.players) p WHERE p->>'id' = p_viewer::text LIMIT 1;
  v_hand := p_room.secret_state->'hands'->(p_viewer::text);
  SELECT coalesce(chips, 0) INTO v_chips FROM public.game_casino_wallets WHERE profile_id = p_viewer;
  SELECT * INTO v_cfg FROM public.game_casino_settings WHERE id = 1;
  RETURN jsonb_build_object(
    'ok', true,
    'room', jsonb_build_object('id', p_room.id, 'code', p_room.code, 'game', p_room.game, 'status', p_room.status,
      'host_id', p_room.host_id, 'max_players', p_room.max_players, 'min_bet', p_room.min_bet, 'max_bet', p_room.max_bet,
      'created_at', p_room.created_at, 'updated_at', p_room.updated_at),
    'players', coalesce(v_players, '[]'::jsonb),
    'public', coalesce(p_room.public_state, '{}'::jsonb),
    'me', jsonb_build_object(
      'id', p_viewer,
      'seat', v_me->'seat',
      'is_host', p_room.host_id = p_viewer,
      'ready', coalesce((v_me->>'ready')::boolean, false),
      'left', coalesce((v_me->>'left')::boolean, false),
      'hand', CASE WHEN v_hand IS NULL THEN 'null'::jsonb ELSE v_hand END,
      'chips', coalesce(v_chips, 0)),
    'deck_left', jsonb_array_length(coalesce(p_room.secret_state->'deck', '[]'::jsonb)),
    'config', jsonb_build_object('max_stake', coalesce(v_cfg.max_stake, 1500), 'revision', coalesce(v_cfg.revision, 1))
  );
END $$;

-- 블랙잭 다음 차례 (p_after_seat 다음 좌석부터 status='playing' 인 사람). 없으면 phase='dealer'
CREATE OR REPLACE FUNCTION public._gemu_mc_bj_next(p_players jsonb, p_pub jsonb, p_after_seat integer) RETURNS jsonb
LANGUAGE plpgsql IMMUTABLE SET search_path=pg_catalog,public AS $$
DECLARE v_next text; v_seat int;
BEGIN
  SELECT p->>'id', (p->>'seat')::int INTO v_next, v_seat
    FROM jsonb_array_elements(p_players) p
   WHERE NOT coalesce((p->>'left')::boolean, false)
     AND coalesce(p_pub->'players'->(p->>'id')->>'status', '') = 'playing'
   ORDER BY CASE WHEN (p->>'seat')::int > p_after_seat THEN (p->>'seat')::int ELSE (p->>'seat')::int + 100 END
   LIMIT 1;
  IF v_next IS NULL THEN
    RETURN p_pub || jsonb_build_object('phase', 'dealer', 'turn', NULL, 'turn_seat', NULL);
  END IF;
  RETURN p_pub || jsonb_build_object('phase', 'playing', 'turn', v_next, 'turn_seat', v_seat);
END $$;

-- 블랙잭 딜러 진행(17 이상에서 스탠드) + 전원 정산 (양쪽 버스트 무승부 · 블랙잭 2.5배 · 승리 2배 · 푸시 1배)
CREATE OR REPLACE FUNCTION public._gemu_mc_bj_resolve(p_room_id uuid, p_players jsonb, p_pub jsonb, p_sec jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE
  v_pub jsonb := p_pub; v_sec jsonb := p_sec; v_players jsonb := p_players;
  v_dealer jsonb; v_d jsonb; v_dtotal int; v_pid text; v_hand jsonb; v_bet bigint; v_ptotal int;
  v_res text; v_payout bigint; v_results jsonb := '[]'::jsonb; v_req uuid;
  v_pbj boolean; v_dbj boolean; v_round int := coalesce((p_pub->>'round')::int, 0);
BEGIN
  v_dealer := jsonb_build_array(v_pub->'dealer_up', v_sec->'dealer_hole');
  WHILE public._gemu_mc_bj_total(v_dealer) < 17 LOOP
    v_d := public._gemu_mc_draw(v_sec);
    IF v_d->'card' IS NULL OR jsonb_typeof(v_d->'card') = 'null' THEN EXIT; END IF;
    v_sec := v_d->'sec';
    v_dealer := v_dealer || jsonb_build_array(v_d->'card');
  END LOOP;
  v_dtotal := public._gemu_mc_bj_total(v_dealer);
  v_dbj := jsonb_array_length(v_dealer) = 2 AND v_dtotal = 21;

  FOR v_pid IN SELECT p->>'id' FROM jsonb_array_elements(v_players) p ORDER BY (p->>'seat')::int LOOP
    v_hand := coalesce(v_sec->'hands'->v_pid, '[]'::jsonb);
    v_bet := coalesce((v_pub->'players'->v_pid->>'bet')::bigint, 0);
    IF v_bet <= 0 OR jsonb_array_length(v_hand) = 0 THEN CONTINUE; END IF;
    v_ptotal := public._gemu_mc_bj_total(v_hand);
    v_pbj := jsonb_array_length(v_hand) = 2 AND v_ptotal = 21;
    IF v_ptotal > 21 AND v_dtotal > 21 THEN v_res := 'push';
    ELSIF v_ptotal > 21 THEN v_res := 'lose';
    ELSIF v_dbj AND NOT v_pbj THEN v_res := 'lose';
    ELSIF v_pbj AND v_dbj THEN v_res := 'push';
    ELSIF v_pbj THEN v_res := 'blackjack';
    ELSIF v_dtotal > 21 OR v_ptotal > v_dtotal THEN v_res := 'win';
    ELSIF v_ptotal = v_dtotal THEN v_res := 'push';
    ELSE v_res := 'lose';
    END IF;
    IF v_res = 'blackjack' THEN v_payout := floor(v_bet * 2.5)::bigint;
    ELSIF v_res = 'win' THEN v_payout := v_bet * 2;
    ELSIF v_res = 'push' THEN v_payout := v_bet;
    ELSE v_payout := 0;
    END IF;
    IF v_payout > 0 THEN
      v_req := md5('mc:' || p_room_id::text || ':bj:' || v_round || ':' || v_pid || ':settle')::uuid;
      PERFORM public._gemu_mc_give(v_pid::uuid, v_payout, v_req);
    END IF;
    v_pub := jsonb_set(v_pub, ARRAY['players', v_pid],
      (v_pub->'players'->v_pid) || jsonb_build_object('result', v_res, 'payout', v_payout, 'total', v_ptotal,
        'status', CASE WHEN v_ptotal > 21 THEN 'bust' WHEN v_pbj THEN 'blackjack' ELSE 'stand' END));
    v_results := v_results || jsonb_build_array(jsonb_build_object(
      'player_id', v_pid, 'result', v_res, 'payout', v_payout, 'bet', v_bet, 'player_total', v_ptotal, 'dealer_total', v_dtotal));
  END LOOP;

  v_pub := v_pub || jsonb_build_object('phase', 'result', 'turn', NULL, 'turn_seat', NULL,
    'dealer', v_dealer, 'dealer_total', v_dtotal, 'results', v_results);
  v_pub := public._gemu_mc_log(v_pub, format('딜러 %s — 라운드 종료', v_dtotal));
  RETURN jsonb_build_object('pub', v_pub, 'sec', v_sec);
END $$;

-- 포커 새 핸드: 블라인드 차감 + 홀카드 2장씩 배분 + 프리플롭 상태 생성
CREATE OR REPLACE FUNCTION public._gemu_mc_poker_start_hand(p_room_id uuid, p_players jsonb, p_round integer, p_dealer_seat integer, p_sb bigint, p_bb bigint) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,extensions AS $$
DECLARE
  v_n int; v_pid text; v_seat int; v_dealer int; v_sb_seat int; v_bb_seat int;
  v_sb_pid text; v_bb_pid text; v_sec jsonb; v_d jsonb; v_hands jsonb := '{}'::jsonb; v_chips bigint; v_pub jsonb;
BEGIN
  SELECT count(*) INTO v_n FROM jsonb_array_elements(p_players) p WHERE NOT coalesce((p->>'left')::boolean, false);
  IF v_n < 2 THEN RAISE EXCEPTION 'MC_NEED_PLAYERS'; END IF;
  SELECT x.s INTO v_dealer
    FROM (SELECT (p->>'seat')::int AS s FROM jsonb_array_elements(p_players) p WHERE NOT coalesce((p->>'left')::boolean, false)) x
   ORDER BY CASE WHEN x.s >= p_dealer_seat THEN x.s ELSE x.s + 100 END LIMIT 1;
  IF v_n = 2 THEN
    v_sb_seat := v_dealer;
    SELECT x.s INTO v_bb_seat
      FROM (SELECT (p->>'seat')::int AS s FROM jsonb_array_elements(p_players) p WHERE NOT coalesce((p->>'left')::boolean, false)) x
     WHERE x.s <> v_dealer LIMIT 1;
  ELSE
    SELECT x.s INTO v_sb_seat
      FROM (SELECT (p->>'seat')::int AS s FROM jsonb_array_elements(p_players) p WHERE NOT coalesce((p->>'left')::boolean, false)) x
     ORDER BY CASE WHEN x.s > v_dealer THEN x.s ELSE x.s + 100 END LIMIT 1;
    SELECT x.s INTO v_bb_seat
      FROM (SELECT (p->>'seat')::int AS s FROM jsonb_array_elements(p_players) p WHERE NOT coalesce((p->>'left')::boolean, false)) x
     ORDER BY CASE WHEN x.s > v_sb_seat THEN x.s ELSE x.s + 100 END LIMIT 1;
  END IF;

  FOR v_pid, v_seat IN SELECT p->>'id', (p->>'seat')::int FROM jsonb_array_elements(p_players) p
                        WHERE NOT coalesce((p->>'left')::boolean, false) ORDER BY (p->>'seat')::int LOOP
    PERFORM public._penalty_assert_casino_allowed(v_pid::uuid);
    PERFORM public._pledge_assert_casino_allowed(v_pid::uuid);
    SELECT coalesce(chips, 0) INTO v_chips FROM public.game_casino_wallets WHERE profile_id = v_pid::uuid;
    IF coalesce(v_chips, 0) < p_bb THEN
      RAISE EXCEPTION 'MC_BLIND_SHORT: 빅블라인드 %칩을 낼 칩이 부족한 참가자가 있습니다.', p_bb;
    END IF;
  END LOOP;

  v_sec := jsonb_build_object('deck', public._gemu_mc_shuffled_deck(1), 'hands', '{}'::jsonb);
  FOR v_pid IN SELECT p->>'id' FROM jsonb_array_elements(p_players) p
                WHERE NOT coalesce((p->>'left')::boolean, false) ORDER BY (p->>'seat')::int LOOP
    v_d := public._gemu_mc_draw(v_sec); v_sec := v_d->'sec';
    v_hands := jsonb_set(v_hands, ARRAY[v_pid], jsonb_build_array(v_d->'card'), true);
    v_d := public._gemu_mc_draw(v_sec); v_sec := v_d->'sec';
    v_hands := jsonb_set(v_hands, ARRAY[v_pid], (v_hands->v_pid) || jsonb_build_array(v_d->'card'), true);
  END LOOP;
  v_sec := jsonb_set(v_sec, '{hands}', v_hands, true);

  SELECT p->>'id' INTO v_sb_pid FROM jsonb_array_elements(p_players) p WHERE (p->>'seat')::int = v_sb_seat;
  SELECT p->>'id' INTO v_bb_pid FROM jsonb_array_elements(p_players) p WHERE (p->>'seat')::int = v_bb_seat;
  PERFORM public._gemu_mc_take(v_sb_pid::uuid, p_sb, md5('mc:' || p_room_id::text || ':pk:' || p_round || ':' || v_sb_pid || ':sb')::uuid);
  PERFORM public._gemu_mc_take(v_bb_pid::uuid, p_bb, md5('mc:' || p_room_id::text || ':pk:' || p_round || ':' || v_bb_pid || ':bb')::uuid);

  SELECT p->>'id' INTO v_pid FROM jsonb_array_elements(p_players) p
   WHERE NOT coalesce((p->>'left')::boolean, false)
   ORDER BY CASE WHEN (p->>'seat')::int > v_bb_seat THEN (p->>'seat')::int ELSE (p->>'seat')::int + 100 END LIMIT 1;

  v_pub := jsonb_build_object(
    'phase', 'preflop', 'round', p_round, 'dealer_seat', v_dealer, 'sb_seat', v_sb_seat, 'bb_seat', v_bb_seat,
    'sb', p_sb, 'bb', p_bb, 'board', '[]'::jsonb, 'pot', p_sb + p_bb, 'current_bet', p_bb, 'min_raise', p_bb,
    'turn', v_pid,
    'turn_seat', (SELECT (p->>'seat')::int FROM jsonb_array_elements(p_players) p WHERE p->>'id' = v_pid),
    'seq', 0, 'results', NULL, 'reveal', NULL,
    'players', (SELECT jsonb_object_agg(p->>'id', jsonb_build_object('folded', false, 'all_in', false,
        'bet', CASE WHEN (p->>'id') = v_sb_pid THEN p_sb WHEN (p->>'id') = v_bb_pid THEN p_bb ELSE 0 END,
        'acted', false))
      FROM jsonb_array_elements(p_players) p WHERE NOT coalesce((p->>'left')::boolean, false)));
  v_pub := public._gemu_mc_log(v_pub, format('새 핸드 시작! 블라인드 %s / %s칩', p_sb, p_bb));
  RETURN jsonb_build_object('pub', v_pub, 'sec', v_sec);
END $$;

-- 포커 진행: 폴드 승자 정산 / 베팅 라운드 완료 판정 → 다음 스트리트(플롭·턴·리버) → 쇼다운 족보 판정 + 팟 분배
CREATE OR REPLACE FUNCTION public._gemu_mc_poker_progress(p_room_id uuid, p_players jsonb, p_pub jsonb, p_sec jsonb, p_status text, p_host uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,extensions AS $$
DECLARE
  v_players jsonb := p_players; v_pub jsonb := p_pub; v_sec jsonb := p_sec; v_status text := p_status; v_host uuid := p_host;
  v_n int; v_phase text; v_who text; v_pot bigint; v_seq int; v_req uuid; v_results jsonb;
  v_dealer_seat int; v_bb bigint; v_best integer[] := NULL; v_s integer[]; v_winners text[]; v_share bigint; v_rem bigint;
  v_i int; v_pid text; v_seat int; v_cards jsonb; v_board jsonb; v_reveal jsonb := '{}'::jsonb; v_name text;
  v_payout bigint; v_d jsonb; v_turn text; v_turn_seat int; v_round int := coalesce((p_pub->>'round')::int, 0);
BEGIN
  LOOP
    v_phase := v_pub->>'phase';
    IF v_phase IS NULL OR v_phase NOT IN ('preflop', 'flop', 'turn', 'river') THEN EXIT; END IF;

    SELECT count(*) INTO v_n FROM jsonb_array_elements(v_players) p
     WHERE NOT coalesce((p->>'left')::boolean, false)
       AND NOT coalesce((v_pub->'players'->(p->>'id')->>'folded')::boolean, false);

    IF v_n <= 1 THEN
      SELECT p->>'id' INTO v_who FROM jsonb_array_elements(v_players) p
       WHERE NOT coalesce((p->>'left')::boolean, false)
         AND NOT coalesce((v_pub->'players'->(p->>'id')->>'folded')::boolean, false) LIMIT 1;
      v_pot := coalesce((v_pub->>'pot')::bigint, 0);
      v_results := '[]'::jsonb;
      IF v_who IS NOT NULL AND v_pot > 0 THEN
        v_seq := coalesce((v_pub->>'seq')::int, 0) + 1;
        v_pub := jsonb_set(v_pub, '{seq}', to_jsonb(v_seq));
        v_req := md5('mc:' || p_room_id::text || ':pk:' || v_round || ':' || v_seq || ':' || v_who || ':win')::uuid;
        PERFORM public._gemu_mc_give(v_who::uuid, v_pot, v_req);
        v_results := jsonb_build_array(jsonb_build_object('player_id', v_who, 'payout', v_pot, 'hand_name', NULL, 'fold_win', true));
      END IF;
      v_pub := v_pub || jsonb_build_object('phase', 'result', 'turn', NULL, 'turn_seat', NULL, 'pot', 0, 'results', v_results, 'reveal', NULL);
      v_name := (SELECT p->>'nickname' FROM jsonb_array_elements(v_players) p WHERE p->>'id' = v_who);
      v_pub := public._gemu_mc_log(v_pub, CASE WHEN v_who IS NOT NULL THEN format('%s님이 %s칩 상금을 가져갔습니다.', coalesce(v_name, '?'), v_pot) ELSE '핸드 종료' END);
      EXIT;
    END IF;

    IF EXISTS (
      SELECT 1 FROM jsonb_array_elements(v_players) p
       WHERE NOT coalesce((p->>'left')::boolean, false)
         AND NOT coalesce((v_pub->'players'->(p->>'id')->>'folded')::boolean, false)
         AND NOT coalesce((v_pub->'players'->(p->>'id')->>'all_in')::boolean, false)
         AND (NOT coalesce((v_pub->'players'->(p->>'id')->>'acted')::boolean, false)
              OR coalesce((v_pub->'players'->(p->>'id')->>'bet')::bigint, 0) < coalesce((v_pub->>'current_bet')::bigint, 0))
    ) THEN EXIT; END IF;

    v_dealer_seat := coalesce((v_pub->>'dealer_seat')::int, 0);
    v_bb := coalesce((v_pub->>'bb')::bigint, 1);

    IF v_phase = 'river' THEN
      v_board := coalesce(v_pub->'board', '[]'::jsonb);
      v_results := '[]'::jsonb; v_reveal := '{}'::jsonb; v_best := NULL; v_winners := ARRAY[]::text[];
      FOR v_pid, v_seat IN SELECT p->>'id', (p->>'seat')::int FROM jsonb_array_elements(v_players) p
                            WHERE NOT coalesce((p->>'left')::boolean, false)
                              AND NOT coalesce((v_pub->'players'->(p->>'id')->>'folded')::boolean, false)
                            ORDER BY (p->>'seat')::int LOOP
        v_cards := coalesce(v_sec->'hands'->v_pid, '[]'::jsonb) || v_board;
        v_s := public._gemu_mc_eval7(v_cards);
        v_reveal := jsonb_set(v_reveal, ARRAY[v_pid], coalesce(v_sec->'hands'->v_pid, '[]'::jsonb), true);
        v_results := v_results || jsonb_build_array(jsonb_build_object('player_id', v_pid, 'score', to_jsonb(v_s), 'hand_name', public._gemu_mc_hand_name(v_s), 'payout', 0));
        IF v_best IS NULL OR v_s > v_best THEN v_best := v_s; v_winners := ARRAY[v_pid];
        ELSIF v_s = v_best THEN v_winners := array_append(v_winners, v_pid); END IF;
      END LOOP;
      v_pot := coalesce((v_pub->>'pot')::bigint, 0);
      IF array_length(v_winners, 1) > 0 THEN
        v_share := v_pot / array_length(v_winners, 1);
        v_rem := v_pot % array_length(v_winners, 1);
        v_seq := coalesce((v_pub->>'seq')::int, 0);
        FOR v_i IN 1..array_length(v_winners, 1) LOOP
          v_payout := v_share + CASE WHEN v_i <= v_rem THEN 1 ELSE 0 END;
          IF v_payout > 0 THEN
            v_seq := v_seq + 1;
            v_req := md5('mc:' || p_room_id::text || ':pk:' || v_round || ':' || v_seq || ':' || v_winners[v_i] || ':win')::uuid;
            PERFORM public._gemu_mc_give(v_winners[v_i]::uuid, v_payout, v_req);
          END IF;
          v_results := (SELECT jsonb_agg(CASE WHEN r->>'player_id' = v_winners[v_i] THEN r || jsonb_build_object('payout', v_payout) ELSE r END) FROM jsonb_array_elements(v_results) r);
        END LOOP;
        v_pub := jsonb_set(v_pub, '{seq}', to_jsonb(v_seq));
      END IF;
      v_pub := v_pub || jsonb_build_object('phase', 'result', 'turn', NULL, 'turn_seat', NULL, 'pot', 0, 'results', v_results, 'reveal', v_reveal);
      v_pub := public._gemu_mc_log(v_pub, format('쇼다운! %s 승리 — %s (%s칩 상금)', (SELECT string_agg(p->>'nickname', ', ') FROM jsonb_array_elements(v_players) p WHERE p->>'id' = ANY(v_winners)), public._gemu_mc_hand_name(v_best), v_pot));
      EXIT;
    END IF;

    -- 다음 스트리트
    v_pub := jsonb_set(v_pub, '{phase}', to_jsonb(CASE v_phase WHEN 'preflop' THEN 'flop' WHEN 'flop' THEN 'turn' ELSE 'river' END));
    v_pub := jsonb_set(v_pub, '{current_bet}', to_jsonb(0::bigint));
    v_pub := jsonb_set(v_pub, '{min_raise}', to_jsonb(v_bb));
    v_pub := jsonb_set(v_pub, '{players}', (SELECT jsonb_object_agg(key, val || jsonb_build_object('bet', 0, 'acted', false)) FROM jsonb_each(coalesce(v_pub->'players', '{}'::jsonb)) AS t(key, val)));
    v_board := coalesce(v_pub->'board', '[]'::jsonb);
    IF v_pub->>'phase' = 'flop' THEN
      FOR v_i IN 1..3 LOOP
        v_d := public._gemu_mc_draw(v_sec); v_sec := v_d->'sec';
        v_board := v_board || jsonb_build_array(v_d->'card');
      END LOOP;
    ELSE
      v_d := public._gemu_mc_draw(v_sec); v_sec := v_d->'sec';
      v_board := v_board || jsonb_build_array(v_d->'card');
    END IF;
    v_pub := jsonb_set(v_pub, '{board}', v_board);
    v_pub := public._gemu_mc_log(v_pub, CASE v_pub->>'phase' WHEN 'flop' THEN '플롭 공개' WHEN 'turn' THEN '턴 공개' ELSE '리버 공개' END);

    SELECT p->>'id', (p->>'seat')::int INTO v_turn, v_turn_seat
      FROM jsonb_array_elements(v_players) p
     WHERE NOT coalesce((p->>'left')::boolean, false)
       AND NOT coalesce((v_pub->'players'->(p->>'id')->>'folded')::boolean, false)
       AND NOT coalesce((v_pub->'players'->(p->>'id')->>'all_in')::boolean, false)
     ORDER BY CASE WHEN (p->>'seat')::int > v_dealer_seat THEN (p->>'seat')::int ELSE (p->>'seat')::int + 100 END LIMIT 1;
    IF v_turn IS NOT NULL THEN
      v_pub := v_pub || jsonb_build_object('turn', v_turn, 'turn_seat', v_turn_seat);
      EXIT;
    END IF;
    -- 아무도 베팅할 수 없으면(전원 올인) 다음 스트리트로 계속
  END LOOP;
  RETURN jsonb_build_object('players', v_players, 'pub', v_pub, 'sec', v_sec, 'status', v_status, 'host', v_host);
END $$;

/* ---------- 3. 공개 RPC ---------- */

CREATE OR REPLACE FUNCTION public.gemu_mc_list_rooms(p_token text, p_game text DEFAULT NULL) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE u uuid := public._gemu_bank_user(p_token); v_max integer; v_rooms jsonb;
BEGIN
  IF p_game IS NOT NULL AND p_game NOT IN ('blackjack','poker') THEN RAISE EXCEPTION 'MC_BAD_GAME'; END IF;
  SELECT max_stake INTO v_max FROM public.game_casino_settings WHERE id = 1;
  SELECT coalesce(jsonb_agg(jsonb_build_object(
      'id', r.id, 'code', r.code, 'game', r.game, 'status', r.status, 'host_id', r.host_id,
      'host_nickname', (SELECT p->>'nickname' FROM jsonb_array_elements(r.players) p WHERE p->>'id' = r.host_id::text LIMIT 1),
      'max_players', r.max_players, 'player_count', jsonb_array_length(r.players),
      'min_bet', r.min_bet, 'max_bet', least(r.max_bet, coalesce(v_max, r.max_bet)),
      'created_at', r.created_at, 'updated_at', r.updated_at) ORDER BY r.created_at DESC), '[]'::jsonb)
    INTO v_rooms
    FROM (SELECT * FROM public.game_multi_casino_rooms
           WHERE status = 'waiting' AND (p_game IS NULL OR game = p_game)
             AND jsonb_array_length(players) < max_players
           ORDER BY created_at DESC LIMIT 30) r;
  RETURN jsonb_build_object('ok', true, 'rooms', v_rooms, 'max_stake', coalesce(v_max, 1500));
END $$;

CREATE OR REPLACE FUNCTION public.gemu_mc_create_room(p_token text, p_game text, p_max_players integer DEFAULT 4, p_min_bet bigint DEFAULT NULL, p_max_bet bigint DEFAULT NULL) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,extensions AS $$
DECLARE
  u uuid := public._gemu_bank_user(p_token);
  c public.game_casino_settings%ROWTYPE;
  v_max bigint; v_min bigint; v_code text; v_prof jsonb; v_room public.game_multi_casino_rooms%ROWTYPE;
BEGIN
  IF p_game IS NULL OR p_game NOT IN ('blackjack','poker') THEN RAISE EXCEPTION 'MC_BAD_GAME'; END IF;
  IF p_max_players IS NULL OR p_max_players NOT BETWEEN 2 AND 4 THEN RAISE EXCEPTION 'MC_BAD_PLAYERS'; END IF;
  PERFORM public._penalty_assert_casino_allowed(u);
  PERFORM public._pledge_assert_casino_allowed(u);
  PERFORM public._gemu_mc_assert_not_playing(u);
  SELECT * INTO c FROM public.game_casino_settings WHERE id = 1;
  v_max := c.max_stake;
  IF p_max_bet IS NOT NULL THEN v_max := LEAST(v_max, p_max_bet); END IF;
  IF v_max < 1 THEN RAISE EXCEPTION 'MC_BAD_BET'; END IF;
  v_min := coalesce(p_min_bet, CASE WHEN p_game = 'poker' THEN LEAST(10::bigint, GREATEST(1::bigint, v_max / 2)) ELSE LEAST(10::bigint, v_max) END);
  IF v_min < 1 OR v_min > v_max THEN RAISE EXCEPTION 'MC_BAD_BET'; END IF;
  IF p_game = 'poker' AND v_min * 2 > v_max THEN RAISE EXCEPTION 'MC_BAD_BET'; END IF;

  PERFORM public._gemu_mc_detach_waiting(u);
  LOOP
    v_code := public._gemu_mc_gen_code();
    EXIT WHEN NOT EXISTS (SELECT 1 FROM public.game_multi_casino_rooms WHERE code = v_code);
  END LOOP;
  v_prof := public._gemu_chat_profile(u);
  INSERT INTO public.game_multi_casino_rooms(code, game, host_id, status, max_players, min_bet, max_bet, players, public_state, secret_state)
  VALUES (v_code, p_game, u, 'waiting', p_max_players, v_min, v_max,
    jsonb_build_array(jsonb_build_object('id', u, 'nickname', v_prof->>'nickname', 'avatar', coalesce(v_prof->'avatar', '{}'::jsonb),
      'level', (v_prof->>'level')::bigint, 'seat', 0, 'ready', true, 'joined_at', now())),
    jsonb_build_object('phase', 'waiting', 'round', 0, 'turn', NULL, 'turn_seat', NULL, 'log', jsonb_build_array(jsonb_build_object('t', to_char(now() AT TIME ZONE 'Asia/Seoul', 'HH24:MI:SS'), 'text', format('%s님이 방을 만들었습니다.', v_prof->>'nickname')))),
    '{}'::jsonb)
  RETURNING * INTO v_room;
  RETURN public._gemu_mc_state_json(v_room, u);
END $$;

CREATE OR REPLACE FUNCTION public.gemu_mc_join_room(p_token text, p_code text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,extensions AS $$
DECLARE
  u uuid := public._gemu_bank_user(p_token);
  v_code text; r public.game_multi_casino_rooms%ROWTYPE; v_prof jsonb; v_seat int;
BEGIN
  v_code := upper(btrim(coalesce(p_code, '')));
  IF length(v_code) <> 6 THEN RAISE EXCEPTION 'MC_BAD_CODE'; END IF;
  PERFORM public._penalty_assert_casino_allowed(u);
  PERFORM public._pledge_assert_casino_allowed(u);
  SELECT * INTO r FROM public.game_multi_casino_rooms WHERE code = v_code FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'MC_ROOM_NOT_FOUND'; END IF;
  IF EXISTS (SELECT 1 FROM jsonb_array_elements(r.players) p WHERE p->>'id' = u::text) THEN
    RETURN public._gemu_mc_state_json(r, u);
  END IF;
  IF r.status <> 'waiting' THEN RAISE EXCEPTION 'MC_ROOM_NOT_WAITING'; END IF;
  IF jsonb_array_length(r.players) >= r.max_players THEN RAISE EXCEPTION 'MC_ROOM_FULL'; END IF;
  PERFORM public._gemu_mc_assert_not_playing(u);
  PERFORM public._gemu_mc_detach_waiting(u, r.id);
  -- 남은 좌석 중 가장 작은 번호
  SELECT s INTO v_seat FROM generate_series(0, r.max_players - 1) AS s
   WHERE NOT EXISTS (SELECT 1 FROM jsonb_array_elements(r.players) p WHERE (p->>'seat')::int = s)
   ORDER BY s LIMIT 1;
  IF v_seat IS NULL THEN RAISE EXCEPTION 'MC_ROOM_FULL'; END IF;
  v_prof := public._gemu_chat_profile(u);
  r.players := r.players || jsonb_build_array(jsonb_build_object('id', u, 'nickname', v_prof->>'nickname', 'avatar', coalesce(v_prof->'avatar', '{}'::jsonb),
    'level', (v_prof->>'level')::bigint, 'seat', v_seat, 'ready', false, 'joined_at', now()));
  r.public_state := public._gemu_mc_log(coalesce(r.public_state, '{}'::jsonb), format('%s님이 입장했습니다.', v_prof->>'nickname'));
  UPDATE public.game_multi_casino_rooms SET players = r.players, public_state = r.public_state, updated_at = now() WHERE id = r.id RETURNING * INTO r;
  RETURN public._gemu_mc_state_json(r, u);
END $$;

CREATE OR REPLACE FUNCTION public.gemu_mc_quick_match(p_token text, p_game text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE u uuid := public._gemu_bank_user(p_token); r public.game_multi_casino_rooms%ROWTYPE;
BEGIN
  IF p_game IS NULL OR p_game NOT IN ('blackjack','poker') THEN RAISE EXCEPTION 'MC_BAD_GAME'; END IF;
  PERFORM public._penalty_assert_casino_allowed(u);
  PERFORM public._pledge_assert_casino_allowed(u);
  SELECT * INTO r FROM public.game_multi_casino_rooms
   WHERE status = 'waiting' AND game = p_game AND EXISTS (SELECT 1 FROM jsonb_array_elements(players) p WHERE p->>'id' = u::text)
   ORDER BY updated_at DESC LIMIT 1;
  IF FOUND THEN RETURN public._gemu_mc_state_json(r, u); END IF;
  PERFORM public._gemu_mc_assert_not_playing(u);
  SELECT * INTO r FROM public.game_multi_casino_rooms
   WHERE status = 'waiting' AND game = p_game AND jsonb_array_length(players) < max_players
   ORDER BY jsonb_array_length(players) DESC, created_at ASC LIMIT 1 FOR UPDATE;
  IF FOUND THEN RETURN public.gemu_mc_join_room(p_token, r.code); END IF;
  RETURN public.gemu_mc_create_room(p_token, p_game, 4);
END $$;

CREATE OR REPLACE FUNCTION public.gemu_mc_state(p_token text, p_room_id uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE u uuid := public._gemu_bank_user(p_token); r public.game_multi_casino_rooms%ROWTYPE;
BEGIN
  SELECT * INTO r FROM public.game_multi_casino_rooms WHERE id = p_room_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'MC_ROOM_NOT_FOUND'; END IF;
  IF NOT EXISTS (SELECT 1 FROM jsonb_array_elements(r.players) p WHERE p->>'id' = u::text) THEN RAISE EXCEPTION 'MC_NOT_IN_ROOM'; END IF;
  RETURN public._gemu_mc_state_json(r, u);
END $$;

CREATE OR REPLACE FUNCTION public.gemu_mc_action(p_token text, p_room_id uuid, p_action text, p_payload jsonb DEFAULT '{}'::jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,extensions AS $$
DECLARE
  u uuid := public._gemu_bank_user(p_token);
  r public.game_multi_casino_rooms%ROWTYPE;
  c public.game_casino_settings%ROWTYPE;
  v_idx int; v_players jsonb; v_pub jsonb; v_sec jsonb; v_status text; v_host uuid;
  v_eff_max bigint; v_seq int; v_req uuid; v_amt bigint; v_bet bigint; v_chips bigint;
  v_d jsonb; v_hand jsonb; v_total int; v_pstat text;
  v_pid text; v_seat int; v_my_seat int; v_next text; v_next_seat int;
  v_dealer jsonb; v_dtotal int; v_res text; v_payout bigint; v_results jsonb;
  v_dealer_up jsonb; v_pbj boolean; v_dbj boolean; v_ptotal int;
  v_nick text; v_prog jsonb; v_round int; v_sb bigint; v_bb bigint;
  v_to_call bigint; v_need bigint; v_old_cb bigint; v_txt text;
BEGIN
  IF p_action IS NULL OR p_action NOT IN ('ready','start','bet','hit','stand','double','next_round','check','call','raise','fold') THEN
    RAISE EXCEPTION 'MC_BAD_ACTION';
  END IF;
  SELECT * INTO r FROM public.game_multi_casino_rooms WHERE id = p_room_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'MC_ROOM_NOT_FOUND'; END IF;
  SELECT * INTO c FROM public.game_casino_settings WHERE id = 1;
  v_eff_max := LEAST(r.max_bet, c.max_stake);
  SELECT (t.ord - 1)::int INTO v_idx FROM jsonb_array_elements(r.players) WITH ORDINALITY t(p, ord) WHERE t.p->>'id' = u::text LIMIT 1;
  IF v_idx IS NULL OR coalesce((r.players->v_idx->>'left')::boolean, false) THEN RAISE EXCEPTION 'MC_NOT_IN_ROOM'; END IF;
  v_players := r.players; v_pub := coalesce(r.public_state, '{}'::jsonb); v_sec := coalesce(r.secret_state, '{}'::jsonb);
  v_status := r.status; v_host := r.host_id;
  v_my_seat := (v_players->v_idx->>'seat')::int;
  v_nick := v_players->v_idx->>'nickname';
  v_round := coalesce((v_pub->>'round')::int, 0);
  p_payload := coalesce(p_payload, '{}'::jsonb);

  /* ---------- 공통: 준비 토글 ---------- */
  IF p_action = 'ready' THEN
    IF v_status <> 'waiting' THEN RAISE EXCEPTION 'MC_BAD_PHASE'; END IF;
    v_players := jsonb_set(v_players, ARRAY[v_idx::text], (v_players->v_idx) || jsonb_build_object('ready', NOT coalesce((v_players->v_idx->>'ready')::boolean, false)));
    v_pub := public._gemu_mc_log(v_pub, format('%s님이 %s했습니다.', v_nick, CASE WHEN (v_players->v_idx->>'ready')::boolean THEN '준비 완료' ELSE '준비 취소' END));
    UPDATE public.game_multi_casino_rooms SET players = v_players, public_state = v_pub, updated_at = now() WHERE id = r.id RETURNING * INTO r;
    RETURN public._gemu_mc_state_json(r, u);
  END IF;

  /* ---------- 공통: 시작 (방장 · 2인 이상 · 다른 참가자 전원 준비) ---------- */
  IF p_action = 'start' THEN
    IF v_host <> u THEN RAISE EXCEPTION 'MC_HOST_ONLY'; END IF;
    IF v_status <> 'waiting' THEN RAISE EXCEPTION 'MC_BAD_PHASE'; END IF;
    IF jsonb_array_length(v_players) < 2 THEN RAISE EXCEPTION 'MC_NEED_PLAYERS'; END IF;
    IF EXISTS (SELECT 1 FROM jsonb_array_elements(v_players) p WHERE p->>'id' <> u::text AND NOT coalesce((p->>'ready')::boolean, false)) THEN
      RAISE EXCEPTION 'MC_NOT_ALL_READY';
    END IF;
    PERFORM public._penalty_assert_casino_allowed(u);
    PERFORM public._pledge_assert_casino_allowed(u);
    v_status := 'playing';
    IF r.game = 'blackjack' THEN
      v_pub := jsonb_build_object('phase', 'betting', 'round', 1, 'turn', NULL, 'turn_seat', NULL,
        'dealer_up', NULL, 'dealer', NULL, 'dealer_total', NULL, 'results', NULL,
        'players', (SELECT jsonb_object_agg(p->>'id', jsonb_build_object('bet', 0, 'status', 'waiting_bet', 'total', 0, 'cards', '[]'::jsonb, 'result', NULL, 'payout', 0))
                      FROM jsonb_array_elements(v_players) p));
      v_pub := public._gemu_mc_log(v_pub, '블랙잭 시작! 각자 참가비를 내세요.');
      v_sec := jsonb_build_object('deck', '[]'::jsonb, 'hands', '{}'::jsonb, 'dealer_hole', NULL);
    ELSE
      SELECT min((p->>'seat')::int) INTO v_seat FROM jsonb_array_elements(v_players) p WHERE NOT coalesce((p->>'left')::boolean, false);
      v_sb := r.min_bet; v_bb := r.min_bet * 2;
      v_prog := public._gemu_mc_poker_start_hand(r.id, v_players, 1, v_seat, v_sb, v_bb);
      v_pub := v_prog->'pub'; v_sec := v_prog->'sec';
    END IF;
    UPDATE public.game_multi_casino_rooms SET players = v_players, public_state = v_pub, secret_state = v_sec, status = v_status, host_id = v_host, updated_at = now()
     WHERE id = r.id RETURNING * INTO r;
    RETURN public._gemu_mc_state_json(r, u);
  END IF;

  /* ---------- 공통: 다음 라운드 (결과 화면 · 방장) ---------- */
  IF p_action = 'next_round' THEN
    IF v_status <> 'playing' OR coalesce(v_pub->>'phase', '') <> 'result' THEN RAISE EXCEPTION 'MC_BAD_PHASE'; END IF;
    IF v_host <> u THEN RAISE EXCEPTION 'MC_HOST_ONLY'; END IF;
    v_players := coalesce((SELECT jsonb_agg(p ORDER BY (p->>'seat')::int) FROM jsonb_array_elements(v_players) p WHERE NOT coalesce((p->>'left')::boolean, false)), '[]'::jsonb);
    IF jsonb_array_length(v_players) < 2 THEN
      IF jsonb_array_length(v_players) = 0 THEN
        DELETE FROM public.game_multi_casino_rooms WHERE id = r.id;
        RETURN jsonb_build_object('ok', true, 'room_closed', true);
      END IF;
      v_host := (v_players->0->>'id')::uuid;
      v_status := 'waiting';
      v_players := (SELECT jsonb_agg(p || jsonb_build_object('ready', false)) FROM jsonb_array_elements(v_players) p);
      v_pub := jsonb_build_object('phase', 'waiting', 'round', 0, 'turn', NULL, 'turn_seat', NULL, 'log', coalesce(v_pub->'log', '[]'::jsonb));
      v_sec := '{}'::jsonb;
      UPDATE public.game_multi_casino_rooms SET players = v_players, public_state = v_pub, secret_state = v_sec, status = v_status, host_id = v_host, updated_at = now()
       WHERE id = r.id RETURNING * INTO r;
      RETURN public._gemu_mc_state_json(r, u);
    END IF;
    v_round := v_round + 1;
    IF r.game = 'blackjack' THEN
      v_pub := jsonb_build_object('phase', 'betting', 'round', v_round, 'turn', NULL, 'turn_seat', NULL,
        'dealer_up', NULL, 'dealer', NULL, 'dealer_total', NULL, 'results', NULL,
        'players', (SELECT jsonb_object_agg(p->>'id', jsonb_build_object('bet', 0, 'status', 'waiting_bet', 'total', 0, 'cards', '[]'::jsonb, 'result', NULL, 'payout', 0))
                      FROM jsonb_array_elements(v_players) p));
      v_pub := public._gemu_mc_log(v_pub, format('%s라운드 — 참가비를 내세요.', v_round));
      v_sec := jsonb_build_object('deck', '[]'::jsonb, 'hands', '{}'::jsonb, 'dealer_hole', NULL);
    ELSE
      v_sb := r.min_bet; v_bb := r.min_bet * 2;
      v_prog := public._gemu_mc_poker_start_hand(r.id, v_players, v_round, coalesce((v_pub->>'dealer_seat')::int, 0) + 1, v_sb, v_bb);
      v_pub := v_prog->'pub'; v_sec := v_prog->'sec';
    END IF;
    UPDATE public.game_multi_casino_rooms SET players = v_players, public_state = v_pub, secret_state = v_sec, status = v_status, host_id = v_host, updated_at = now()
     WHERE id = r.id RETURNING * INTO r;
    RETURN public._gemu_mc_state_json(r, u);
  END IF;

  /* =========================================================
     블랙잭
     ========================================================= */
  IF r.game = 'blackjack' THEN
    IF p_action = 'bet' THEN
      IF v_status <> 'playing' OR coalesce(v_pub->>'phase', '') <> 'betting' THEN RAISE EXCEPTION 'MC_BAD_PHASE'; END IF;
      IF coalesce((v_pub->'players'->u::text->>'bet')::bigint, 0) > 0 THEN RAISE EXCEPTION 'MC_ALREADY_BET'; END IF;
      BEGIN v_amt := (p_payload->>'amount')::bigint; EXCEPTION WHEN OTHERS THEN RAISE EXCEPTION 'MC_BAD_BET'; END;
      IF v_amt IS NULL OR v_amt < r.min_bet OR v_amt > v_eff_max THEN
        RAISE EXCEPTION 'MC_BET_LIMIT: 참가비는 %~%칩 사이여야 합니다.', r.min_bet, v_eff_max;
      END IF;
      PERFORM public._penalty_assert_casino_allowed(u);
      PERFORM public._pledge_assert_casino_allowed(u);
      INSERT INTO public.game_casino_wallets(profile_id) VALUES(u) ON CONFLICT (profile_id) DO NOTHING;
      SELECT chips INTO v_chips FROM public.game_casino_wallets WHERE profile_id = u FOR UPDATE;
      IF coalesce(v_chips, 0) < v_amt THEN RAISE EXCEPTION 'CASINO_NO_CHIPS'; END IF;
      v_req := md5('mc:' || r.id::text || ':bj:' || v_round || ':' || u::text || ':stake1')::uuid;
      PERFORM public._gemu_mc_take(u, v_amt, v_req);
      v_pub := jsonb_set(v_pub, ARRAY['players', u::text], (v_pub->'players'->u::text) || jsonb_build_object('bet', v_amt, 'status', 'bet'));
      v_pub := public._gemu_mc_log(v_pub, format('%s님이 %s칩 참가비를 냈습니다.', v_nick, v_amt));
      IF NOT EXISTS (SELECT 1 FROM jsonb_array_elements(v_players) p
                      WHERE NOT coalesce((p->>'left')::boolean, false)
                        AND coalesce((v_pub->'players'->(p->>'id')->>'bet')::bigint, 0) <= 0) THEN
        -- 전원 베팅 완료 → 카드 배분
        v_sec := jsonb_build_object('deck', public._gemu_mc_shuffled_deck(6), 'hands', '{}'::jsonb, 'dealer_hole', NULL);
        FOR v_pid, v_seat IN SELECT p->>'id', (p->>'seat')::int FROM jsonb_array_elements(v_players) p
                              WHERE NOT coalesce((p->>'left')::boolean, false) ORDER BY (p->>'seat')::int LOOP
          v_d := public._gemu_mc_draw(v_sec); v_sec := v_d->'sec';
          v_hand := jsonb_build_array(v_d->'card');
          v_d := public._gemu_mc_draw(v_sec); v_sec := v_d->'sec';
          v_hand := v_hand || jsonb_build_array(v_d->'card');
          v_sec := jsonb_set(v_sec, ARRAY['hands', v_pid], v_hand, true);
          v_total := public._gemu_mc_bj_total(v_hand);
          v_pstat := CASE WHEN v_total = 21 THEN 'blackjack' ELSE 'playing' END;
          v_pub := jsonb_set(v_pub, ARRAY['players', v_pid], (v_pub->'players'->v_pid) || jsonb_build_object('cards', v_hand, 'total', v_total, 'status', v_pstat));
        END LOOP;
        v_d := public._gemu_mc_draw(v_sec); v_dealer_up := v_d->'card'; v_sec := v_d->'sec';
        v_d := public._gemu_mc_draw(v_sec); v_sec := jsonb_set(v_sec, '{dealer_hole}', v_d->'card', true);
        v_pub := jsonb_set(v_pub, '{dealer_up}', v_dealer_up, true);
        v_pub := public._gemu_mc_log(v_pub, '딜러와 카드를 나눴습니다.');
        v_pub := public._gemu_mc_bj_next(v_players, v_pub, -1);
        IF v_pub->>'phase' = 'dealer' THEN
          v_prog := public._gemu_mc_bj_resolve(r.id, v_players, v_pub, v_sec);
          v_pub := v_prog->'pub'; v_sec := v_prog->'sec';
        END IF;
      END IF;
      UPDATE public.game_multi_casino_rooms SET players = v_players, public_state = v_pub, secret_state = v_sec, status = v_status, host_id = v_host, updated_at = now()
       WHERE id = r.id RETURNING * INTO r;
      RETURN public._gemu_mc_state_json(r, u);
    END IF;

    IF p_action IN ('hit', 'stand', 'double') THEN
      IF v_status <> 'playing' OR coalesce(v_pub->>'phase', '') <> 'playing' THEN RAISE EXCEPTION 'MC_BAD_PHASE'; END IF;
      IF (v_pub->>'turn') IS DISTINCT FROM u::text THEN RAISE EXCEPTION 'MC_NOT_YOUR_TURN'; END IF;
      v_hand := coalesce(v_sec->'hands'->u::text, '[]'::jsonb);
      v_bet := coalesce((v_pub->'players'->u::text->>'bet')::bigint, 0);
      IF p_action = 'double' THEN
        IF jsonb_array_length(v_hand) <> 2 THEN RAISE EXCEPTION 'MC_CANNOT_DOUBLE'; END IF;
        IF v_bet * 2 > v_eff_max THEN RAISE EXCEPTION 'MC_BET_LIMIT: 더블다운은 최대 %칩까지입니다.', v_eff_max; END IF;
        PERFORM public._penalty_assert_casino_allowed(u);
        PERFORM public._pledge_assert_casino_allowed(u);
        SELECT coalesce(chips, 0) INTO v_chips FROM public.game_casino_wallets WHERE profile_id = u FOR UPDATE;
        IF v_chips < v_bet THEN RAISE EXCEPTION 'CASINO_NO_CHIPS'; END IF;
        v_req := md5('mc:' || r.id::text || ':bj:' || v_round || ':' || u::text || ':stake2')::uuid;
        PERFORM public._gemu_mc_take(u, v_bet, v_req);
        v_bet := v_bet * 2;
        v_d := public._gemu_mc_draw(v_sec); v_sec := v_d->'sec';
        v_hand := v_hand || jsonb_build_array(v_d->'card');
        v_sec := jsonb_set(v_sec, ARRAY['hands', u::text], v_hand, true);
        v_total := public._gemu_mc_bj_total(v_hand);
        v_pstat := CASE WHEN v_total > 21 THEN 'bust' ELSE 'stand' END;
        v_pub := jsonb_set(v_pub, ARRAY['players', u::text], (v_pub->'players'->u::text) || jsonb_build_object('bet', v_bet, 'cards', v_hand, 'total', v_total, 'status', v_pstat));
        v_pub := public._gemu_mc_log(v_pub, format('%s님 더블다운 %s칩 → %s', v_nick, v_bet, CASE WHEN v_total > 21 THEN '버스트' ELSE v_total::text END));
        v_pub := public._gemu_mc_bj_next(v_players, v_pub, v_my_seat);
      ELSIF p_action = 'hit' THEN
        v_d := public._gemu_mc_draw(v_sec); v_sec := v_d->'sec';
        v_hand := v_hand || jsonb_build_array(v_d->'card');
        v_sec := jsonb_set(v_sec, ARRAY['hands', u::text], v_hand, true);
        v_total := public._gemu_mc_bj_total(v_hand);
        v_pstat := CASE WHEN v_total > 21 THEN 'bust' WHEN v_total = 21 THEN 'stand' ELSE 'playing' END;
        v_pub := jsonb_set(v_pub, ARRAY['players', u::text], (v_pub->'players'->u::text) || jsonb_build_object('cards', v_hand, 'total', v_total, 'status', v_pstat));
        v_pub := public._gemu_mc_log(v_pub, format('%s님 히트 → %s%s', v_nick, CASE WHEN v_total > 21 THEN '버스트' ELSE v_total::text END, CASE WHEN v_total = 21 THEN ' (스탠드)' ELSE '' END));
        IF v_pstat <> 'playing' THEN v_pub := public._gemu_mc_bj_next(v_players, v_pub, v_my_seat); END IF;
      ELSE -- stand
        v_total := public._gemu_mc_bj_total(v_hand);
        v_pub := jsonb_set(v_pub, ARRAY['players', u::text], (v_pub->'players'->u::text) || jsonb_build_object('status', 'stand', 'total', v_total));
        v_pub := public._gemu_mc_log(v_pub, format('%s님 스탠드 (%s)', v_nick, v_total));
        v_pub := public._gemu_mc_bj_next(v_players, v_pub, v_my_seat);
      END IF;
      IF v_pub->>'phase' = 'dealer' THEN
        v_prog := public._gemu_mc_bj_resolve(r.id, v_players, v_pub, v_sec);
        v_pub := v_prog->'pub'; v_sec := v_prog->'sec';
      END IF;
      UPDATE public.game_multi_casino_rooms SET players = v_players, public_state = v_pub, secret_state = v_sec, status = v_status, host_id = v_host, updated_at = now()
       WHERE id = r.id RETURNING * INTO r;
      RETURN public._gemu_mc_state_json(r, u);
    END IF;

    RAISE EXCEPTION 'MC_BAD_ACTION';
  END IF;

  /* =========================================================
     포커 (텍사스 홀덤)
     ========================================================= */
  IF p_action IN ('check', 'call', 'raise', 'fold') THEN
    IF v_status <> 'playing' OR coalesce(v_pub->>'phase', '') NOT IN ('preflop', 'flop', 'turn', 'river') THEN RAISE EXCEPTION 'MC_BAD_PHASE'; END IF;
    IF (v_pub->>'turn') IS DISTINCT FROM u::text THEN RAISE EXCEPTION 'MC_NOT_YOUR_TURN'; END IF;
    v_to_call := coalesce((v_pub->>'current_bet')::bigint, 0) - coalesce((v_pub->'players'->u::text->>'bet')::bigint, 0);

    IF p_action = 'check' THEN
      IF v_to_call > 0 THEN RAISE EXCEPTION 'MC_CANNOT_CHECK'; END IF;
      v_pub := jsonb_set(v_pub, ARRAY['players', u::text], (v_pub->'players'->u::text) || jsonb_build_object('acted', true));
      v_pub := public._gemu_mc_log(v_pub, format('%s님 체크', v_nick));
    ELSIF p_action = 'call' THEN
      IF v_to_call <= 0 THEN
        v_pub := jsonb_set(v_pub, ARRAY['players', u::text], (v_pub->'players'->u::text) || jsonb_build_object('acted', true));
        v_pub := public._gemu_mc_log(v_pub, format('%s님 체크', v_nick));
      ELSE
        PERFORM public._penalty_assert_casino_allowed(u);
        PERFORM public._pledge_assert_casino_allowed(u);
        SELECT coalesce(chips, 0) INTO v_chips FROM public.game_casino_wallets WHERE profile_id = u FOR UPDATE;
        v_amt := LEAST(v_to_call, coalesce(v_chips, 0));
        IF v_amt <= 0 THEN RAISE EXCEPTION 'CASINO_NO_CHIPS'; END IF;
        v_seq := coalesce((v_pub->>'seq')::int, 0) + 1;
        v_pub := jsonb_set(v_pub, '{seq}', to_jsonb(v_seq));
        v_req := md5('mc:' || r.id::text || ':pk:' || v_round || ':' || v_seq || ':' || u::text || ':call')::uuid;
        PERFORM public._gemu_mc_take(u, v_amt, v_req);
        v_pub := jsonb_set(v_pub, '{pot}', to_jsonb(coalesce((v_pub->>'pot')::bigint, 0) + v_amt));
        v_pub := jsonb_set(v_pub, ARRAY['players', u::text], (v_pub->'players'->u::text) || jsonb_build_object(
          'bet', coalesce((v_pub->'players'->u::text->>'bet')::bigint, 0) + v_amt, 'acted', true,
          'all_in', (v_amt < v_to_call) OR coalesce((v_pub->'players'->u::text->>'all_in')::boolean, false)));
        v_pub := public._gemu_mc_log(v_pub, format('%s님 콜 %s칩%s', v_nick, v_amt, CASE WHEN v_amt < v_to_call THEN ' (올인)' ELSE '' END));
      END IF;
    ELSIF p_action = 'raise' THEN
      BEGIN v_amt := (p_payload->>'amount')::bigint; EXCEPTION WHEN OTHERS THEN RAISE EXCEPTION 'MC_BAD_RAISE'; END;
      v_old_cb := coalesce((v_pub->>'current_bet')::bigint, 0);
      v_need := v_amt - coalesce((v_pub->'players'->u::text->>'bet')::bigint, 0);
      IF v_amt IS NULL OR v_amt <= v_old_cb THEN RAISE EXCEPTION 'MC_BAD_RAISE'; END IF;
      IF v_amt > v_eff_max THEN RAISE EXCEPTION 'MC_BET_LIMIT: 최대 %칩까지 올릴 수 있습니다.', v_eff_max; END IF;
      IF (v_amt - v_old_cb) < coalesce((v_pub->>'min_raise')::bigint, 0) THEN
        RAISE EXCEPTION 'MC_MIN_RAISE: 최소 %칩 이상 올려야 합니다.', coalesce((v_pub->>'min_raise')::bigint, 0);
      END IF;
      PERFORM public._penalty_assert_casino_allowed(u);
      PERFORM public._pledge_assert_casino_allowed(u);
      SELECT coalesce(chips, 0) INTO v_chips FROM public.game_casino_wallets WHERE profile_id = u FOR UPDATE;
      IF v_chips < v_need THEN RAISE EXCEPTION 'CASINO_NO_CHIPS'; END IF;
      v_seq := coalesce((v_pub->>'seq')::int, 0) + 1;
      v_pub := jsonb_set(v_pub, '{seq}', to_jsonb(v_seq));
      v_req := md5('mc:' || r.id::text || ':pk:' || v_round || ':' || v_seq || ':' || u::text || ':raise')::uuid;
      PERFORM public._gemu_mc_take(u, v_need, v_req);
      v_pub := jsonb_set(v_pub, '{pot}', to_jsonb(coalesce((v_pub->>'pot')::bigint, 0) + v_need));
      v_pub := jsonb_set(v_pub, '{current_bet}', to_jsonb(v_amt));
      v_pub := jsonb_set(v_pub, '{min_raise}', to_jsonb(v_amt - v_old_cb));
      v_pub := jsonb_set(v_pub, '{players}', (SELECT jsonb_object_agg(key,
          CASE WHEN key = u::text THEN val || jsonb_build_object('bet', v_amt, 'acted', true, 'all_in', (v_need = v_chips))
          ELSE val || jsonb_build_object('acted', coalesce((val->>'all_in')::boolean, false)) END)
        FROM jsonb_each(coalesce(v_pub->'players', '{}'::jsonb)) AS t(key, val)));
      v_pub := public._gemu_mc_log(v_pub, format('%s님 레이즈 → %s칩', v_nick, v_amt));
    ELSE -- fold
      v_pub := jsonb_set(v_pub, ARRAY['players', u::text], (v_pub->'players'->u::text) || jsonb_build_object('folded', true, 'acted', true));
      v_pub := public._gemu_mc_log(v_pub, format('%s님 폴드', v_nick));
    END IF;

    -- 다음 차례(아직 스트리트가 안 끝났을 때). 라운드가 끝나면 _gemu_mc_poker_progress 가 새로 지정한다.
    SELECT p->>'id', (p->>'seat')::int INTO v_next, v_next_seat
      FROM jsonb_array_elements(v_players) p
     WHERE NOT coalesce((p->>'left')::boolean, false)
       AND NOT coalesce((v_pub->'players'->(p->>'id')->>'folded')::boolean, false)
       AND NOT coalesce((v_pub->'players'->(p->>'id')->>'all_in')::boolean, false)
     ORDER BY CASE WHEN (p->>'seat')::int > v_my_seat THEN (p->>'seat')::int ELSE (p->>'seat')::int + 100 END LIMIT 1;
    v_pub := v_pub || jsonb_build_object('turn', v_next, 'turn_seat', v_next_seat);

    v_prog := public._gemu_mc_poker_progress(r.id, v_players, v_pub, v_sec, v_status, v_host);
    v_players := v_prog->'players'; v_pub := v_prog->'pub'; v_sec := v_prog->'sec'; v_status := v_prog->>'status'; v_host := (v_prog->>'host')::uuid;
    UPDATE public.game_multi_casino_rooms SET players = v_players, public_state = v_pub, secret_state = v_sec, status = v_status, host_id = v_host, updated_at = now()
     WHERE id = r.id RETURNING * INTO r;
    RETURN public._gemu_mc_state_json(r, u);
  END IF;

  RAISE EXCEPTION 'MC_BAD_ACTION';
END $$;

CREATE OR REPLACE FUNCTION public.gemu_mc_leave_room(p_token text, p_room_id uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,extensions AS $$
DECLARE
  u uuid := public._gemu_bank_user(p_token);
  r public.game_multi_casino_rooms%ROWTYPE;
  v_idx int; v_players jsonb; v_pub jsonb; v_sec jsonb; v_status text; v_host uuid;
  v_nick text; v_my_seat int; v_bet bigint; v_req uuid; v_prog jsonb; v_pid text;
  v_next text; v_next_seat int; v_round int;
BEGIN
  SELECT * INTO r FROM public.game_multi_casino_rooms WHERE id = p_room_id FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok', true, 'left', true, 'room_closed', true); END IF;
  SELECT (t.ord - 1)::int INTO v_idx FROM jsonb_array_elements(r.players) WITH ORDINALITY t(p, ord) WHERE t.p->>'id' = u::text LIMIT 1;
  IF v_idx IS NULL THEN RETURN jsonb_build_object('ok', true, 'left', true); END IF;
  v_players := r.players; v_pub := coalesce(r.public_state, '{}'::jsonb); v_sec := coalesce(r.secret_state, '{}'::jsonb);
  v_status := r.status; v_host := r.host_id;
  v_nick := v_players->v_idx->>'nickname'; v_my_seat := (v_players->v_idx->>'seat')::int;
  v_round := coalesce((v_pub->>'round')::int, 0);

  /* 대기 중 / 종료된 방: 바로 제거 (호스트가 나가면 다음 사람이 호스트) */
  IF v_status IN ('waiting', 'finished') THEN
    v_players := coalesce((SELECT jsonb_agg(p ORDER BY (p->>'seat')::int) FROM jsonb_array_elements(v_players) p WHERE p->>'id' <> u::text), '[]'::jsonb);
    IF jsonb_array_length(v_players) = 0 THEN
      DELETE FROM public.game_multi_casino_rooms WHERE id = r.id;
      RETURN jsonb_build_object('ok', true, 'left', true, 'room_closed', true);
    END IF;
    IF v_host = u THEN v_host := (v_players->0->>'id')::uuid; END IF;
    UPDATE public.game_multi_casino_rooms SET players = v_players, host_id = v_host, updated_at = now() WHERE id = r.id;
    RETURN jsonb_build_object('ok', true, 'left', true, 'room_closed', false, 'host_id', v_host);
  END IF;

  /* ---------- 블랙잭 ---------- */
  IF r.game = 'blackjack' THEN
    IF coalesce(v_pub->>'phase', '') = 'betting' THEN
      v_bet := coalesce((v_pub->'players'->u::text->>'bet')::bigint, 0);
      IF v_bet > 0 THEN
        v_req := md5('mc:' || r.id::text || ':bj:' || v_round || ':' || u::text || ':refund')::uuid;
        PERFORM public._gemu_mc_give(u, v_bet, v_req);
      END IF;
      v_players := coalesce((SELECT jsonb_agg(p ORDER BY (p->>'seat')::int) FROM jsonb_array_elements(v_players) p WHERE p->>'id' <> u::text), '[]'::jsonb);
      v_pub := jsonb_set(v_pub, '{players}', coalesce((SELECT jsonb_object_agg(key, val) FROM jsonb_each(v_pub->'players') AS t(key, val) WHERE key <> u::text), '{}'::jsonb));
      v_sec := jsonb_set(v_sec, '{hands}', coalesce((SELECT jsonb_object_agg(key, val) FROM jsonb_each(coalesce(v_sec->'hands', '{}'::jsonb)) AS t(key, val) WHERE key <> u::text), '{}'::jsonb));
      IF jsonb_array_length(v_players) = 0 THEN
        DELETE FROM public.game_multi_casino_rooms WHERE id = r.id;
        RETURN jsonb_build_object('ok', true, 'left', true, 'room_closed', true);
      END IF;
      -- 남은 사람이 전부 베팅을 마친 상태면 그 라운드를 취소(전원 환불)해 혼자 딜되는 일을 막는다
      IF NOT EXISTS (SELECT 1 FROM jsonb_array_elements(v_players) p WHERE coalesce((v_pub->'players'->(p->>'id')->>'bet')::bigint, 0) <= 0) THEN
        FOR v_pid IN SELECT p->>'id' FROM jsonb_array_elements(v_players) p LOOP
          v_bet := coalesce((v_pub->'players'->v_pid->>'bet')::bigint, 0);
          IF v_bet > 0 THEN
            v_req := md5('mc:' || r.id::text || ':bj:' || v_round || ':' || v_pid || ':refund')::uuid;
            PERFORM public._gemu_mc_give(v_pid::uuid, v_bet, v_req);
            v_pub := jsonb_set(v_pub, ARRAY['players', v_pid], (v_pub->'players'->v_pid) || jsonb_build_object('bet', 0, 'status', 'waiting_bet'));
          END IF;
        END LOOP;
      END IF;
      IF v_host = u THEN v_host := (v_players->0->>'id')::uuid; END IF;
      v_pub := public._gemu_mc_log(v_pub, format('%s님이 방을 나갔습니다.', v_nick));
      UPDATE public.game_multi_casino_rooms SET players = v_players, public_state = v_pub, secret_state = v_sec, host_id = v_host, updated_at = now() WHERE id = r.id;
      RETURN jsonb_build_object('ok', true, 'left', true, 'room_closed', false, 'host_id', v_host);
    END IF;

    -- 카드 진행 중이거나 결과 화면: 손패는 그대로 두고 나간 표시(자동 스탠드) → 정산에는 포함된다
    IF coalesce(v_pub->>'phase', '') <> 'result' THEN
      v_pub := jsonb_set(v_pub, ARRAY['players', u::text], (v_pub->'players'->u::text) || jsonb_build_object('status',
        CASE WHEN (v_pub->'players'->u::text->>'status') = 'playing' THEN 'stand' ELSE (v_pub->'players'->u::text->>'status') END));
    END IF;
    v_players := jsonb_set(v_players, ARRAY[v_idx::text], (v_players->v_idx) || jsonb_build_object('left', true));
    IF coalesce(v_pub->>'phase', '') = 'playing' AND v_pub->>'turn' = u::text THEN
      v_pub := public._gemu_mc_bj_next(v_players, v_pub, v_my_seat);
    END IF;
    IF coalesce(v_pub->>'phase', '') IN ('playing', 'dealer')
       AND NOT EXISTS (SELECT 1 FROM jsonb_array_elements(v_players) p
                        WHERE NOT coalesce((p->>'left')::boolean, false)
                          AND coalesce(v_pub->'players'->(p->>'id')->>'status', '') = 'playing') THEN
      v_prog := public._gemu_mc_bj_resolve(r.id, v_players, v_pub, v_sec);
      v_pub := v_prog->'pub'; v_sec := v_prog->'sec';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM jsonb_array_elements(v_players) p WHERE NOT coalesce((p->>'left')::boolean, false)) THEN
      DELETE FROM public.game_multi_casino_rooms WHERE id = r.id;
      RETURN jsonb_build_object('ok', true, 'left', true, 'room_closed', true);
    END IF;
    IF v_host = u THEN
      SELECT (p->>'id')::uuid INTO v_host FROM jsonb_array_elements(v_players) p WHERE NOT coalesce((p->>'left')::boolean, false) ORDER BY (p->>'seat')::int LIMIT 1;
    END IF;
    v_pub := public._gemu_mc_log(v_pub, format('%s님이 방을 나갔습니다.', v_nick));
    UPDATE public.game_multi_casino_rooms SET players = v_players, public_state = v_pub, secret_state = v_sec, host_id = v_host, updated_at = now() WHERE id = r.id;
    RETURN jsonb_build_object('ok', true, 'left', true, 'room_closed', false, 'host_id', v_host);
  END IF;

  /* ---------- 포커 ---------- */
  IF coalesce(v_pub->>'phase', '') IN ('preflop', 'flop', 'turn', 'river') THEN
    v_pub := jsonb_set(v_pub, ARRAY['players', u::text], (v_pub->'players'->u::text) || jsonb_build_object('folded', true, 'acted', true));
    v_players := jsonb_set(v_players, ARRAY[v_idx::text], (v_players->v_idx) || jsonb_build_object('left', true));
    IF v_pub->>'turn' = u::text THEN
      SELECT p->>'id', (p->>'seat')::int INTO v_next, v_next_seat
        FROM jsonb_array_elements(v_players) p
       WHERE NOT coalesce((p->>'left')::boolean, false)
         AND NOT coalesce((v_pub->'players'->(p->>'id')->>'folded')::boolean, false)
         AND NOT coalesce((v_pub->'players'->(p->>'id')->>'all_in')::boolean, false)
       ORDER BY CASE WHEN (p->>'seat')::int > v_my_seat THEN (p->>'seat')::int ELSE (p->>'seat')::int + 100 END LIMIT 1;
      v_pub := v_pub || jsonb_build_object('turn', v_next, 'turn_seat', v_next_seat);
    END IF;
    v_prog := public._gemu_mc_poker_progress(r.id, v_players, v_pub, v_sec, v_status, v_host);
    v_players := v_prog->'players'; v_pub := v_prog->'pub'; v_sec := v_prog->'sec'; v_status := v_prog->>'status'; v_host := (v_prog->>'host')::uuid;
    IF NOT EXISTS (SELECT 1 FROM jsonb_array_elements(v_players) p WHERE NOT coalesce((p->>'left')::boolean, false)) THEN
      DELETE FROM public.game_multi_casino_rooms WHERE id = r.id;
      RETURN jsonb_build_object('ok', true, 'left', true, 'room_closed', true);
    END IF;
    IF v_host = u THEN
      SELECT (p->>'id')::uuid INTO v_host FROM jsonb_array_elements(v_players) p WHERE NOT coalesce((p->>'left')::boolean, false) ORDER BY (p->>'seat')::int LIMIT 1;
    END IF;
    v_pub := public._gemu_mc_log(v_pub, format('%s님이 방을 나갔습니다.', v_nick));
    UPDATE public.game_multi_casino_rooms SET players = v_players, public_state = v_pub, secret_state = v_sec, status = v_status, host_id = v_host, updated_at = now() WHERE id = r.id;
    RETURN jsonb_build_object('ok', true, 'left', true, 'room_closed', false, 'host_id', v_host);
  END IF;

  -- 결과 화면에서 나가기
  v_players := jsonb_set(v_players, ARRAY[v_idx::text], (v_players->v_idx) || jsonb_build_object('left', true));
  IF NOT EXISTS (SELECT 1 FROM jsonb_array_elements(v_players) p WHERE NOT coalesce((p->>'left')::boolean, false)) THEN
    DELETE FROM public.game_multi_casino_rooms WHERE id = r.id;
    RETURN jsonb_build_object('ok', true, 'left', true, 'room_closed', true);
  END IF;
  IF v_host = u THEN
    SELECT (p->>'id')::uuid INTO v_host FROM jsonb_array_elements(v_players) p WHERE NOT coalesce((p->>'left')::boolean, false) ORDER BY (p->>'seat')::int LIMIT 1;
  END IF;
  UPDATE public.game_multi_casino_rooms SET players = v_players, host_id = v_host, public_state = v_pub, updated_at = now() WHERE id = r.id;
  RETURN jsonb_build_object('ok', true, 'left', true, 'room_closed', false, 'host_id', v_host);
END $$;

/* ---------- 4. 권한 ---------- */
REVOKE ALL ON FUNCTION public._gemu_mc_gen_code() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public._gemu_mc_shuffled_deck(integer) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public._gemu_mc_bj_total(jsonb) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public._gemu_mc_eval5(jsonb) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public._gemu_mc_eval7(jsonb) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public._gemu_mc_hand_name(integer[]) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public._gemu_mc_draw(jsonb) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public._gemu_mc_log(jsonb, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public._gemu_mc_take(uuid, bigint, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public._gemu_mc_give(uuid, bigint, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public._gemu_mc_detach_waiting(uuid, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public._gemu_mc_assert_not_playing(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public._gemu_mc_state_json(public.game_multi_casino_rooms, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public._gemu_mc_bj_next(jsonb, jsonb, integer) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public._gemu_mc_bj_resolve(uuid, jsonb, jsonb, jsonb) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public._gemu_mc_poker_start_hand(uuid, jsonb, integer, integer, bigint, bigint) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public._gemu_mc_poker_progress(uuid, jsonb, jsonb, jsonb, text, uuid) FROM PUBLIC, anon, authenticated;

REVOKE ALL ON FUNCTION public.gemu_mc_list_rooms(text, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.gemu_mc_create_room(text, text, integer, bigint, bigint) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.gemu_mc_join_room(text, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.gemu_mc_quick_match(text, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.gemu_mc_leave_room(text, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.gemu_mc_state(text, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.gemu_mc_action(text, uuid, text, jsonb) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.gemu_mc_list_rooms(text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.gemu_mc_create_room(text, text, integer, bigint, bigint) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.gemu_mc_join_room(text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.gemu_mc_quick_match(text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.gemu_mc_leave_room(text, uuid) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.gemu_mc_state(text, uuid) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.gemu_mc_action(text, uuid, text, jsonb) TO anon, authenticated;

NOTIFY pgrst, 'reload schema';
COMMIT;
