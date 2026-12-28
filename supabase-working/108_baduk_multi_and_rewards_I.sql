-- 게임놀이터 108 / 바둑(Go) 온라인 1:1 대전 방 · 서버 검증 · 계가 · 보상
-- -----------------------------------------------------------------
-- 사용자 요청: "신규 게임으로 바둑도 넣고. (단계 조절, 온라인 대전, 로컬. 실시간 승패 확률 제시-대국 방송 처럼, 집 계산 지원)"
--   + 추가 지시: 룰 5종(한국/일본/중국/응씨/학생), AI 10단계(1~3단계 흑 고정·접바둑)
-- 선행: 53·54·74(은행 세션 토큰 _gemu_bank_user) · 84(_penalty_account_frozen_reason, 있으면 사용)
-- 이 파일이 하는 일
--  1) 표 public.game_baduk_rooms
--       id uuid PK · code text UNIQUE(6자리) · host_id uuid · rule('korean','japanese','chinese','ing','student')
--       board_size(9/13/19) · komi numeric · status('waiting','playing','scoring','finished')
--       max_players 2 · players jsonb[{id,nickname,color,is_host}] · state jsonb
--         state = board(int[])·turn(1/2)·captures({"1","2"})·passes·lastMove·ko·prevBoardKey
--                 ·moveCount·moves[{color,pos,captured,pass}]·dead(int[])·score_confirm({"1","2"})
--                 ·result·black_id·white_id
--       RLS ON · PUBLIC/anon/authenticated 직접 접근 회수
--  2) 내부 헬퍼(모두 SECURITY DEFINER · 실행 권한 회수)
--       _gemu_bdl_komi(rule) · _gemu_bdl_group_arr · _gemu_bdl_apply_move(활로/따내기/자살수/패)
--       _gemu_bdl_score(한국·일본=집+사석 / 중국·응씨=면적 / 학생=덤0·동점 백 승 / 응씨=동점 흑 승)
--       _gemu_bdl_new_code · _gemu_bdl_detach_waiting · _gemu_bdl_view
--  3) RPC (은행 세션 토큰 p_token)
--       gemu_bdl_list_rooms(p_token, p_rule DEFAULT NULL, p_size DEFAULT NULL)
--       gemu_bdl_create_room(p_token, p_rule DEFAULT 'korean', p_size DEFAULT 13)
--       gemu_bdl_join_room(p_token, p_code)
--       gemu_bdl_quick_match(p_token, p_rule DEFAULT 'korean', p_size DEFAULT 13)
--       gemu_bdl_state(p_token, p_room_id)
--       gemu_bdl_action(p_token, p_room_id, p_action, p_payload)
--         place{pos} · pass · resign · score_request · set_dead{dead} · confirm_score · rescore · rematch
--       gemu_bdl_leave_room(p_token, p_room_id)
--  4) 바둑 전용 보상
--       표 game_baduk_reward_claims(profile_id, mode, outcome, match_id UNIQUE, coins_awarded, xp_awarded)
--       RPC gemu_baduk_claim_reward(p_token, p_mode, p_outcome, p_match_id)
--         승리: ai_easy 6/6 · ai_medium 10/10 · ai_hard 15/15 · local 2/2 · online 10/10
--         패배·무승부: 코인 0 · XP 1 · 판(match_id) 중복 지급 방지
--  5) 기존 표·함수는 건드리지 않는다. 재실행 안전(IF NOT EXISTS / CREATE OR REPLACE).
-- -----------------------------------------------------------------
BEGIN;
SELECT pg_advisory_xact_lock(691210, 108);

/* ---------- 0. 선행 확인 ---------- */
DO $$ BEGIN
  IF to_regprocedure('public._gemu_bank_user(text)') IS NULL THEN
    RAISE EXCEPTION '53·74번 은행/토큰 SQL 먼저 실행';
  END IF;
  IF to_regclass('public.game_profiles') IS NULL THEN
    RAISE EXCEPTION 'game_profiles 표가 없습니다';
  END IF;
  IF to_regclass('public.coin_transactions') IS NULL THEN
    RAISE EXCEPTION 'coin_transactions 표가 없습니다';
  END IF;
END $$;

/* ---------- 1. 바둑 대전 방 표 ---------- */
CREATE TABLE IF NOT EXISTS public.game_baduk_rooms (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE CHECK (code ~ '^[A-Z0-9]{6}$'),
  host_id uuid NOT NULL REFERENCES public.game_profiles(id) ON DELETE CASCADE,
  rule text NOT NULL DEFAULT 'korean' CHECK (rule IN ('korean','japanese','chinese','ing','student')),
  board_size integer NOT NULL DEFAULT 13 CHECK (board_size IN (9,13,19)),
  komi numeric NOT NULL DEFAULT 6.5,
  status text NOT NULL DEFAULT 'waiting' CHECK (status IN ('waiting','playing','scoring','finished')),
  max_players integer NOT NULL DEFAULT 2 CHECK (max_players = 2),
  players jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(players) = 'array'),
  state jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(state) = 'object'),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS game_baduk_rooms_status_idx
  ON public.game_baduk_rooms(status, rule, board_size, created_at DESC);
CREATE INDEX IF NOT EXISTS game_baduk_rooms_updated_idx
  ON public.game_baduk_rooms(status, updated_at DESC);

ALTER TABLE public.game_baduk_rooms ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.game_baduk_rooms FROM PUBLIC, anon, authenticated;

/* ---------- 2. 보상 지급 기록 표 ---------- */
CREATE TABLE IF NOT EXISTS public.game_baduk_reward_claims (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  profile_id uuid NOT NULL REFERENCES public.game_profiles(id) ON DELETE CASCADE,
  mode text NOT NULL CHECK (mode IN ('ai_easy','ai_medium','ai_hard','local','online')),
  outcome text NOT NULL CHECK (outcome IN ('win','lose','draw')),
  match_id text NOT NULL,
  coins_awarded integer NOT NULL DEFAULT 0 CHECK (coins_awarded BETWEEN 0 AND 15),
  xp_awarded integer NOT NULL DEFAULT 0 CHECK (xp_awarded BETWEEN 0 AND 15),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (profile_id, match_id)
);
CREATE INDEX IF NOT EXISTS game_baduk_reward_claims_profile_idx
  ON public.game_baduk_reward_claims(profile_id, created_at DESC);
ALTER TABLE public.game_baduk_reward_claims ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.game_baduk_reward_claims FROM PUBLIC, anon, authenticated;

/* ---------- 3. 내부 헬퍼 ---------- */

CREATE OR REPLACE FUNCTION public._gemu_bdl_komi(p_rule text)
RETURNS numeric LANGUAGE sql IMMUTABLE SET search_path=pg_catalog,public AS $$
  SELECT CASE lower(coalesce(p_rule,'korean'))
    WHEN 'korean' THEN 6.5
    WHEN 'japanese' THEN 6.5
    WHEN 'chinese' THEN 7.5
    WHEN 'ing' THEN 8
    WHEN 'student' THEN 0
    ELSE 6.5
  END::numeric;
$$;
REVOKE ALL ON FUNCTION public._gemu_bdl_komi(text) FROM PUBLIC, anon, authenticated;

-- 좌표(0-based pos)의 상하좌우 이웃(0-based) 배열
CREATE OR REPLACE FUNCTION public._gemu_bdl_neighbors(p_size integer, p_pos integer)
RETURNS integer[] LANGUAGE plpgsql IMMUTABLE SET search_path=pg_catalog,public AS $$
DECLARE
  r int := p_pos / p_size;
  c int := p_pos % p_size;
  out int[] := '{}'::int[];
BEGIN
  IF r > 0 THEN out := array_append(out, (r-1)*p_size + c); END IF;
  IF r < p_size-1 THEN out := array_append(out, (r+1)*p_size + c); END IF;
  IF c > 0 THEN out := array_append(out, r*p_size + c - 1); END IF;
  IF c < p_size-1 THEN out := array_append(out, r*p_size + c + 1); END IF;
  RETURN out;
END $$;
REVOKE ALL ON FUNCTION public._gemu_bdl_neighbors(integer, integer) FROM PUBLIC, anon, authenticated;

-- int[] 보드(1-based 저장: arr[pos+1])에서 p_pos 돌 그룹의 돌/활로
CREATE OR REPLACE FUNCTION public._gemu_bdl_group_arr(p_arr integer[], p_size integer, p_pos integer)
RETURNS jsonb LANGUAGE plpgsql IMMUTABLE SET search_path=pg_catalog,public AS $$
DECLARE
  v_color int := p_arr[p_pos + 1];
  v_stack int[] := ARRAY[p_pos];
  v_stones int[] := '{}'::int[];
  v_libs int[] := '{}'::int[];
  v_cur int;
  v_nb int;
  v_v int;
  v_len int;
BEGIN
  IF v_color IS NULL OR v_color = 0 THEN
    RETURN jsonb_build_object('color', 0, 'stones', '[]'::jsonb, 'liberties', '[]'::jsonb);
  END IF;
  WHILE coalesce(array_length(v_stack, 1), 0) > 0 LOOP
    v_len := array_length(v_stack, 1);
    v_cur := v_stack[v_len];
    IF v_len <= 1 THEN v_stack := '{}'::int[]; ELSE v_stack := v_stack[1:v_len-1]; END IF;
    IF v_cur = ANY(v_stones) THEN CONTINUE; END IF;
    v_stones := array_append(v_stones, v_cur);
    FOR v_nb IN SELECT unnest(public._gemu_bdl_neighbors(p_size, v_cur)) LOOP
      v_v := p_arr[v_nb + 1];
      IF v_v = 0 THEN
        IF NOT (v_nb = ANY(v_libs)) THEN v_libs := array_append(v_libs, v_nb); END IF;
      ELSIF v_v = v_color THEN
        IF NOT (v_nb = ANY(v_stones)) THEN v_stack := array_append(v_stack, v_nb); END IF;
      END IF;
    END LOOP;
  END LOOP;
  RETURN jsonb_build_object('color', v_color, 'stones', to_jsonb(v_stones), 'liberties', to_jsonb(v_libs));
END $$;
REVOKE ALL ON FUNCTION public._gemu_bdl_group_arr(integer[], integer, integer) FROM PUBLIC, anon, authenticated;

-- 착수 적용(활로·따내기·자살수·패). 반환 {ok, reason, board, captured, captured_positions, self_captured, ko, key}
CREATE OR REPLACE FUNCTION public._gemu_bdl_apply_move(
  p_board jsonb, p_size integer, p_turn integer, p_pos integer,
  p_ko integer, p_prev_key text, p_allow_suicide boolean
) RETURNS jsonb LANGUAGE plpgsql IMMUTABLE SET search_path=pg_catalog,public AS $$
DECLARE
  v_arr int[];
  v_opp int := 3 - p_turn;
  v_nb int;
  v_grp jsonb;
  v_stones jsonb;
  v_libs jsonb;
  v_captured int[] := '{}'::int[];
  v_self int[] := '{}'::int[];
  v_st jsonb;
  v_key text;
  v_ko int := -1;
  i int;
BEGIN
  IF p_size NOT IN (9,13,19) OR p_pos IS NULL OR p_pos < 0 OR p_pos >= p_size * p_size THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'out_of_bounds');
  END IF;
  SELECT array_agg((e)::int ORDER BY ord) INTO v_arr
    FROM jsonb_array_elements_text(p_board) WITH ORDINALITY t(e, ord);
  IF v_arr[p_pos + 1] <> 0 THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'occupied');
  END IF;
  IF p_ko IS NOT NULL AND p_ko >= 0 AND p_pos = p_ko THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'ko');
  END IF;
  v_arr[p_pos + 1] := p_turn;

  -- 인접 상대 그룹 따내기
  FOR v_nb IN SELECT unnest(public._gemu_bdl_neighbors(p_size, p_pos)) LOOP
    IF v_arr[v_nb + 1] = v_opp THEN
      v_grp := public._gemu_bdl_group_arr(v_arr, p_size, v_nb);
      v_libs := v_grp->'liberties';
      IF jsonb_array_length(v_libs) = 0 THEN
        FOR v_stones IN SELECT jsonb_array_elements(v_grp->'stones') LOOP
          i := (v_stones #>> '{}')::int;
          IF v_arr[i + 1] = v_opp THEN
            v_arr[i + 1] := 0;
            v_captured := array_append(v_captured, i);
          END IF;
        END LOOP;
      END IF;
    END IF;
  END LOOP;

  -- 내 그룹 활로 0 → 자살수 판정
  v_grp := public._gemu_bdl_group_arr(v_arr, p_size, p_pos);
  IF jsonb_array_length(v_grp->'liberties') = 0 THEN
    IF jsonb_array_length(to_jsonb(v_captured)) > 0 THEN
      RETURN jsonb_build_object('ok', false, 'reason', 'suicide');
    END IF;
    IF NOT coalesce(p_allow_suicide, false) THEN
      RETURN jsonb_build_object('ok', false, 'reason', 'suicide');
    END IF;
    FOR v_stones IN SELECT jsonb_array_elements(v_grp->'stones') LOOP
      i := (v_stones #>> '{}')::int;
      v_self := array_append(v_self, i);
      v_arr[i + 1] := 0;
    END LOOP;
  END IF;

  v_key := array_to_string(v_arr, '');
  IF p_prev_key IS NOT NULL AND v_key = p_prev_key THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'ko');
  END IF;

  -- 단일 돌 패: 상대 1점을 따냈고 내 돌이 1점이며 활로가 딱 그 1점뿐
  IF jsonb_array_length(to_jsonb(v_captured)) = 1 AND jsonb_array_length(to_jsonb(v_self)) = 0 THEN
    v_grp := public._gemu_bdl_group_arr(v_arr, p_size, p_pos);
    v_stones := v_grp->'stones';
    v_libs := v_grp->'liberties';
    IF jsonb_array_length(v_stones) = 1 AND jsonb_array_length(v_libs) = 1
       AND (v_libs->>0)::int = v_captured[1] THEN
      v_ko := v_captured[1];
    END IF;
  END IF;

  RETURN jsonb_build_object(
    'ok', true,
    'board', to_jsonb(v_arr),
    'captured', jsonb_array_length(to_jsonb(v_captured)),
    'captured_positions', to_jsonb(v_captured),
    'self_captured', jsonb_array_length(to_jsonb(v_self)),
    'ko', v_ko,
    'key', v_key
  );
END $$;
REVOKE ALL ON FUNCTION public._gemu_bdl_apply_move(jsonb, integer, integer, integer, integer, text, boolean) FROM PUBLIC, anon, authenticated;

-- 종국 계가(서버 권위). 반환: 점수 breakdown + winnerColor/winner/diff/tieApplied
CREATE OR REPLACE FUNCTION public._gemu_bdl_score(
  p_board jsonb, p_size integer, p_rule text, p_dead jsonb, p_captures jsonb, p_komi numeric
) RETURNS jsonb LANGUAGE plpgsql IMMUTABLE SET search_path=pg_catalog,public AS $$
DECLARE
  v_rule text := lower(coalesce(p_rule, 'korean'));
  v_scoring text := CASE WHEN v_rule IN ('chinese','ing') THEN 'area' ELSE 'territory' END;
  v_arr int[];
  v_visited boolean[];
  v_stack int[];
  v_region int[] := '{}'::int[];
  v_cur int;
  v_nb int;
  v_d int;
  v_len int;
  v_touch_b boolean;
  v_touch_w boolean;
  v_own int;
  v_bt int := 0;
  v_wt int := 0;
  v_neutral int := 0;
  v_live_b int := 0;
  v_live_w int := 0;
  v_dead_b int := 0;
  v_dead_w int := 0;
  v_cap_b int := coalesce((p_captures->>'1')::int, 0);
  v_cap_w int := coalesce((p_captures->>'2')::int, 0);
  v_black numeric;
  v_white numeric;
  v_diff numeric;
  v_winner_color int;
  v_tie boolean := false;
  v_komi numeric := coalesce(p_komi, public._gemu_bdl_komi(v_rule));
  e jsonb;
  i int;
BEGIN
  SELECT array_agg((x)::int ORDER BY ord) INTO v_arr
    FROM jsonb_array_elements_text(p_board) WITH ORDINALITY t(x, ord);
  -- 죽은 돌 제거
  FOR e IN SELECT jsonb_array_elements(coalesce(p_dead, '[]'::jsonb)) LOOP
    IF jsonb_typeof(e) = 'number' THEN
      v_d := (e #>> '{}')::int;
      IF v_d >= 0 AND v_d < p_size * p_size AND v_arr[v_d + 1] <> 0 THEN
        IF v_arr[v_d + 1] = 1 THEN v_dead_b := v_dead_b + 1; ELSE v_dead_w := v_dead_w + 1; END IF;
        v_arr[v_d + 1] := 0;
      END IF;
    END IF;
  END LOOP;
  v_visited := array_fill(false, ARRAY[p_size * p_size]);
  -- 빈 영역 플러드필
  FOR i IN 0..(p_size * p_size - 1) LOOP
    IF v_arr[i + 1] <> 0 OR v_visited[i + 1] THEN CONTINUE; END IF;
    v_stack := ARRAY[i];
    v_visited[i + 1] := true;
    v_region := '{}'::int[];
    v_touch_b := false;
    v_touch_w := false;
    WHILE coalesce(array_length(v_stack, 1), 0) > 0 LOOP
      v_len := array_length(v_stack, 1);
      v_cur := v_stack[v_len];
      IF v_len <= 1 THEN v_stack := '{}'::int[]; ELSE v_stack := v_stack[1:v_len-1]; END IF;
      v_region := array_append(v_region, v_cur);
      FOR v_nb IN SELECT unnest(public._gemu_bdl_neighbors(p_size, v_cur)) LOOP
        IF v_arr[v_nb + 1] = 0 THEN
          IF NOT v_visited[v_nb + 1] THEN
            v_visited[v_nb + 1] := true;
            v_stack := array_append(v_stack, v_nb);
          END IF;
        ELSIF v_arr[v_nb + 1] = 1 THEN v_touch_b := true;
        ELSE v_touch_w := true;
        END IF;
      END LOOP;
    END LOOP;
    v_own := 0;
    IF v_touch_b AND NOT v_touch_w THEN v_own := 1;
    ELSIF v_touch_w AND NOT v_touch_b THEN v_own := 2;
    END IF;
    IF v_own = 1 THEN v_bt := v_bt + array_length(v_region, 1);
    ELSIF v_own = 2 THEN v_wt := v_wt + array_length(v_region, 1);
    ELSE v_neutral := v_neutral + array_length(v_region, 1);
    END IF;
  END LOOP;
  FOR i IN 0..(p_size * p_size - 1) LOOP
    IF v_arr[i + 1] = 1 THEN v_live_b := v_live_b + 1;
    ELSIF v_arr[i + 1] = 2 THEN v_live_w := v_live_w + 1;
    END IF;
  END LOOP;
  IF v_scoring = 'area' THEN
    v_black := v_live_b + v_bt;
    v_white := v_live_w + v_wt + v_komi;
  ELSE
    v_black := v_bt + v_cap_b + v_dead_w;
    v_white := v_wt + v_cap_w + v_dead_b + v_komi;
  END IF;
  v_diff := round(v_black - v_white, 2);
  IF v_diff > 0 THEN v_winner_color := 1;
  ELSIF v_diff < 0 THEN v_winner_color := 2;
  ELSIF v_rule = 'student' THEN v_winner_color := 2; v_tie := true;
  ELSIF v_rule = 'ing' THEN v_winner_color := 1; v_tie := true;
  ELSE v_winner_color := 0;
  END IF;
  RETURN jsonb_build_object(
    'ruleId', v_rule,
    'scoring', v_scoring,
    'komi', v_komi,
    'blackTerritory', v_bt,
    'whiteTerritory', v_wt,
    'neutral', v_neutral,
    'capturedByBlack', v_cap_b,
    'capturedByWhite', v_cap_w,
    'deadBlack', v_dead_b,
    'deadWhite', v_dead_w,
    'liveBlack', v_live_b,
    'liveWhite', v_live_w,
    'blackTotal', round(v_black, 2),
    'whiteTotal', round(v_white, 2),
    'diff', v_diff,
    'winnerColor', v_winner_color,
    'winner', CASE v_winner_color WHEN 1 THEN 'black' WHEN 2 THEN 'white' ELSE 'draw' END,
    'tieApplied', v_tie
  );
END $$;
REVOKE ALL ON FUNCTION public._gemu_bdl_score(jsonb, integer, text, jsonb, jsonb, numeric) FROM PUBLIC, anon, authenticated;

-- 6자리 방 코드(혼동 문자 0/O/1/I 제외)
CREATE OR REPLACE FUNCTION public._gemu_bdl_new_code()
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
    IF NOT EXISTS (SELECT 1 FROM public.game_baduk_rooms WHERE code = v_code) THEN
      RETURN v_code;
    END IF;
  END LOOP;
  RAISE EXCEPTION 'BDL_ROOM_CODE_FAILED';
END $$;
REVOKE ALL ON FUNCTION public._gemu_bdl_new_code() FROM PUBLIC, anon, authenticated;

-- 다른 대기방에서 사용자 빼기
CREATE OR REPLACE FUNCTION public._gemu_bdl_detach_waiting(p_uid uuid, p_keep uuid DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE r public.game_baduk_rooms%ROWTYPE;
BEGIN
  FOR r IN
    SELECT * FROM public.game_baduk_rooms
     WHERE status = 'waiting' AND host_id = p_uid
       AND (p_keep IS NULL OR id <> p_keep)
     FOR UPDATE
  LOOP
    DELETE FROM public.game_baduk_rooms WHERE id = r.id;
  END LOOP;
END $$;
REVOKE ALL ON FUNCTION public._gemu_bdl_detach_waiting(uuid, uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public._gemu_bdl_profile(p_uid uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public AS $$
  SELECT jsonb_build_object('id', p.id, 'nickname', p.nickname)
    FROM public.game_profiles p WHERE p.id = p_uid;
$$;
REVOKE ALL ON FUNCTION public._gemu_bdl_profile(uuid) FROM PUBLIC, anon, authenticated;

-- 초기 상태
CREATE OR REPLACE FUNCTION public._gemu_bdl_init_state(p_size integer, p_uid uuid)
RETURNS jsonb LANGUAGE sql IMMUTABLE SET search_path=pg_catalog,public AS $$
  SELECT jsonb_build_object(
    'board', to_jsonb(array_fill(0, ARRAY[p_size * p_size])),
    'turn', 1,
    'captures', jsonb_build_object('1', 0, '2', 0),
    'passes', 0,
    'lastMove', -1,
    'ko', -1,
    'prevBoardKey', NULL,
    'moveCount', 0,
    'moves', '[]'::jsonb,
    'dead', '[]'::jsonb,
    'score_confirm', jsonb_build_object('1', false, '2', false),
    'result', NULL,
    'black_id', p_uid,
    'white_id', NULL
  );
$$;
REVOKE ALL ON FUNCTION public._gemu_bdl_init_state(integer, uuid) FROM PUBLIC, anon, authenticated;

-- 방 상태 → 호출자 뷰
CREATE OR REPLACE FUNCTION public._gemu_bdl_view(p_room public.game_baduk_rooms, p_uid uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE
  v_players jsonb;
  v_my_color text := NULL;
  v_my_nick text := '';
  v_black_id text := coalesce(p_room.state->>'black_id', '');
  v_white_id text := coalesce(p_room.state->>'white_id', '');
BEGIN
  SELECT coalesce(jsonb_agg(jsonb_build_object(
      'id', e->>'id',
      'nickname', coalesce(e->>'nickname', ''),
      'color', coalesce(e->>'color', 'black'),
      'is_host', coalesce((e->>'is_host')::boolean, false),
      'is_me', (e->>'id') = p_uid::text
    ) ORDER BY CASE WHEN e->>'color' = 'black' THEN 0 ELSE 1 END), '[]'::jsonb) INTO v_players
    FROM jsonb_array_elements(p_room.players) t(e);
  IF v_black_id = p_uid::text THEN
    v_my_color := 'black';
  ELSIF v_white_id = p_uid::text THEN
    v_my_color := 'white';
  END IF;
  SELECT coalesce(e->>'nickname', '') INTO v_my_nick
    FROM jsonb_array_elements(p_room.players) t(e)
   WHERE (e->>'id') = p_uid::text LIMIT 1;
  RETURN jsonb_build_object(
    'ok', true,
    'id', p_room.id,
    'code', p_room.code,
    'rule', p_room.rule,
    'board_size', p_room.board_size,
    'komi', p_room.komi,
    'status', p_room.status,
    'host_id', p_room.host_id,
    'is_host', p_room.host_id = p_uid,
    'you', jsonb_build_object(
      'id', p_uid,
      'color', v_my_color,
      'nickname', coalesce(v_my_nick, '')
    ),
    'players', v_players,
    'state', p_room.state,
    'created_at', p_room.created_at,
    'updated_at', p_room.updated_at
  );
END $$;
REVOKE ALL ON FUNCTION public._gemu_bdl_view(public.game_baduk_rooms, uuid) FROM PUBLIC, anon, authenticated;

/* ---------- 4. 공개 RPC ---------- */

CREATE OR REPLACE FUNCTION public.gemu_bdl_list_rooms(
  p_token text, p_rule text DEFAULT NULL, p_size integer DEFAULT NULL
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE
  v_u uuid := public._gemu_bank_user(p_token);
  v_rule text := NULLIF(lower(coalesce(p_rule, '')), '');
  v_rooms jsonb;
BEGIN
  SELECT coalesce(jsonb_agg(jsonb_build_object(
      'id', r.id,
      'code', r.code,
      'rule', r.rule,
      'board_size', r.board_size,
      'komi', r.komi,
      'host_nickname', coalesce(r.players->0->>'nickname', ''),
      'players_count', jsonb_array_length(r.players),
      'max_players', r.max_players,
      'created_at', r.created_at,
      'updated_at', r.updated_at,
      'joined', (r.state->>'black_id' = v_u::text OR r.state->>'white_id' = v_u::text)
    ) ORDER BY r.created_at DESC), '[]'::jsonb) INTO v_rooms
    FROM (
      SELECT * FROM public.game_baduk_rooms
       WHERE status = 'waiting'
         AND (v_rule IS NULL OR rule = v_rule)
         AND (p_size IS NULL OR board_size = p_size)
       ORDER BY created_at DESC
       LIMIT 30
    ) r;
  RETURN jsonb_build_object('ok', true, 'rooms', v_rooms);
END $$;
REVOKE ALL ON FUNCTION public.gemu_bdl_list_rooms(text, text, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.gemu_bdl_list_rooms(text, text, integer) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.gemu_bdl_create_room(
  p_token text, p_rule text DEFAULT 'korean', p_size integer DEFAULT 13
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE
  v_u uuid := public._gemu_bank_user(p_token);
  v_rule text := lower(coalesce(p_rule, 'korean'));
  v_size int := coalesce(p_size, 13);
  v_komi numeric;
  v_code text;
  v_prof jsonb;
  v_players jsonb;
  v_state jsonb;
  v_room public.game_baduk_rooms%ROWTYPE;
BEGIN
  IF v_rule NOT IN ('korean','japanese','chinese','ing','student') THEN RAISE EXCEPTION 'BDL_BAD_RULE'; END IF;
  IF v_size NOT IN (9,13,19) THEN RAISE EXCEPTION 'BDL_BAD_SIZE'; END IF;
  PERFORM public._gemu_bdl_detach_waiting(v_u, NULL);
  v_prof := public._gemu_bdl_profile(v_u);
  IF v_prof IS NULL THEN RAISE EXCEPTION 'BANK_AUTH_REQUIRED'; END IF;
  v_komi := public._gemu_bdl_komi(v_rule);
  v_code := public._gemu_bdl_new_code();
  v_players := jsonb_build_array(jsonb_build_object(
    'id', v_u, 'nickname', v_prof->>'nickname', 'color', 'black', 'is_host', true
  ));
  v_state := public._gemu_bdl_init_state(v_size, v_u);
  INSERT INTO public.game_baduk_rooms(code, host_id, rule, board_size, komi, status, max_players, players, state)
  VALUES (v_code, v_u, v_rule, v_size, v_komi, 'waiting', 2, v_players, v_state)
  RETURNING * INTO v_room;
  RETURN public._gemu_bdl_view(v_room, v_u);
END $$;
REVOKE ALL ON FUNCTION public.gemu_bdl_create_room(text, text, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.gemu_bdl_create_room(text, text, integer) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.gemu_bdl_join_room(p_token text, p_code text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE
  v_u uuid := public._gemu_bank_user(p_token);
  v_code text := upper(btrim(coalesce(p_code, '')));
  r public.game_baduk_rooms%ROWTYPE;
  v_prof jsonb;
  v_players jsonb;
  v_state jsonb;
BEGIN
  IF v_code !~ '^[A-Z0-9]{6}$' THEN RAISE EXCEPTION 'BDL_ROOM_NOT_FOUND'; END IF;
  SELECT * INTO r FROM public.game_baduk_rooms WHERE code = v_code FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'BDL_ROOM_NOT_FOUND'; END IF;
  IF coalesce(r.state->>'black_id', '') = v_u::text OR coalesce(r.state->>'white_id', '') = v_u::text THEN
    RETURN public._gemu_bdl_view(r, v_u);
  END IF;
  IF r.status <> 'waiting' THEN RAISE EXCEPTION 'BDL_ROOM_CLOSED'; END IF;
  IF jsonb_array_length(r.players) >= r.max_players THEN RAISE EXCEPTION 'BDL_ROOM_FULL'; END IF;
  PERFORM public._gemu_bdl_detach_waiting(v_u, r.id);
  v_prof := public._gemu_bdl_profile(v_u);
  IF v_prof IS NULL THEN RAISE EXCEPTION 'BANK_AUTH_REQUIRED'; END IF;
  v_players := r.players || jsonb_build_array(jsonb_build_object(
    'id', v_u, 'nickname', v_prof->>'nickname', 'color', 'white', 'is_host', false
  ));
  v_state := coalesce(r.state, '{}'::jsonb) || jsonb_build_object('white_id', v_u, 'turn', 1, 'result', NULL);
  UPDATE public.game_baduk_rooms
     SET players = v_players,
         state = v_state,
         status = 'playing',
         updated_at = now()
   WHERE id = r.id;
  SELECT * INTO r FROM public.game_baduk_rooms WHERE id = r.id;
  RETURN public._gemu_bdl_view(r, v_u);
END $$;
REVOKE ALL ON FUNCTION public.gemu_bdl_join_room(text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.gemu_bdl_join_room(text, text) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.gemu_bdl_quick_match(
  p_token text, p_rule text DEFAULT 'korean', p_size integer DEFAULT 13
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE
  v_u uuid := public._gemu_bank_user(p_token);
  v_rule text := lower(coalesce(p_rule, 'korean'));
  v_size int := coalesce(p_size, 13);
  v_code text;
BEGIN
  IF v_rule NOT IN ('korean','japanese','chinese','ing','student') THEN RAISE EXCEPTION 'BDL_BAD_RULE'; END IF;
  IF v_size NOT IN (9,13,19) THEN RAISE EXCEPTION 'BDL_BAD_SIZE'; END IF;
  SELECT r.code INTO v_code
    FROM public.game_baduk_rooms r
   WHERE r.status = 'waiting'
     AND r.rule = v_rule
     AND r.board_size = v_size
     AND jsonb_array_length(r.players) < 2
     AND coalesce(r.state->>'black_id', '') <> v_u::text
   ORDER BY r.created_at ASC
   LIMIT 1
   FOR UPDATE;
  IF v_code IS NOT NULL THEN
    RETURN public.gemu_bdl_join_room(p_token, v_code);
  END IF;
  RETURN public.gemu_bdl_create_room(p_token, v_rule, v_size);
END $$;
REVOKE ALL ON FUNCTION public.gemu_bdl_quick_match(text, text, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.gemu_bdl_quick_match(text, text, integer) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.gemu_bdl_state(p_token text, p_room_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE
  v_u uuid := public._gemu_bank_user(p_token);
  r public.game_baduk_rooms%ROWTYPE;
BEGIN
  IF p_room_id IS NULL THEN RAISE EXCEPTION 'BDL_ROOM_NOT_FOUND'; END IF;
  SELECT * INTO r FROM public.game_baduk_rooms WHERE id = p_room_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'BDL_ROOM_NOT_FOUND'; END IF;
  IF coalesce(r.state->>'black_id', '') <> v_u::text AND coalesce(r.state->>'white_id', '') <> v_u::text THEN
    RAISE EXCEPTION 'BDL_NOT_IN_ROOM';
  END IF;
  RETURN public._gemu_bdl_view(r, v_u);
END $$;
REVOKE ALL ON FUNCTION public.gemu_bdl_state(text, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.gemu_bdl_state(text, uuid) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.gemu_bdl_action(
  p_token text, p_room_id uuid, p_action text, p_payload jsonb DEFAULT '{}'::jsonb
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE
  v_u uuid := public._gemu_bank_user(p_token);
  r public.game_baduk_rooms%ROWTYPE;
  v_action text := lower(coalesce(p_action, ''));
  v_payload jsonb := coalesce(p_payload, '{}'::jsonb);
  v_state jsonb;
  v_my int;
  v_turn int;
  v_pos int;
  v_res jsonb;
  v_arr int[];
  v_key text;
  v_board jsonb;
  v_captures jsonb;
  v_moves jsonb;
  v_dead jsonb := '[]'::jsonb;
  v_conf jsonb;
  v_n int;
  v_d int;
  v_e jsonb;
  v_allow_suicide boolean;
BEGIN
  SELECT * INTO r FROM public.game_baduk_rooms WHERE id = p_room_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'BDL_ROOM_NOT_FOUND'; END IF;
  v_allow_suicide := (r.rule = 'ing');
  v_state := coalesce(r.state, '{}'::jsonb);
  v_my := CASE
    WHEN coalesce(v_state->>'black_id', '') = v_u::text THEN 1
    WHEN coalesce(v_state->>'white_id', '') = v_u::text THEN 2
    ELSE 0 END;
  IF v_my = 0 THEN RAISE EXCEPTION 'BDL_NOT_IN_ROOM'; END IF;
  v_turn := coalesce((v_state->>'turn')::int, 1);
  v_n := r.board_size;
  v_conf := coalesce(v_state->'score_confirm', jsonb_build_object('1', false, '2', false));

  IF v_action = 'place' THEN
    IF r.status <> 'playing' THEN RAISE EXCEPTION 'BDL_NOT_PLAYING'; END IF;
    IF v_turn <> v_my THEN RAISE EXCEPTION 'BDL_NOT_YOUR_TURN'; END IF;
    v_pos := (v_payload->>'pos')::int;
    v_board := v_state->'board';
    SELECT array_agg((e)::int ORDER BY ord) INTO v_arr
      FROM jsonb_array_elements_text(v_board) WITH ORDINALITY t(e, ord);
    v_key := array_to_string(v_arr, '');
    v_res := public._gemu_bdl_apply_move(
      v_board, v_n, v_my, v_pos,
      coalesce((v_state->>'ko')::int, -1),
      v_state->>'prevBoardKey',
      v_allow_suicide
    );
    IF NOT coalesce((v_res->>'ok')::boolean, false) THEN
      RAISE EXCEPTION 'BDL_ILLEGAL_MOVE';
    END IF;
    v_captures := coalesce(v_state->'captures', jsonb_build_object('1', 0, '2', 0));
    IF coalesce((v_res->>'captured')::int, 0) > 0 THEN
      v_captures := jsonb_set(v_captures, ARRAY[v_my::text], to_jsonb(coalesce((v_captures->>v_my::text)::int, 0) + (v_res->>'captured')::int), true);
    END IF;
    IF coalesce((v_res->>'self_captured')::int, 0) > 0 THEN
      v_captures := jsonb_set(v_captures, ARRAY[(3 - v_my)::text], to_jsonb(coalesce((v_captures->>(3 - v_my)::text)::int, 0) + (v_res->>'self_captured')::int), true);
    END IF;
    v_moves := coalesce(v_state->'moves', '[]'::jsonb) || jsonb_build_array(jsonb_build_object(
      'color', v_my, 'pos', v_pos, 'captured', coalesce((v_res->>'captured')::int, 0), 'pass', false
    ));
    v_state := v_state || jsonb_build_object(
      'board', v_res->'board',
      'captures', v_captures,
      'passes', 0,
      'lastMove', v_pos,
      'ko', coalesce((v_res->>'ko')::int, -1),
      'prevBoardKey', v_key,
      'moveCount', coalesce((v_state->>'moveCount')::int, 0) + 1,
      'moves', v_moves,
      'turn', 3 - v_my,
      'dead', '[]'::jsonb,
      'score_confirm', jsonb_build_object('1', false, '2', false),
      'result', NULL
    );
    UPDATE public.game_baduk_rooms SET state = v_state, status = 'playing', updated_at = now() WHERE id = r.id;

  ELSIF v_action = 'pass' THEN
    IF r.status <> 'playing' THEN RAISE EXCEPTION 'BDL_NOT_PLAYING'; END IF;
    IF v_turn <> v_my THEN RAISE EXCEPTION 'BDL_NOT_YOUR_TURN'; END IF;
    SELECT array_agg((e)::int ORDER BY ord) INTO v_arr
      FROM jsonb_array_elements_text(v_state->'board') WITH ORDINALITY t(e, ord);
    v_key := array_to_string(v_arr, '');
    v_moves := coalesce(v_state->'moves', '[]'::jsonb) || jsonb_build_array(jsonb_build_object(
      'color', v_my, 'pos', -1, 'captured', 0, 'pass', true
    ));
    v_state := v_state || jsonb_build_object(
      'passes', coalesce((v_state->>'passes')::int, 0) + 1,
      'lastMove', -1,
      'ko', -1,
      'prevBoardKey', v_key,
      'moveCount', coalesce((v_state->>'moveCount')::int, 0) + 1,
      'moves', v_moves,
      'turn', 3 - v_my
    );
    IF coalesce((v_state->>'passes')::int, 0) >= 2 THEN
      v_state := v_state || jsonb_build_object(
        'dead', '[]'::jsonb,
        'score_confirm', jsonb_build_object('1', false, '2', false)
      );
      UPDATE public.game_baduk_rooms SET state = v_state, status = 'scoring', updated_at = now() WHERE id = r.id;
    ELSE
      UPDATE public.game_baduk_rooms SET state = v_state, updated_at = now() WHERE id = r.id;
    END IF;

  ELSIF v_action = 'score_request' THEN
    IF r.status = 'finished' THEN RAISE EXCEPTION 'BDL_NOT_PLAYING'; END IF;
    IF r.status = 'waiting' THEN RAISE EXCEPTION 'BDL_NOT_PLAYING'; END IF;
    IF r.status = 'scoring' THEN
      SELECT * INTO r FROM public.game_baduk_rooms WHERE id = r.id;
      RETURN public._gemu_bdl_view(r, v_u);
    END IF;
    v_state := v_state || jsonb_build_object(
      'passes', 0,
      'dead', '[]'::jsonb,
      'score_confirm', jsonb_build_object('1', false, '2', false)
    );
    UPDATE public.game_baduk_rooms SET state = v_state, status = 'scoring', updated_at = now() WHERE id = r.id;

  ELSIF v_action = 'set_dead' THEN
    IF r.status <> 'scoring' THEN RAISE EXCEPTION 'BDL_NOT_SCORING'; END IF;
    IF jsonb_typeof(v_payload->'dead') <> 'array' THEN RAISE EXCEPTION 'BDL_BAD_DEAD'; END IF;
    FOR v_e IN SELECT jsonb_array_elements(v_payload->'dead') LOOP
      IF jsonb_typeof(v_e) = 'number' THEN
        v_d := (v_e #>> '{}')::int;
        IF v_d >= 0 AND v_d < v_n * v_n
           AND (v_state->'board'->>v_d)::int <> 0
           AND NOT (to_jsonb(v_dead) @> jsonb_build_array(v_d)) THEN
          v_dead := v_dead || jsonb_build_array(v_d);
        END IF;
      END IF;
    END LOOP;
    v_state := v_state || jsonb_build_object('dead', v_dead);
    UPDATE public.game_baduk_rooms SET state = v_state, updated_at = now() WHERE id = r.id;

  ELSIF v_action = 'confirm_score' THEN
    IF r.status <> 'scoring' THEN RAISE EXCEPTION 'BDL_NOT_SCORING'; END IF;
    v_conf := jsonb_set(v_conf, ARRAY[v_my::text], 'true'::jsonb, true);
    v_state := v_state || jsonb_build_object('score_confirm', v_conf);
    IF coalesce((v_conf->>'1')::boolean, false) AND coalesce((v_conf->>'2')::boolean, false) THEN
      v_res := public._gemu_bdl_score(
        v_state->'board', v_n, r.rule, v_state->'dead', v_state->'captures', r.komi
      );
      v_state := v_state || jsonb_build_object(
        'result', jsonb_build_object(
          'reason', 'score',
          'winnerColor', (v_res->>'winnerColor')::int,
          'winner', v_res->>'winner',
          'black', (v_res->>'blackTotal')::numeric,
          'white', (v_res->>'whiteTotal')::numeric,
          'diff', (v_res->>'diff')::numeric,
          'komi', (v_res->>'komi')::numeric,
          'ruleId', v_res->>'ruleId',
          'scoring', v_res->>'scoring',
          'tieApplied', coalesce((v_res->>'tieApplied')::boolean, false),
          'breakdown', jsonb_build_object(
            'blackTerritory', (v_res->>'blackTerritory')::int,
            'whiteTerritory', (v_res->>'whiteTerritory')::int,
            'neutral', (v_res->>'neutral')::int,
            'capturedByBlack', (v_res->>'capturedByBlack')::int,
            'capturedByWhite', (v_res->>'capturedByWhite')::int,
            'deadBlack', (v_res->>'deadBlack')::int,
            'deadWhite', (v_res->>'deadWhite')::int,
            'liveBlack', (v_res->>'liveBlack')::int,
            'liveWhite', (v_res->>'liveWhite')::int
          )
        )
      );
      UPDATE public.game_baduk_rooms SET state = v_state, status = 'finished', updated_at = now() WHERE id = r.id;
    ELSE
      UPDATE public.game_baduk_rooms SET state = v_state, updated_at = now() WHERE id = r.id;
    END IF;

  ELSIF v_action = 'rescore' THEN
    IF r.status <> 'scoring' THEN RAISE EXCEPTION 'BDL_NOT_SCORING'; END IF;
    v_state := v_state || jsonb_build_object(
      'dead', '[]'::jsonb,
      'score_confirm', jsonb_build_object('1', false, '2', false),
      'passes', 0,
      'ko', -1
    );
    UPDATE public.game_baduk_rooms SET state = v_state, status = 'playing', updated_at = now() WHERE id = r.id;

  ELSIF v_action = 'resign' THEN
    IF r.status NOT IN ('playing', 'scoring') THEN RAISE EXCEPTION 'BDL_NOT_PLAYING'; END IF;
    v_state := v_state || jsonb_build_object(
      'dead', '[]'::jsonb,
      'result', jsonb_build_object(
        'reason', 'resign',
        'winnerColor', 3 - v_my,
        'winner', CASE WHEN v_my = 1 THEN 'white' ELSE 'black' END,
        'resignedBy', CASE WHEN v_my = 1 THEN 'black' ELSE 'white' END,
        'ruleId', r.rule
      )
    );
    UPDATE public.game_baduk_rooms SET state = v_state, status = 'finished', updated_at = now() WHERE id = r.id;

  ELSIF v_action = 'rematch' THEN
    IF r.status <> 'finished' THEN RAISE EXCEPTION 'BDL_NOT_FINISHED'; END IF;
    IF jsonb_array_length(r.players) < 2 THEN RAISE EXCEPTION 'BDL_NEED_PLAYERS'; END IF;
    v_state := public._gemu_bdl_init_state(v_n, (v_state->>'white_id')::uuid)
      || jsonb_build_object(
        'black_id', v_state->'white_id',
        'white_id', v_state->'black_id'
      );
    UPDATE public.game_baduk_rooms SET state = v_state, status = 'playing', updated_at = now() WHERE id = r.id;

  ELSE
    RAISE EXCEPTION 'BDL_BAD_ACTION';
  END IF;

  SELECT * INTO r FROM public.game_baduk_rooms WHERE id = r.id;
  RETURN public._gemu_bdl_view(r, v_u);
END $$;
REVOKE ALL ON FUNCTION public.gemu_bdl_action(text, uuid, text, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.gemu_bdl_action(text, uuid, text, jsonb) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.gemu_bdl_leave_room(p_token text, p_room_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE
  v_u uuid := public._gemu_bank_user(p_token);
  r public.game_baduk_rooms%ROWTYPE;
  v_my int;
  v_state jsonb;
  v_players jsonb;
BEGIN
  SELECT * INTO r FROM public.game_baduk_rooms WHERE id = p_room_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'BDL_ROOM_NOT_FOUND'; END IF;
  v_state := coalesce(r.state, '{}'::jsonb);
  v_my := CASE
    WHEN coalesce(v_state->>'black_id', '') = v_u::text THEN 1
    WHEN coalesce(v_state->>'white_id', '') = v_u::text THEN 2
    ELSE 0 END;
  IF v_my = 0 THEN RAISE EXCEPTION 'BDL_NOT_IN_ROOM'; END IF;
  IF r.status IN ('playing', 'scoring') THEN
    v_state := v_state || jsonb_build_object(
      'result', jsonb_build_object(
        'reason', 'leave',
        'winnerColor', 3 - v_my,
        'winner', CASE WHEN v_my = 1 THEN 'white' ELSE 'black' END,
        'resignedBy', CASE WHEN v_my = 1 THEN 'black' ELSE 'white' END,
        'ruleId', r.rule
      )
    );
    UPDATE public.game_baduk_rooms SET state = v_state, status = 'finished', updated_at = now() WHERE id = r.id;
    SELECT * INTO r FROM public.game_baduk_rooms WHERE id = r.id;
    RETURN public._gemu_bdl_view(r, v_u) || jsonb_build_object('left', true, 'forfeit', true);
  END IF;
  -- waiting(호스트 혼자) 또는 finished → 방 삭제
  DELETE FROM public.game_baduk_rooms WHERE id = r.id;
  RETURN jsonb_build_object('ok', true, 'left', true, 'deleted', true);
END $$;
REVOKE ALL ON FUNCTION public.gemu_bdl_leave_room(text, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.gemu_bdl_leave_room(text, uuid) TO anon, authenticated;

/* ---------- 5. 바둑 보상 ---------- */
CREATE OR REPLACE FUNCTION public.gemu_baduk_claim_reward(
  p_token text, p_mode text, p_outcome text, p_match_id text
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE
  v_u uuid := public._gemu_bank_user(p_token);
  v_profile public.game_profiles%ROWTYPE;
  v_coins int := 0;
  v_xp int := 0;
  v_claim bigint;
  v_reason text;
  v_mode_label text;
  v_frozen text;
BEGIN
  IF p_mode NOT IN ('ai_easy','ai_medium','ai_hard','local','online') THEN
    RETURN jsonb_build_object('ok', false, 'message', '게임 모드가 올바르지 않습니다.');
  END IF;
  IF p_outcome NOT IN ('win','lose','draw') THEN
    RETURN jsonb_build_object('ok', false, 'message', '승패 값이 올바르지 않습니다.');
  END IF;
  IF p_match_id IS NULL OR length(p_match_id) < 8 OR length(p_match_id) > 100 THEN
    RETURN jsonb_build_object('ok', false, 'message', '판 식별값이 올바르지 않습니다.');
  END IF;
  SELECT * INTO v_profile FROM public.game_profiles WHERE id = v_u FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'message', '게임 계정을 찾을 수 없습니다.');
  END IF;
  IF to_regprocedure('public._penalty_account_frozen_reason(uuid)') IS NOT NULL THEN
    EXECUTE 'SELECT public._penalty_account_frozen_reason($1)' INTO v_frozen USING v_profile.id;
    IF v_frozen IS NOT NULL THEN
      RETURN jsonb_build_object('ok', false, 'account_frozen', true,
        'message', '계정이 정지되어 바둑 보상을 받을 수 없습니다. (' || v_frozen || ')');
    END IF;
  END IF;
  IF p_outcome = 'win' THEN
    v_coins := CASE p_mode
      WHEN 'ai_easy' THEN 6
      WHEN 'ai_medium' THEN 10
      WHEN 'ai_hard' THEN 15
      WHEN 'local' THEN 2
      WHEN 'online' THEN 10
    END;
    v_xp := v_coins;
  ELSE
    v_coins := 0;
    v_xp := 1;
  END IF;
  v_mode_label := CASE p_mode
    WHEN 'ai_easy' THEN 'AI 1~3단계'
    WHEN 'ai_medium' THEN 'AI 4~7단계'
    WHEN 'ai_hard' THEN 'AI 8~10단계'
    WHEN 'local' THEN '로컬 2인'
    WHEN 'online' THEN '온라인 대전'
  END;
  INSERT INTO public.game_baduk_reward_claims(profile_id, mode, outcome, match_id, coins_awarded, xp_awarded)
  VALUES (v_profile.id, p_mode, p_outcome, p_match_id, v_coins, v_xp)
  ON CONFLICT (profile_id, match_id) DO NOTHING
  RETURNING id INTO v_claim;
  IF v_claim IS NULL THEN
    RETURN jsonb_build_object('ok', true, 'duplicate', true,
      'coins', v_profile.coins, 'xp', v_profile.xp, 'granted_coins', 0, 'granted_xp', 0);
  END IF;
  UPDATE public.game_profiles
     SET coins = coins + v_coins, xp = xp + v_xp, updated_at = now()
   WHERE id = v_profile.id
   RETURNING * INTO v_profile;
  IF v_coins > 0 THEN
    v_reason := '바둑 승리 (' || v_mode_label || ')';
    INSERT INTO public.coin_transactions(profile_id, amount, reason)
    VALUES (v_profile.id, v_coins, v_reason);
  END IF;
  RETURN jsonb_build_object('ok', true, 'duplicate', false,
    'coins', v_profile.coins, 'xp', v_profile.xp,
    'granted_coins', v_coins, 'granted_xp', v_xp);
END $$;
REVOKE ALL ON FUNCTION public.gemu_baduk_claim_reward(text, text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.gemu_baduk_claim_reward(text, text, text, text) TO anon, authenticated;

NOTIFY pgrst, 'reload schema';
COMMIT;
