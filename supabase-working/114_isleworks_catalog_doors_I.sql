-- 114 / IsleWorks 해안 공방 카탈로그·문 월드 상태 확장
-- 109 적용된 운영 DB 전용. 기존 계정/월드 행 유지. 109 재실행 금지.
BEGIN;
SELECT pg_advisory_xact_lock(691210,109);
DO $$ BEGIN
 IF to_regclass('public.isleworks_world_edits') IS NULL OR
    to_regprocedure('public._gemu_isle_state(jsonb,boolean)') IS NULL THEN
   RAISE EXCEPTION '109번 IsleWorks SQL 먼저 적용 필요';
 END IF;
END $$;
ALTER TABLE public.isleworks_world_edits DROP CONSTRAINT IF EXISTS isleworks_world_edits_t_check;
ALTER TABLE public.isleworks_world_edits ADD CONSTRAINT isleworks_world_edits_t_check
 CHECK (t BETWEEN 0 AND 57 OR t BETWEEN 200 AND 231 OR t BETWEEN 300 AND 554);

CREATE OR REPLACE FUNCTION public._gemu_isle_id(p_text text)
RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path = pg_catalog, public AS $$
  SELECT coalesce(CASE WHEN p_text ~ '^[0-9]{1,3}$' THEN (p_text::integer BETWEEN 1 AND 57 OR p_text::integer BETWEEN 101 AND 124 OR p_text::integer BETWEEN 300 AND 554 OR p_text::integer BETWEEN 800 AND 954) ELSE false END, false);
$$;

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

  -- 가방: 블록 1..57, 아이템 101..124 만. 최대 512종, 수량 1..99999
  IF jsonb_typeof(f -> 'bag') = 'object' THEN
    FOR k, v IN SELECT key, value FROM jsonb_each(f -> 'bag') LOOP
      cnt := cnt + 1;
      CONTINUE WHEN cnt > 512 OR NOT public._gemu_isle_id(k) OR jsonb_typeof(v) <> 'number';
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
        WHEN '110' THEN 350
        WHEN '817' THEN 185
        WHEN '818' THEN 185
        WHEN '819' THEN 185
        WHEN '820' THEN 185
        WHEN '821' THEN 195
        WHEN '827' THEN 210
        WHEN '828' THEN 210
        WHEN '829' THEN 210
        WHEN '830' THEN 210
        WHEN '831' THEN 220
        WHEN '837' THEN 235
        WHEN '838' THEN 235
        WHEN '839' THEN 235
        WHEN '840' THEN 235
        WHEN '841' THEN 245
        WHEN '847' THEN 260
        WHEN '848' THEN 260
        WHEN '849' THEN 260
        WHEN '850' THEN 260
        WHEN '851' THEN 270
        WHEN '857' THEN 285
        WHEN '858' THEN 285
        WHEN '859' THEN 285
        WHEN '860' THEN 285
        WHEN '861' THEN 295
        WHEN '867' THEN 310
        WHEN '868' THEN 310
        WHEN '869' THEN 310
        WHEN '870' THEN 310
        WHEN '871' THEN 320
        WHEN '877' THEN 335
        WHEN '878' THEN 335
        WHEN '879' THEN 335
        WHEN '880' THEN 335
        WHEN '881' THEN 345
        WHEN '887' THEN 360
        WHEN '888' THEN 360
        WHEN '889' THEN 360
        WHEN '890' THEN 360
        WHEN '891' THEN 370
        ELSE 0 END;
      CONTINUE WHEN mx = 0 OR jsonb_typeof(v) <> 'number' OR NOT (bag ? k);
      dur := dur || jsonb_build_object(k, public._gemu_isle_int(v #>> '{}', 1, mx, mx));
    END LOOP;
  END IF;

  -- 보급 상자 storage: 위치 키(0..230399) → {아이템: 수량}. 상자 256개, 상자당 512종, 수량 1..9999
  IF jsonb_typeof(f -> 'storage') = 'object' THEN
    cnt := 0;
    FOR k, v IN SELECT key, value FROM jsonb_each(f -> 'storage') LOOP
      cnt := cnt + 1;
      CONTINUE WHEN cnt > 256 OR k !~ '^[0-9]{1,6}$' OR k::integer > 230399 OR jsonb_typeof(v) <> 'object';
      box_out := '{}'::jsonb; iv := 0;
      FOR bk, bv IN SELECT key, value FROM jsonb_each(v) LOOP
        iv := iv + 1;
        CONTINUE WHEN iv > 512 OR NOT public._gemu_isle_id(bk) OR jsonb_typeof(bv) <> 'number';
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
          CONTINUE WHEN iv > 512 OR NOT public._gemu_isle_id(it_k) OR jsonb_typeof(it_v) <> 'number';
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
    'ok', true, 'catalog_version', 2, 'world', jsonb_build_object('id', v_world, 'seed', v_seed),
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
  IF p_state ->> 'catalog_version' IS DISTINCT FROM '2' THEN RAISE EXCEPTION 'ISLE_CLIENT_UPDATE_REQUIRED'; END IF;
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

CREATE OR REPLACE FUNCTION public.gemu_isle_apply_edits_v2(p_token text, p_edits jsonb, p_world text DEFAULT 'main')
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
       OR (rec ->> 0) !~ '^[0-9]{1,6}$' OR (rec ->> 1) !~ '^[0-9]{1,3}$' THEN
      v_rejected := v_rejected + 1; CONTINUE;
    END IF;
    v_k := (rec ->> 0)::integer; v_t := (rec ->> 1)::integer;
    -- y >= 1 (k >= 80*80) 이고 월드 범위 안, 허용된 블록 ID만
    IF v_k < 6400 OR v_k >= 230400 OR NOT (v_t BETWEEN 0 AND 57 OR v_t BETWEEN 200 AND 231 OR v_t BETWEEN 300 AND 554) THEN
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
REVOKE ALL ON FUNCTION public._gemu_isle_id(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public._gemu_isle_state(jsonb, boolean) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.gemu_isle_join_world(text,text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.gemu_isle_apply_edits(text,jsonb,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.gemu_isle_join_world(text,text) TO anon, authenticated;
REVOKE ALL ON FUNCTION public.gemu_isle_apply_edits_v2(text,jsonb,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.gemu_isle_apply_edits_v2(text,jsonb,text) TO anon, authenticated;
REVOKE ALL ON FUNCTION public.gemu_isle_save_player(text,jsonb,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.gemu_isle_save_player(text,jsonb,text) TO anon, authenticated;
-- 읽기 전용 자기점검 (실패 시 전체 트랜잭션 롤백).
DO $$
DECLARE normalized jsonb;
BEGIN
  normalized := public._gemu_isle_state('{"frontier":{"mode":"creative","bag":{"26":2,"300":3,"554":1,"800":4,"954":1,"200":1},"barSurv":[300,554,800,954,26,0,0,0,0]}}'::jsonb, false);
  IF normalized #>> '{frontier,mode}' <> 'survival'
     OR normalized #>> '{frontier,bag,300}' IS DISTINCT FROM '3'
     OR normalized #>> '{frontier,bag,954}' IS DISTINCT FROM '1'
     OR (normalized -> 'frontier' -> 'bag') ? '200'
     OR normalized #>> '{frontier,barSurv,0}' IS DISTINCT FROM '300'
  THEN RAISE EXCEPTION 'ISLE_CATALOG_SELF_CHECK_FAILED'; END IF;
END $$;
NOTIFY pgrst, 'reload schema';
COMMIT;
