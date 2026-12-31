-- 120 검증: 본 서버 BEGIN … ROLLBACK (데이터 무흔적)
BEGIN;
CREATE TEMP TABLE _t120(step int, name text, ok boolean, detail text) ON COMMIT DROP;
DO $$
DECLARE
  v_uid uuid; v_pw text; tok text := repeat('a',64);
  v_uid2 uuid; v_pw2 text; tok2 text := repeat('b',64);
  v_ids text[] := ARRAY['acc_bokjumeoni_2027','bg_jeongmi_2027','outfit_red_sheep_2027','pet_yeong_2027'];
  r jsonb; err text; n int; c0 integer; c1 integer; owned0 int; owned1 int;
  v_look jsonb; cdef text; err2 text;
BEGIN
  SELECT p.id,p.password_hash INTO v_uid,v_pw FROM public.game_profiles p
   WHERE p.password_hash IS NOT NULL AND p.is_developer IS NOT TRUE ORDER BY p.account_number NULLS FIRST LIMIT 1;
  SELECT p.id,p.password_hash INTO v_uid2,v_pw2 FROM public.game_profiles p
   WHERE p.password_hash IS NOT NULL AND p.is_developer IS NOT TRUE AND p.id<>v_uid ORDER BY p.account_number NULLS FIRST LIMIT 1;
  INSERT INTO public.game_bank_sessions(token_hash,profile_id,expires_at,password_fingerprint) VALUES
   (extensions.digest(tok,'sha256'),v_uid,now()+interval '10 min',extensions.digest(v_pw,'sha256')),
   (extensions.digest(tok2,'sha256'),v_uid2,now()+interval '10 min',extensions.digest(v_pw2,'sha256'));

  -- 0) 등록·제약
  SELECT count(*) INTO n FROM public.game_avatar_catalog WHERE id=ANY(v_ids) AND rarity='event' AND price=0 AND active AND min_level=1;
  INSERT INTO _t120 VALUES (0,'4종 event·price0·active·min_level1 등록', n=4, 'count='||n||' slots='||(SELECT string_agg(id||':'||slot,', ' ORDER BY id) FROM public.game_avatar_catalog WHERE id=ANY(v_ids)));
  SELECT pg_get_constraintdef(oid) INTO cdef FROM pg_constraint WHERE conrelid='public.game_avatar_catalog'::regclass AND conname='game_avatar_catalog_rarity_check';
  INSERT INTO _t120 VALUES (0,'rarity CHECK: 기존 값 보존 + event 추가', (cdef LIKE '%event%' AND cdef LIKE '%common%' AND cdef LIKE '%rare%' AND cdef LIKE '%legend%' AND cdef LIKE '%developer%' AND cdef LIKE '%tester%'), cdef);
  -- event 값 삽입 가능(임시 행) — 제약이 실제로 event 허용하는지
  BEGIN
    INSERT INTO public.game_avatar_catalog(id,slot,name,price,rarity,min_level,active,sort) VALUES ('_tmp_ev_check_120','acc','tmp',0,'event',1,false,0);
    INSERT INTO _t120 VALUES (0,'제약이 event 삽입 허용', true, 'insert ok');
  EXCEPTION WHEN OTHERS THEN INSERT INTO _t120 VALUES (0,'제약이 event 삽입 허용', false, SQLERRM); END;
  DELETE FROM public.game_avatar_catalog WHERE id='_tmp_ev_check_120';

  -- 1) KST 경계
  INSERT INTO _t120 VALUES (1,'경계 2026-12-31 23:59:59+09 → 닫힘', public._gemu_newyear_2027_open(timestamptz '2026-12-31 23:59:59+09')=false, NULL);
  INSERT INTO _t120 VALUES (1,'경계 2027-01-01 00:00:00+09 → 열림', public._gemu_newyear_2027_open(timestamptz '2027-01-01 00:00:00+09')=true, NULL);
  INSERT INTO _t120 VALUES (1,'경계 2027-01-01 23:59:59+09 → 열림', public._gemu_newyear_2027_open(timestamptz '2027-01-01 23:59:59+09')=true, NULL);
  INSERT INTO _t120 VALUES (1,'경계 2027-01-02 00:00:00+09 → 닫힘', public._gemu_newyear_2027_open(timestamptz '2027-01-02 00:00:00+09')=false, NULL);

  -- 2) 실제 현재 시각(2026-12-31 KST): 창 밖 → NOT_EVENT_WINDOW
  err:=NULL;
  BEGIN r:=public.gemu_claim_newyear_2027(tok); EXCEPTION WHEN OTHERS THEN err:=SQLERRM; END;
  SELECT count(*) INTO owned0 FROM public.game_avatar_owned WHERE profile_id=v_uid AND item_id=ANY(v_ids);
  INSERT INTO _t120 VALUES (2,'① 지금(창 밖) claim → NOT_EVENT_WINDOW·지급 0', (err='NOT_EVENT_WINDOW' AND owned0=0), coalesce(err,'NO_ERROR')||' owned='||owned0);
  r:=public.gemu_newyear_2027_status(tok);
  INSERT INTO _t120 VALUES (2,'status(지금): in_window=false·claimed=false', (r->>'in_window')='false' AND (r->>'claimed')='false', r::text);
  err:=NULL;
  BEGIN r:=public.gemu_claim_newyear_2027('not-a-token'); EXCEPTION WHEN OTHERS THEN err:=SQLERRM; END;
  INSERT INTO _t120 VALUES (2,'잘못된 토큰 → BANK_AUTH_REQUIRED', err='BANK_AUTH_REQUIRED', coalesce(err,'NO_ERROR'));

  -- 3) 창 안 시뮬레이션(트랜잭션 내 헬퍼만 교체 → ROLLBACK 복원)
  CREATE OR REPLACE FUNCTION public._gemu_newyear_2027_open(p_at timestamptz) RETURNS boolean LANGUAGE sql IMMUTABLE AS $x$ SELECT true $x$;
  -- 상점 자동 지급 누수 0
  PERFORM public.get_game_shop(v_uid);
  SELECT count(*) INTO owned0 FROM public.game_avatar_owned WHERE profile_id=v_uid AND item_id=ANY(v_ids);
  INSERT INTO _t120 VALUES (3,'get_game_shop 이 event 자동 지급 안 함', owned0=0, 'owned='||owned0);
  -- 미보유 장착 차단
  v_look := jsonb_build_object('face','face_round','hair','hair_short','hat','hat_none','eyes','eyes_round','mouth','mouth_smile','outfit','outfit_red_sheep_2027','acc','acc_bokjumeoni_2027','pet','pet_yeong_2027','aura','aura_none','bg','bg_jeongmi_2027');
  r:=public.save_game_avatar_roles_20261210(tok,v_uid,v_look);
  INSERT INTO _t120 VALUES (4,'미보유 event 장착 차단', coalesce((r->>'ok'),'false')='false', r::text);
  -- 상점 구매 차단
  SELECT coins INTO c0 FROM public.game_profiles WHERE id=v_uid;
  r:=public.buy_game_avatar_item_roles_20261210(tok,v_uid,'acc_bokjumeoni_2027');
  INSERT INTO _t120 VALUES (3,'상점 구매 RPC(event) 차단', coalesce((r->>'ok'),'false')='false' AND (r->>'message') LIKE '%이벤트%', r::text);
  r:=public.buy_game_avatar_item(v_uid,'bg_jeongmi_2027');
  SELECT coins INTO c1 FROM public.game_profiles WHERE id=v_uid;
  SELECT count(*) INTO owned1 FROM public.game_avatar_owned WHERE profile_id=v_uid AND item_id=ANY(v_ids);
  INSERT INTO _t120 VALUES (3,'구매 시도 후 코인 변동 0·보유 0', c0=c1 AND owned1=0, 'coins '||c0||'→'||c1||' owned='||owned1);
  r:=public.buy_game_avatar_item(v_uid,'outfit_red_sheep_2027');
  INSERT INTO _t120 VALUES (3,'상점 구매 RPC(event outfit) 차단', coalesce((r->>'ok'),'false')='false', r::text);
  r:=public.buy_game_avatar_item(v_uid,'pet_yeong_2027');
  INSERT INTO _t120 VALUES (3,'상점 구매 RPC(event pet) 차단', coalesce((r->>'ok'),'false')='false', r::text);
  -- ② 창 안 claim → 4종 지급
  r:=public.gemu_claim_newyear_2027(tok);
  SELECT count(*) INTO owned0 FROM public.game_avatar_owned WHERE profile_id=v_uid AND item_id=ANY(v_ids);
  SELECT coins INTO c1 FROM public.game_profiles WHERE id=v_uid;
  INSERT INTO _t120 VALUES (2,'② 창 안 claim → 4종 지급·코인 차감 0', (r->>'ok')='true' AND (r->>'already_claimed')='false' AND (r->>'granted')::int=4 AND owned0=4 AND c1=c0, r::text||' owned='||owned0||' coins '||c0||'→'||c1);
  -- 중복 claim
  r:=public.gemu_claim_newyear_2027(tok);
  SELECT count(*) INTO owned1 FROM public.game_avatar_owned WHERE profile_id=v_uid AND item_id=ANY(v_ids);
  INSERT INTO _t120 VALUES (2,'② 중복 claim → already_claimed=true·중복 INSERT 0', (r->>'already_claimed')='true' AND (r->>'granted')::int=0 AND owned1=4, r::text||' owned='||owned1);
  r:=public.gemu_newyear_2027_status(tok);
  INSERT INTO _t120 VALUES (2,'status(창 안·수령 후): claimed=true·in_window=true', (r->>'claimed')='true' AND (r->>'in_window')='true', r::text);
  -- ④ 보유 후 장착
  r:=public.save_game_avatar_roles_20261210(tok,v_uid,v_look);
  INSERT INTO _t120 VALUES (4,'④ 보유 후 event 4종 장착 성공', (r->>'ok')='true' AND (r->'avatar'->>'outfit')='outfit_red_sheep_2027' AND (r->'avatar'->>'acc')='acc_bokjumeoni_2027' AND (r->'avatar'->>'pet')='pet_yeong_2027' AND (r->'avatar'->>'bg')='bg_jeongmi_2027', r::text);
  -- 보유 후 상점 목록에는 rarity event·owned true 로 4종
  r:=public.get_game_shop(v_uid);
  SELECT count(*) INTO n FROM jsonb_array_elements(r->'items') j WHERE j->>'rarity'='event' AND (j->>'owned')='true' AND (j->>'id')=ANY(v_ids);
  INSERT INTO _t120 VALUES (4,'보유 후 상점 목록에 event 4종 owned=true', n=4, 'event items='||n);
  -- 미수령 계정: 상점 비노출 + 장착 차단
  r:=public.get_game_shop_roles_20261210(tok2,v_uid2);
  SELECT count(*) INTO n FROM jsonb_array_elements(r->'items') j WHERE (j->>'id')=ANY(v_ids);
  INSERT INTO _t120 VALUES (4,'미수령 계정 상점 목록에 event 4종 비노출', n=0, 'visible='||n);
  r:=public.save_game_avatar_roles_20261210(tok2,v_uid2,v_look);
  INSERT INTO _t120 VALUES (4,'다른 미보유 계정 event 장착 차단', coalesce((r->>'ok'),'false')='false', r::text);
  -- 기존 아이템 보존
  SELECT count(*) INTO n FROM public.game_avatar_catalog WHERE rarity IN ('common','rare','legend','developer','tester');
  INSERT INTO _t120 VALUES (0,'기존 아이템 보존', n>=150, 'legacy='||n);
  -- 권한
  INSERT INTO _t120 VALUES (5,'anon/authenticated EXECUTE: claim·status 허용·헬퍼 차단',
    has_function_privilege('anon','public.gemu_claim_newyear_2027(text)','EXECUTE') AND has_function_privilege('anon','public.gemu_newyear_2027_status(text)','EXECUTE')
    AND NOT has_function_privilege('anon','public._gemu_newyear_2027_open(timestamptz)','EXECUTE'), 'checked');
END $$;
SELECT step, ok, name, detail FROM _t120 ORDER BY step, name;
ROLLBACK;
