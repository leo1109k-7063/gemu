BEGIN;
CREATE TEMP TABLE _t109(step int, name text, ok boolean, detail text) ON COMMIT DROP;
DO $$
DECLARE
  v_dev uuid; v_tester uuid; v_norm uuid; v_pw text; v_pw2 text; v_pw3 text;
  t_dev text := repeat('1',64); t_tes text := repeat('2',64); t_nor text := repeat('3',64);
  r jsonb; bad boolean; i int; arr jsonb; st jsonb;
BEGIN
  SELECT id, password_hash INTO v_dev, v_pw FROM public.game_profiles WHERE is_developer IS TRUE AND password_hash IS NOT NULL ORDER BY account_number NULLS FIRST LIMIT 1;
  SELECT t.profile_id, p.password_hash INTO v_tester, v_pw2 FROM public.game_tester_roles t JOIN public.game_profiles p ON p.id=t.profile_id WHERE p.is_developer IS NOT TRUE AND p.password_hash IS NOT NULL ORDER BY p.account_number NULLS FIRST LIMIT 1;
  SELECT p.id, p.password_hash INTO v_norm, v_pw3 FROM public.game_profiles p WHERE p.is_developer IS NOT TRUE AND p.password_hash IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.game_tester_roles t WHERE t.profile_id=p.id) ORDER BY p.account_number NULLS FIRST LIMIT 1;
  IF v_dev IS NULL OR v_tester IS NULL OR v_norm IS NULL THEN RAISE EXCEPTION 'no test accounts'; END IF;
  INSERT INTO public.game_bank_sessions(token_hash, profile_id, expires_at, password_fingerprint) VALUES
   (extensions.digest(t_dev,'sha256'), v_dev, now()+interval '5 min', extensions.digest(v_pw,'sha256')),
   (extensions.digest(t_tes,'sha256'), v_tester, now()+interval '5 min', extensions.digest(v_pw2,'sha256')),
   (extensions.digest(t_nor,'sha256'), v_norm, now()+interval '5 min', extensions.digest(v_pw3,'sha256'));
  bad := false; BEGIN PERFORM public.gemu_isle_join_world(t_nor,'main'); EXCEPTION WHEN OTHERS THEN bad := (SQLERRM='ISLE_TESTER_ONLY'); END;
  INSERT INTO _t109 VALUES (1,'일반 계정 join 차단 ISLE_TESTER_ONLY', bad, '');
  bad := false; BEGIN PERFORM public.gemu_isle_save_player(t_nor,'{}'::jsonb,'main'); EXCEPTION WHEN OTHERS THEN bad := (SQLERRM='ISLE_TESTER_ONLY'); END;
  INSERT INTO _t109 VALUES (2,'일반 계정 save 차단 ISLE_TESTER_ONLY', bad, '');
  r := public.gemu_isle_join_world(t_tes,'main');
  INSERT INTO _t109 VALUES (3,'테스터 첫 join: is_developer=false·save=null·world main/20261229', (r->>'ok')::boolean AND NOT (r->>'is_developer')::boolean AND (r->>'is_tester')::boolean AND r->'save' = 'null'::jsonb AND r->'world'->>'id'='main' AND (r->'world'->>'seed')::bigint=20261229, r->>'nickname');
  st := jsonb_build_object('fly',true,'selected',99,'player',jsonb_build_object('x',40.5,'y',16.2,'z',49.5,'yaw',0.3,'pitch',-0.2),'frontier',jsonb_build_object('mode','creative','hp',999,'hunger',-5,'air',3,'bag',jsonb_build_object('2',5000000,'13',7,'101',1,'999',4,'113',-3),'dur',jsonb_build_object('101',50,'102',9999),'barSurv',jsonb_build_array(0,0,0,0,0,0,0,0,0),'barCreative',jsonb_build_array(1,2,'x'),'storage',jsonb_build_object('100',jsonb_build_object('116',3,'x',1)),'goals',jsonb_build_object('wood',true,'bad',5),'workshop',jsonb_build_object('meta',jsonb_build_object('6412',jsonb_build_object('dir',9,'text',repeat('x',200),'items',jsonb_build_object('114',2))))));
  r := public.gemu_isle_save_player(t_tes, st, 'main');
  SELECT state INTO st FROM public.isleworks_player_saves WHERE user_id=v_tester AND world_id='main';
  INSERT INTO _t109 VALUES (4,'테스터 저장: creative 요청 → forced_survival·mode survival·fly false', (r->>'forced_survival')::boolean AND r->>'mode'='survival' AND NOT (st->>'fly')::boolean AND st->'frontier'->>'mode'='survival', r::text);
  INSERT INTO _t109 VALUES (5,'상태 정규화: hp20·hunger0·selected8·bag{2:99999,13:7,101:1}·dur{101:50}', (st->'frontier'->>'hp')::numeric=20 AND (st->'frontier'->>'hunger')::numeric=0 AND (st->>'selected')::int=8 AND st->'frontier'->'bag'='{"2":99999,"13":7,"101":1}'::jsonb AND st->'frontier'->'dur'='{"101":50}'::jsonb, (st->'frontier'->'bag')::text);
  INSERT INTO _t109 VALUES (6,'워크숍/목표 정규화: dir3·text120·goals{wood}·barCreative 길이9', (st->'frontier'->'workshop'->'meta'->'6412'->>'dir')::int=3 AND length(st->'frontier'->'workshop'->'meta'->'6412'->>'text')=120 AND st->'frontier'->'goals'='{"wood":true}'::jsonb AND jsonb_array_length(st->'frontier'->'barCreative')=9, '');
  r := public.gemu_isle_save_player(t_dev, st || jsonb_build_object('fly',true) || jsonb_build_object('frontier',(st->'frontier')||'{"mode":"creative"}'::jsonb), 'main');
  SELECT state INTO st FROM public.isleworks_player_saves WHERE user_id=v_dev AND world_id='main';
  INSERT INTO _t109 VALUES (7,'개발자 저장: creative·fly 유지', NOT (r->>'forced_survival')::boolean AND r->>'mode'='creative' AND (st->>'fly')::boolean AND st->'frontier'->>'mode'='creative', r::text);
  r := public.gemu_isle_join_world(t_tes,'main');
  INSERT INTO _t109 VALUES (8,'테스터 재접속 join: 세이브 복원(mode survival·bag 13=7)', r->'save'->'frontier'->>'mode'='survival' AND (r->'save'->'frontier'->'bag'->>'13')::int=7, '');
  arr := jsonb_build_array(jsonb_build_array(6412,31),jsonb_build_array(6413,0),jsonb_build_array(5,1),jsonb_build_array(230400,1),jsonb_build_array(6500,58),jsonb_build_array(6501,-1),'oops');
  r := public.gemu_isle_apply_edits(t_tes, arr, 'main');
  INSERT INTO _t109 VALUES (9,'apply_edits 검증: applied 2·rejected 5', (r->>'applied')::int=2 AND (r->>'rejected')::int=5, r::text);
  r := public.gemu_isle_apply_edits(t_tes, jsonb_build_array(jsonb_build_array(6412,0)), 'main');
  INSERT INTO _t109 VALUES (10,'apply_edits 업서트: 같은 칸 덮어쓰기 t=0', (r->>'applied')::int=1 AND (SELECT t FROM public.isleworks_world_edits WHERE world_id='main' AND k=6412)=0, '');
  arr := '[]'::jsonb; FOR i IN 1..65 LOOP arr := arr || jsonb_build_array(jsonb_build_array(7000+i,1)); END LOOP;
  bad := false; BEGIN PERFORM public.gemu_isle_apply_edits(t_tes, arr, 'main'); EXCEPTION WHEN OTHERS THEN bad := (SQLERRM='ISLE_TOO_MANY_EDITS'); END;
  INSERT INTO _t109 VALUES (11,'테스터 65개 일괄 → ISLE_TOO_MANY_EDITS 차단', bad, '');
  r := public.gemu_isle_apply_edits(t_dev, arr, 'main');
  INSERT INTO _t109 VALUES (12,'개발자 65개 일괄 → applied 65', (r->>'applied')::int=65, r::text);
  r := public.gemu_isle_join_world(t_dev,'main');
  INSERT INTO _t109 VALUES (13,'join edits: 67개·6412=0 반환', (r->>'edit_count')::int=67 AND (r->'edits'->>'6412')::int=0, r->>'edit_count');
  bad := false; BEGIN PERFORM public.gemu_isle_join_world(repeat('9',64),'main'); EXCEPTION WHEN OTHERS THEN bad := (SQLERRM='BANK_AUTH_REQUIRED'); END;
  INSERT INTO _t109 VALUES (14,'잘못된 토큰 → BANK_AUTH_REQUIRED', bad, '');
END $$;
SELECT step, ok, name, detail FROM _t109 ORDER BY step;
ROLLBACK;