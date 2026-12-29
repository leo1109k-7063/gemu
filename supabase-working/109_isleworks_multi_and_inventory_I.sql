-- 게임놀이터 109 / IsleWorks 멀티 전용 · Developer 전용 창작 모드 · 계정 아이템/월드 저장
-- -----------------------------------------------------------------
-- 사용자 요청: "IsleWorks 무조건 멀티만 되게 하고 창작 모드는 Dev만 가능하게, 아이템 계정에 저장"
-- 선행: 53·74(은행 세션 토큰 _gemu_bank_user), 63(game_tester_roles·gemu_tester_status_20261209), game_profiles
-- 이 파일이 하는 일
--  1) 표 public.isleworks_worlds (id text PK, name, seed, created_at, updated_at — 기본 'main' 섬 1개)
--  2) 표 public.isleworks_world_edits (world_id, k int, t smallint, updated_by, updated_at, PK(world_id,k))
--       블록 변경분(delta)만 저장. k = x + 80*(z + 80*y), 80x80x36 = 230400칸. t=0 은 공기(파괴).
--  3) 표 public.isleworks_player_saves (user_id, world_id, state jsonb, created_at, updated_at, PK(user_id,world_id))
--       인벤토리·핫바·도구 내구도·생존 바이탈·플레이 통계·워크숍 메타 등 계정 저장.
--  4) RLS ON + PUBLIC/anon/authenticated 직접 접근 전면 회수. SECURITY DEFINER RPC 로만 접근.
--  5) RPC (은행 세션 토큰 p_token)
--       gemu_isle_join_world(p_token, p_world DEFAULT 'main')
--         → Tester/Developer 확인 후 월드 seed · 전체 변경분(edits) · 본인 세이브 · is_developer · 닉네임 반환
--       gemu_isle_save_player(p_token, p_state jsonb, p_world DEFAULT 'main')
--         → 서버에서 상태 검증·정규화 후 저장. Developer 가 아니면 창작 모드·비행을 생존 모드로 강제.
--       gemu_isle_apply_edits(p_token, p_edits jsonb, p_world DEFAULT 'main')
--         → [[k,t],...] 배치 upsert. Developer 가 아니면 1회 64개, Developer 는 1024개 상한.
--  6) 내부 헬퍼(_gemu_isle_*)는 실행 권한 회수. 기존 표·함수는 건드리지 않는다. 재실행 안전.
-- -----------------------------------------------------------------
BEGIN;
SELECT pg_advisory_xact_lock(691210, 109);

/* ---------- 0. 선행 확인 ---------- */
DO $$ BEGIN
  IF to_regprocedure('public._gemu_bank_user(text)') IS NULL THEN
    RAISE EXCEPTION '53·74번 은행/토큰 SQL 먼저 실행';
  END IF;
  IF to_regclass('public.game_profiles') IS NULL THEN
    RAISE EXCEPTION 'game_profiles 표가 없습니다';
  END IF;
  IF to_regclass('public.game_tester_roles') IS NULL THEN
    RAISE EXCEPTION '63번 테스터 역할 SQL 먼저 실행';
  END IF;
END $$;

/* ---------- 1. 월드 표 ---------- */
CREATE TABLE IF NOT EXISTS public.isleworks_worlds (
  id text PRIMARY KEY CHECK (id ~ '^[a-z0-9_-]{1,32}$'),
  name text NOT NULL DEFAULT '공유 섬',
  seed bigint NOT NULL DEFAULT 20261229,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.isleworks_worlds ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.isleworks_worlds FROM PUBLIC, anon, authenticated;

INSERT INTO public.isleworks_worlds(id, name, seed)
VALUES ('main', '메인 공유 섬', 20261229)
ON CONFLICT (id) DO NOTHING;

/* ---------- 2. 블록 변경분 표 (delta) ---------- */
CREATE TABLE IF NOT EXISTS public.isleworks_world_edits (
  world_id text NOT NULL REFERENCES public.isleworks_worlds(id) ON DELETE CASCADE,
  k integer NOT NULL CHECK (k >= 6400 AND k < 230400),
  t smallint NOT NULL CHECK (t >= 0 AND t <= 57),
  updated_by uuid,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (world_id, k)
);
ALTER TABLE public.isleworks_world_edits ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.isleworks_world_edits FROM PUBLIC, anon, authenticated;

/* ---------- 3. 계정 플레이어 세이브 표 ---------- */
CREATE TABLE IF NOT EXISTS public.isleworks_player_saves (
  user_id uuid NOT NULL REFERENCES public.game_profiles(id) ON DELETE CASCADE,
  world_id text NOT NULL REFERENCES public.isleworks_worlds(id) ON DELETE CASCADE,
  state jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(state) = 'object'),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, world_id)
);
ALTER TABLE public.isleworks_player_saves ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.isleworks_player_saves FROM PUBLIC, anon, authenticated;

/* ---------- 4. 내부 헬퍼 ---------- */
CREATE OR REPLACE FUNCTION public._gemu_isle_int(p_text text, p_lo integer, p_hi integer, p_def integer)
RETURNS integer LANGUAGE plpgsql IMMUTABLE SET search_path = pg_catalog, public AS $$
BEGIN
  IF p_text IS NULL OR p_text !~ '^-?[0-9]{1,9}$' THEN RETURN p_def; END IF;
  RETURN least(p_hi, greatest(p_lo, p_text::integer));
END $$;

CREATE OR REPLACE FUNCTION public._gemu_isle_num(p_text text, p_lo numeric, p_hi numeric, p_def numeric)
RETURNS numeric LANGUAGE plpgsql IMMUTABLE SET search_path = pg_catalog, public AS $$
BEGIN
  IF p_text IS NULL OR p_text !~ '^-?[0-9]{1,9}(\.[0-9]{1,4})?$' THEN RETURN p_def; END IF;
  RETURN round(least(p_hi, greatest(p_lo, p_text::numeric)), 3);
END $$;

CREATE OR REPLACE FUNCTION public._gemu_isle_id(p_text text)
RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path = pg_catalog, public AS $$
  SELECT coalesce(p_text ~ '^[0-9]{1,3}$'
    AND (p_text::integer BETWEEN 1 AND 57 OR p_text::integer BETWEEN 101 AND 124), false);
$$;

CREATE OR REPLACE FUNCTION public._gemu_isle_bar(p jsonb, p_def integer[])
RETURNS jsonb LANGUAGE plpgsql IMMUTABLE SET search_path = pg_catalog, public AS $$
DECLARE r jsonb := '[]'::jsonb; i integer; v integer;
BEGIN
  IF p IS NULL OR jsonb_typeof(p) <> 'array' OR jsonb_array_length(p) <> 9 THEN
    RETURN to_jsonb(p_def);
  END IF;
  FOR i IN 0..8 LOOP
    IF jsonb_typeof(p -> i) = 'number' AND public._gemu_isle_id(p ->> i) THEN
      v := (p ->> i)::integer;
    ELSE
      v := 0;
    END IF;
    r := r || to_jsonb(v);
  END LOOP;
  RETURN r;
END $$;

-- 상태(jsonb) 전체를 서버에서 검증·정규화한다. p_dev=false 면 창작·비행은 언제나 제거된다.
CREATE OR REPLACE FUNCTION public._gemu_isle_state(p_state jsonb, p_dev boolean)
RETURNS jsonb LANGUAGE plpgsql STABLE SET search_path = pg_catalog, public AS $$
DECLARE
  f jsonb := '{}'::jsonb;
  out_f jsonb := '{}'::jsonb;
  bag jsonb := '{}'::jsonb;
  dur jsonb := '{}'::jsonb;
  k text; v jsonb; iv integer; mx integer; cnt integer := 0;
  mode text; fly boolean; sel integer;
  storage_out jsonb := '{}'::jsonb; box_out jsonb; box_in jsonb; bk text; bv jsonb;
  farm_out jsonb := '{}'::jsonb;
  goals_out jsonb := '{}'::jsonb;
  home_out jsonb := 'null'::jsonb;
  meta_out jsonb := '{}'::jsonb; meta_in jsonb; e jsonb; eo jsonb; it_out jsonb; it_in jsonb; it_k text; it_v jsonb;
  ws_out jsonb;
  px numeric; py numeric; pz numeric;
  player_out jsonb := 'null'::jsonb;
BEGIN
  IF p_state IS NOT NULL AND jsonb_typeof(p_state) = 'object' THEN
    IF jsonb_typeof(p_state -> 'frontier') = 'object' THEN f := p_state -> 'frontier'; END IF;
  END IF;

  mode := CASE WHEN coalesce(p_dev, false) AND f ->> 'mode' = 'creative' THEN 'creative' ELSE 'survival' END;
  fly := (mode = 'creative') AND coalesce(f -> 'fly' = 'true'::jsonb, false) OR (mode = 'creative') AND coalesce(p_state -> 'fly' = 'true'::jsonb, false);
  sel := public._gemu_isle_int(p_state ->> 'selected', 0, 8, 0);

  -- 가방: 블록 1..57, 아이템 101..124 만. 최대 200종, 수량 1..99999
  IF jsonb_typeof(f -> 'bag') = 'object' THEN
    FOR k, v IN SELECT key, value FROM jsonb_each(f -> 'bag') LOOP
      cnt := cnt + 1;
      CONTINUE WHEN cnt > 200 OR NOT public._gemu_isle_id(k) OR jsonb_typeof(v) <> 'number';
      iv := public._gemu_isle_int(v #>> '{}', 0, 99999, 0);
      IF iv > 0 THEN bag := bag || jsonb_build_object(k, iv); END IF;
    END LOOP;
  END IF;

  -- 도구 내구도: toolMeta 9종만, 1..최대
  IF jsonb_typeof(f -> 'dur') = 'object' THEN
    FOR k, v IN SELECT key, value FROM jsonb_each(f -> 'dur') LOOP
      mx := CASE k
        WHEN '101' THEN 85 WHEN '102' THEN 180 WHEN '103' THEN 350 WHEN '104' THEN 100
        WHEN '105' THEN 220 WHEN '106' THEN 140 WHEN '107' THEN 160 WHEN '109' THEN 180
        WHEN '110' THEN 350 ELSE 0 END;
      CONTINUE WHEN mx = 0 OR jsonb_typeof(v) <> 'number' OR NOT (bag ? k);
      dur := dur || jsonb_build_object(k, public._gemu_isle_int(v #>> '{}', 1, mx, mx));
    END LOOP;
  END IF;

  -- 보급 상자 storage: 위치 키(0..230399) → {아이템: 수량}. 상자 256개, 상자당 64종, 수량 1..9999
  IF jsonb_typeof(f -> 'storage') = 'object' THEN
    cnt := 0;
    FOR k, v IN SELECT key, value FROM jsonb_each(f -> 'storage') LOOP
      cnt := cnt + 1;
      CONTINUE WHEN cnt > 256 OR k !~ '^[0-9]{1,6}$' OR k::integer > 230399 OR jsonb_typeof(v) <> 'object';
      box_out := '{}'::jsonb; iv := 0;
      FOR bk, bv IN SELECT key, value FROM jsonb_each(v) LOOP
        iv := iv + 1;
        CONTINUE WHEN iv > 64 OR NOT public._gemu_isle_id(bk) OR jsonb_typeof(bv) <> 'number';
        mx := public._gemu_isle_int(bv #>> '{}', 0, 9999, 0);
        IF mx > 0 THEN box_out := box_out || jsonb_build_object(bk, mx); END IF;
      END LOOP;
      storage_out := storage_out || jsonb_build_object(k, box_out);
    END LOOP;
  END IF;

  -- 농장 예약 시각
  IF jsonb_typeof(f -> 'farm') = 'object' THEN
    cnt := 0;
    FOR k, v IN SELECT key, value FROM jsonb_each(f -> 'farm') LOOP
      cnt := cnt + 1;
      CONTINUE WHEN cnt > 512 OR k !~ '^[0-9]{1,6}$' OR k::integer > 230399 OR jsonb_typeof(v) <> 'number';
      farm_out := farm_out || jsonb_build_object(k, public._gemu_isle_num(v #>> '{}', 0, 100000000, 0));
    END LOOP;
  END IF;

  -- 탐험 목표
  IF jsonb_typeof(f -> 'goals') = 'object' THEN
    cnt := 0;
    FOR k, v IN SELECT key, value FROM jsonb_each(f -> 'goals') LOOP
      cnt := cnt + 1;
      CONTINUE WHEN cnt > 32 OR length(k) > 24 OR jsonb_typeof(v) <> 'boolean';
      goals_out := goals_out || jsonb_build_object(k, (v = 'true'::jsonb));
    END LOOP;
  END IF;

  -- 휴식 자리 home
  IF jsonb_typeof(f -> 'home') = 'object' THEN
    px := public._gemu_isle_num(f -> 'home' ->> 'x', 0, 80, -1);
    py := public._gemu_isle_num(f -> 'home' ->> 'y', 0, 60, -1);
    pz := public._gemu_isle_num(f -> 'home' ->> 'z', 0, 80, -1);
    IF px >= 0 AND py >= 0 AND pz >= 0 THEN
      home_out := jsonb_build_object('x', px, 'y', py, 'z', pz);
    END IF;
  END IF;

  -- 워크숍 장치 메타 (cmeta) — 최대 4096개
  ws_out := '{}'::jsonb;
  IF jsonb_typeof(f -> 'workshop') = 'object' AND jsonb_typeof(f -> 'workshop' -> 'meta') = 'object' THEN
    meta_in := f -> 'workshop' -> 'meta';
    cnt := 0;
    FOR k, v IN SELECT key, value FROM jsonb_each(meta_in) LOOP
      cnt := cnt + 1;
      CONTINUE WHEN cnt > 4096 OR k !~ '^[0-9]{1,6}$' OR k::integer > 230399 OR jsonb_typeof(v) <> 'object';
      eo := jsonb_build_object(
        'dir', public._gemu_isle_int(v ->> 'dir', 0, 3, 0),
        'delay', public._gemu_isle_int(v ->> 'delay', 1, 4, 2),
        'period', public._gemu_isle_num(v ->> 'period', 0.4, 4, 1.2),
        'on', (v -> 'on' = 'true'::jsonb),
        'owner', public._gemu_isle_int(v ->> 'owner', -1, 230399, -1),
        'extended', (v -> 'extended' = 'true'::jsonb),
        'until', public._gemu_isle_num(v ->> 'until', 0, 100000000, 0)
      );
      IF jsonb_typeof(v -> 'text') = 'string' THEN
        eo := eo || jsonb_build_object('text', left(v ->> 'text', 120));
      END IF;
      IF jsonb_typeof(v -> 'items') = 'object' THEN
        it_out := '{}'::jsonb; iv := 0;
        FOR it_k, it_v IN SELECT key, value FROM jsonb_each(v -> 'items') LOOP
          iv := iv + 1;
          CONTINUE WHEN iv > 32 OR NOT public._gemu_isle_id(it_k) OR jsonb_typeof(it_v) <> 'number';
          mx := public._gemu_isle_int(it_v #>> '{}', 0, 9999, 0);
          IF mx > 0 THEN it_out := it_out || jsonb_build_object(it_k, mx); END IF;
        END LOOP;
        eo := eo || jsonb_build_object('items', it_out);
      END IF;
      meta_out := meta_out || jsonb_build_object(k, eo);
    END LOOP;
  END IF;
  ws_out := jsonb_build_object('meta', meta_out);

  out_f := jsonb_build_object(
    'mode', mode,
    'bag', bag,
    'dur', dur,
    'barSurv', public._gemu_isle_bar(f -> 'barSurv', ARRAY[101,104,2,5,116,114,15,18,109]),
    'barCreative', public._gemu_isle_bar(f -> 'barCreative', ARRAY[1,15,28,31,39,34,42,40,32]),
    'hp', public._gemu_isle_num(f ->> 'hp', 1, 20, 20),
    'hunger', public._gemu_isle_num(f ->> 'hunger', 0, 20, 20),
    'air', public._gemu_isle_num(f ->> 'air', 0, 10, 10),
    'clock', public._gemu_isle_num(f ->> 'clock', 0, 100000000, 90),
    'playSeconds', public._gemu_isle_num(f ->> 'playSeconds', 0, 100000000, 0),
    'storage', storage_out,
    'farm', farm_out,
    'home', home_out,
    'armor', (f -> 'armor' = 'true'::jsonb),
    'goals', goals_out,
    'questDone', (f -> 'questDone' = 'true'::jsonb),
    'weather', CASE WHEN f ->> 'weather' = 'rain' THEN 'rain' ELSE 'clear' END,
    'workshop', ws_out
  );

  IF p_state IS NOT NULL AND jsonb_typeof(p_state) = 'object' AND jsonb_typeof(p_state -> 'player') = 'object' THEN
    px := public._gemu_isle_num(p_state -> 'player' ->> 'x', 1, 79, -1);
    py := public._gemu_isle_num(p_state -> 'player' ->> 'y', 0.5, 60, -1);
    pz := public._gemu_isle_num(p_state -> 'player' ->> 'z', 1, 79, -1);
    IF px >= 0 AND py >= 0 AND pz >= 0 THEN
      player_out := jsonb_build_object(
        'x', px, 'y', py, 'z', pz,
        'yaw', public._gemu_isle_num(p_state -> 'player' ->> 'yaw', -7, 7, 0),
        'pitch', public._gemu_isle_num(p_state -> 'player' ->> 'pitch', -1.6, 1.6, -0.11),
        'vy', 0, 'ground', false
      );
    END IF;
  END IF;

  RETURN jsonb_build_object('player', player_out, 'fly', fly, 'selected', sel, 'frontier', out_f);
END $$;

-- 세션 토큰 → Tester/Developer 확인. 둘 다 아니면 ISLE_TESTER_ONLY.
CREATE OR REPLACE FUNCTION public._gemu_isle_auth(p_token text)
RETURNS TABLE(uid uuid, nickname text, is_dev boolean, is_tester boolean)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE v_uid uuid; v_nick text; v_dev boolean; v_test boolean;
BEGIN
  v_uid := public._gemu_bank_user(p_token);
  SELECT p.nickname, coalesce(p.is_developer, false) INTO v_nick, v_dev
    FROM public.game_profiles p WHERE p.id = v_uid;
  IF v_nick IS NULL THEN RAISE EXCEPTION 'ISLE_ACCOUNT_MISSING'; END IF;
  SELECT EXISTS(SELECT 1 FROM public.game_tester_roles t WHERE t.profile_id = v_uid) INTO v_test;
  IF NOT (v_dev OR v_test) THEN RAISE EXCEPTION 'ISLE_TESTER_ONLY'; END IF;
  RETURN QUERY SELECT v_uid, v_nick, v_dev, v_test;
END $$;

CREATE OR REPLACE FUNCTION public._gemu_isle_world(p_world text)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE v text;
BEGIN
  v := lower(coalesce(nullif(trim(p_world), ''), 'main'));
  IF v !~ '^[a-z0-9_-]{1,32}$' THEN RAISE EXCEPTION 'ISLE_BAD_WORLD'; END IF;
  INSERT INTO public.isleworks_worlds(id) VALUES (v) ON CONFLICT (id) DO NOTHING;
  RETURN v;
END $$;

/* ---------- 5. RPC ---------- */
CREATE OR REPLACE FUNCTION public.gemu_isle_join_world(p_token text, p_world text DEFAULT 'main')
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE
  v_uid uuid; v_nick text; v_dev boolean; v_test boolean; v_world text;
  v_seed bigint; v_edits jsonb; v_save jsonb;
BEGIN
  SELECT * INTO v_uid, v_nick, v_dev, v_test FROM public._gemu_isle_auth(p_token);
  v_world := public._gemu_isle_world(p_world);
  SELECT seed INTO v_seed FROM public.isleworks_worlds WHERE id = v_world;

  SELECT coalesce(jsonb_object_agg(k::text, t), '{}'::jsonb) INTO v_edits
    FROM public.isleworks_world_edits WHERE world_id = v_world;

  SELECT state INTO v_save FROM public.isleworks_player_saves
    WHERE user_id = v_uid AND world_id = v_world;

  IF v_save IS NOT NULL THEN
    -- 저장된 상태도 읽을 때 한 번 더 정규화. 비개발자에게 창작·비행이 남아 있지 않게.
    v_save := public._gemu_isle_state(v_save, v_dev);
  END IF;

  RETURN jsonb_build_object(
    'ok', true, 'world', jsonb_build_object('id', v_world, 'seed', v_seed),
    'edits', v_edits, 'edit_count', (SELECT count(*) FROM jsonb_object_keys(v_edits)),
    'save', v_save, 'is_developer', v_dev, 'is_tester', v_test,
    'nickname', v_nick, 'user_id', v_uid
  );
END $$;

CREATE OR REPLACE FUNCTION public.gemu_isle_save_player(p_token text, p_state jsonb, p_world text DEFAULT 'main')
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE
  v_uid uuid; v_nick text; v_dev boolean; v_test boolean; v_world text;
  v_clean jsonb; v_forced boolean; v_ts timestamptz := now();
BEGIN
  SELECT * INTO v_uid, v_nick, v_dev, v_test FROM public._gemu_isle_auth(p_token);
  IF p_state IS NULL OR jsonb_typeof(p_state) <> 'object' THEN RAISE EXCEPTION 'ISLE_BAD_STATE'; END IF;
  IF octet_length(p_state::text) > 300000 THEN RAISE EXCEPTION 'ISLE_STATE_TOO_LARGE'; END IF;
  v_world := public._gemu_isle_world(p_world);

  v_clean := public._gemu_isle_state(p_state, v_dev);
  v_forced := coalesce((NOT v_dev) AND coalesce(p_state -> 'frontier' ->> 'mode', '') = 'creative', false);

  INSERT INTO public.isleworks_player_saves(user_id, world_id, state, created_at, updated_at)
  VALUES (v_uid, v_world, v_clean, v_ts, v_ts)
  ON CONFLICT (user_id, world_id) DO UPDATE
    SET state = EXCLUDED.state, updated_at = EXCLUDED.updated_at;

  RETURN jsonb_build_object(
    'ok', true, 'saved_at', v_ts, 'world', v_world,
    'forced_survival', v_forced, 'mode', v_clean -> 'frontier' ->> 'mode',
    'items', (SELECT count(*) FROM jsonb_object_keys(v_clean -> 'frontier' -> 'bag'))
  );
END $$;

CREATE OR REPLACE FUNCTION public.gemu_isle_apply_edits(p_token text, p_edits jsonb, p_world text DEFAULT 'main')
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE
  v_uid uuid; v_nick text; v_dev boolean; v_test boolean; v_world text;
  v_max integer; v_n integer; v_applied integer := 0; v_rejected integer := 0;
  rec jsonb; v_k integer; v_t integer;
BEGIN
  SELECT * INTO v_uid, v_nick, v_dev, v_test FROM public._gemu_isle_auth(p_token);
  v_world := public._gemu_isle_world(p_world);
  IF p_edits IS NULL OR jsonb_typeof(p_edits) <> 'array' THEN RAISE EXCEPTION 'ISLE_BAD_EDITS'; END IF;
  v_n := jsonb_array_length(p_edits);
  IF v_n = 0 THEN RETURN jsonb_build_object('ok', true, 'applied', 0, 'rejected', 0); END IF;
  v_max := CASE WHEN v_dev THEN 1024 ELSE 64 END;
  IF v_n > v_max THEN RAISE EXCEPTION 'ISLE_TOO_MANY_EDITS'; END IF;

  FOR rec IN SELECT value FROM jsonb_array_elements(p_edits) LOOP
    IF jsonb_typeof(rec) <> 'array' OR jsonb_array_length(rec) <> 2
       OR jsonb_typeof(rec -> 0) <> 'number' OR jsonb_typeof(rec -> 1) <> 'number'
       OR (rec ->> 0) !~ '^[0-9]{1,6}$' OR (rec ->> 1) !~ '^[0-9]{1,2}$' THEN
      v_rejected := v_rejected + 1; CONTINUE;
    END IF;
    v_k := (rec ->> 0)::integer; v_t := (rec ->> 1)::integer;
    -- y >= 1 (k >= 80*80) 이고 월드 범위 안, 블록 id 0..57 만
    IF v_k < 6400 OR v_k >= 230400 OR v_t < 0 OR v_t > 57 THEN
      v_rejected := v_rejected + 1; CONTINUE;
    END IF;
    INSERT INTO public.isleworks_world_edits(world_id, k, t, updated_by, updated_at)
    VALUES (v_world, v_k, v_t, v_uid, now())
    ON CONFLICT (world_id, k) DO UPDATE
      SET t = EXCLUDED.t, updated_by = EXCLUDED.updated_by, updated_at = now();
    v_applied := v_applied + 1;
  END LOOP;

  IF v_applied > 0 THEN
    UPDATE public.isleworks_worlds SET updated_at = now() WHERE id = v_world;
  END IF;
  RETURN jsonb_build_object('ok', true, 'applied', v_applied, 'rejected', v_rejected);
END $$;

/* ---------- 6. 권한 ---------- */
REVOKE ALL ON FUNCTION public._gemu_isle_int(text, integer, integer, integer) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public._gemu_isle_num(text, numeric, numeric, numeric) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public._gemu_isle_id(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public._gemu_isle_bar(jsonb, integer[]) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public._gemu_isle_state(jsonb, boolean) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public._gemu_isle_auth(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public._gemu_isle_world(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.gemu_isle_join_world(text, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.gemu_isle_save_player(text, jsonb, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.gemu_isle_apply_edits(text, jsonb, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.gemu_isle_join_world(text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.gemu_isle_save_player(text, jsonb, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.gemu_isle_apply_edits(text, jsonb, text) TO anon, authenticated;

NOTIFY pgrst, 'reload schema';
COMMIT;
