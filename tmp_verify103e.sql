-- 103번 SQL 운영 반영 검증 (원카드 · 퐁 멀티) — BEGIN ... ROLLBACK 트랜잭션, 운영 데이터 무흔적
BEGIN;
SET LOCAL search_path = public, extensions, pg_catalog;
CREATE TEMP TABLE _t103(key text primary key, v jsonb) ON COMMIT DROP;

DO $$
DECLARE
  uid_a uuid; uid_b uuid; uid_c uuid;
  nick_a text; nick_b text; nick_c text;
  tok_a text := repeat('a1',32); tok_b text := repeat('a2',32); tok_c text := repeat('a3',32);
  okb boolean;
  e1 text; e2 text; e3 text; e4 text; e5 text; e6 text; e7 text; e8 text; e9 text;
  r1 jsonb; r2 jsonb; r3 jsonb; sa jsonb; sb jsonb; sc jsonb; rm jsonb;
  rid uuid; rid2 uuid; rid3 uuid; code1 text; code2 text;
  hand_b jsonb; i int; cid text; txt text; leaked boolean := false;
  v_top jsonb; v_deck jsonb; v_pub jsonb; v_sec jsonb; v_hands jsonb;
  v_card_a1 jsonb; v_card_a2 jsonb; v_card_a3 jsonb; v_card_a4 jsonb; v_card_a5 jsonb;
  v_card_a6 jsonb; v_card_a7 jsonb; v_card_a8 jsonb;
  v_card_b1 jsonb; v_card_b2 jsonb; v_card_b3 jsonb;
  v_decl jsonb; v_events_ok boolean; v_card jsonb;
  res jsonb; lst jsonb; st jsonb; v_room record; v_keep jsonb;
  cnt int; v_cnt int; v_exists boolean;
BEGIN
  SELECT id, nickname INTO uid_a, nick_a FROM public.game_profiles WHERE lower(nickname)=lower('naru_test') LIMIT 1;
  IF uid_a IS NULL THEN RAISE EXCEPTION 'naru_test 프로필 없음'; END IF;
  SELECT id, nickname INTO uid_b, nick_b FROM public.game_profiles
   WHERE id <> uid_a AND password_hash IS NOT NULL ORDER BY created_at ASC, id ASC LIMIT 1;
  IF uid_b IS NULL THEN RAISE EXCEPTION '보조 프로필 B 없음'; END IF;
  SELECT id, nickname INTO uid_c, nick_c FROM public.game_profiles
   WHERE id NOT IN (uid_a, uid_b) AND password_hash IS NOT NULL ORDER BY created_at ASC, id ASC LIMIT 1;
  IF uid_c IS NULL THEN RAISE EXCEPTION '보조 프로필 C 없음'; END IF;

  /* ---------- 0) 정의 · 권한 · RLS ---------- */
  okb := has_function_privilege('anon','public.gemu_mcl_list_rooms(text,text)','EXECUTE')
     AND has_function_privilege('authenticated','public.gemu_mcl_list_rooms(text,text)','EXECUTE')
     AND has_function_privilege('anon','public.gemu_mcl_create_room(text,text,integer)','EXECUTE')
     AND has_function_privilege('authenticated','public.gemu_mcl_create_room(text,text,integer)','EXECUTE')
     AND has_function_privilege('anon','public.gemu_mcl_join_room(text,text)','EXECUTE')
     AND has_function_privilege('anon','public.gemu_mcl_quick_match(text,text)','EXECUTE')
     AND has_function_privilege('anon','public.gemu_mcl_leave_room(text,uuid)','EXECUTE')
     AND has_function_privilege('anon','public.gemu_mcl_state(text,uuid)','EXECUTE')
     AND has_function_privilege('anon','public.gemu_mcl_onecard_action(text,uuid,text,jsonb)','EXECUTE')
     AND has_function_privilege('anon','public.gemu_mcl_pong_finish(text,uuid,integer,integer,uuid)','EXECUTE')
     AND has_function_privilege('anon','public.gemu_mcl_pong_rematch(text,uuid)','EXECUTE');
  INSERT INTO _t103 VALUES ('0a_공개RPC_권한', jsonb_build_object('ok', okb));

  okb := NOT has_function_privilege('anon','public._gemu_mcl_member_index(jsonb,uuid)','EXECUTE')
     AND NOT has_function_privilege('authenticated','public._gemu_mcl_member_index(jsonb,uuid)','EXECUTE')
     AND NOT has_function_privilege('anon','public._gemu_mcl_reindex(jsonb)','EXECUTE')
     AND NOT has_function_privilege('anon','public._gemu_mcl_profile(uuid)','EXECUTE')
     AND NOT has_function_privilege('anon','public._gemu_mcl_new_code()','EXECUTE')
     AND NOT has_function_privilege('anon','public._gemu_mcl_detach_waiting(uuid,uuid)','EXECUTE')
     AND NOT has_function_privilege('anon','public._gemu_mcl_is_playable(jsonb,jsonb,text)','EXECUTE')
     AND NOT has_function_privilege('anon','public._gemu_mcl_onecard_draw_one(jsonb,text,integer)','EXECUTE')
     AND NOT has_function_privilege('anon','public._gemu_mcl_onecard_new_round(jsonb,integer)','EXECUTE')
     AND NOT has_function_privilege('anon','public._gemu_mcl_push_log(jsonb,text)','EXECUTE')
     AND NOT has_function_privilege('anon','public._gemu_mcl_view(public.game_multi_classic_rooms,uuid)','EXECUTE');
  INSERT INTO _t103 VALUES ('0b_내부헬퍼_비공개', jsonb_build_object('ok', okb));

  okb := (SELECT relrowsecurity FROM pg_class WHERE relname='game_multi_classic_rooms' AND relnamespace='public'::regnamespace)
     AND NOT has_table_privilege('anon','public.game_multi_classic_rooms','SELECT')
     AND NOT has_table_privilege('anon','public.game_multi_classic_rooms','INSERT')
     AND NOT has_table_privilege('authenticated','public.game_multi_classic_rooms','SELECT')
     AND NOT has_table_privilege('authenticated','public.game_multi_classic_rooms','UPDATE')
     AND to_regclass('public.game_multi_classic_rooms_game_status_idx') IS NOT NULL;
  INSERT INTO _t103 VALUES ('0c_방표_RLS_차단', jsonb_build_object('ok', okb));

  /* ---------- 1) 비인증 · 위조 토큰 거부 ---------- */
  e1 := ''; e2 := ''; e3 := ''; e4 := ''; e5 := ''; e6 := ''; e7 := ''; e8 := ''; e9 := '';
  BEGIN PERFORM public.gemu_mcl_list_rooms(repeat('f',64), 'onecard'); EXCEPTION WHEN OTHERS THEN e1 := SQLERRM; END;
  BEGIN PERFORM public.gemu_mcl_create_room(repeat('f',64), 'onecard', 4); EXCEPTION WHEN OTHERS THEN e2 := SQLERRM; END;
  BEGIN PERFORM public.gemu_mcl_join_room(repeat('f',64), 'ABCDEF'); EXCEPTION WHEN OTHERS THEN e3 := SQLERRM; END;
  BEGIN PERFORM public.gemu_mcl_quick_match(repeat('f',64), 'pong'); EXCEPTION WHEN OTHERS THEN e4 := SQLERRM; END;
  BEGIN PERFORM public.gemu_mcl_leave_room(repeat('f',64), gen_random_uuid()); EXCEPTION WHEN OTHERS THEN e5 := SQLERRM; END;
  BEGIN PERFORM public.gemu_mcl_state(repeat('f',64), gen_random_uuid()); EXCEPTION WHEN OTHERS THEN e6 := SQLERRM; END;
  BEGIN PERFORM public.gemu_mcl_onecard_action('not-a-token', gen_random_uuid(), 'start'); EXCEPTION WHEN OTHERS THEN e7 := SQLERRM; END;
  BEGIN PERFORM public.gemu_mcl_pong_finish(repeat('f',64), gen_random_uuid(), 7, 0, gen_random_uuid()); EXCEPTION WHEN OTHERS THEN e8 := SQLERRM; END;
  BEGIN PERFORM public.gemu_mcl_pong_rematch(repeat('f',64), gen_random_uuid()); EXCEPTION WHEN OTHERS THEN e9 := SQLERRM; END;
  okb := e1='BANK_AUTH_REQUIRED' AND e2='BANK_AUTH_REQUIRED' AND e3='BANK_AUTH_REQUIRED'
     AND e4='BANK_AUTH_REQUIRED' AND e5='BANK_AUTH_REQUIRED' AND e6='BANK_AUTH_REQUIRED'
     AND e7='BANK_AUTH_REQUIRED' AND e8='BANK_AUTH_REQUIRED' AND e9='BANK_AUTH_REQUIRED';
  INSERT INTO _t103 VALUES ('1_비인증_위조토큰_거부', jsonb_build_object('ok', okb, 'errs', jsonb_build_array(e1,e2,e3,e4,e5,e6,e7,e8,e9)));

  /* 준비(전부 롤백): 검증용 세션 토큰 */
  DELETE FROM public.game_bank_sessions WHERE token_hash IN (SELECT digest(x,'sha256') FROM unnest(ARRAY[tok_a,tok_b,tok_c]) x);
  INSERT INTO public.game_bank_sessions(token_hash, profile_id, expires_at, password_fingerprint)
  SELECT digest(x.tok,'sha256'), p.id, now()+interval '15 minutes', digest(p.password_hash,'sha256')
    FROM (VALUES (tok_a,uid_a),(tok_b,uid_b),(tok_c,uid_c)) AS x(tok,p_id) JOIN public.game_profiles p ON p.id=x.p_id;

  /* ---------- 2) 원카드 방 생성 · 코드 참가 · 빠른 매칭 · 나가기 ---------- */
  r1 := public.gemu_mcl_create_room(tok_a, 'onecard', 3);
  rid := (r1->>'id')::uuid; code1 := r1->>'code';
  okb := (r1->>'ok')::boolean AND r1->>'game'='onecard' AND r1->>'status'='waiting'
     AND (r1->>'max_players')::int = 3 AND code1 ~ '^[A-Z0-9]{6}$'
     AND (r1->>'is_host')::boolean AND jsonb_array_length(r1->'players') = 1
     AND (r1->'players'->0->>'nickname') = nick_a
     AND jsonb_array_length(r1->'hand') = 0 AND (r1->>'deck_count')::int = 0;
  INSERT INTO _t103 VALUES ('2a_방생성_대기', jsonb_build_object('ok', okb, 'code', code1, 'id', rid));

  lst := public.gemu_mcl_list_rooms(tok_c, 'onecard');
  SELECT t.e INTO v_keep FROM jsonb_array_elements(lst->'rooms') t(e) WHERE t.e->>'id' = rid::text LIMIT 1;
  okb := (lst->>'ok')::boolean AND v_keep IS NOT NULL AND v_keep->>'code' = code1
     AND (v_keep->>'host_nickname') = nick_a AND (v_keep->>'players_count')::int = 1
     AND (v_keep->>'max_players')::int = 3 AND NOT (v_keep ? 'secret_state')
     AND strpos(lst::text, 'secret_state') = 0;
  INSERT INTO _t103 VALUES ('2b_대기방목록_비노출', jsonb_build_object('ok', okb, 'room', v_keep));

  r2 := public.gemu_mcl_join_room(tok_b, lower(code1));
  okb := (r2->>'id')::uuid = rid AND jsonb_array_length(r2->'players') = 2
     AND NOT (r2->>'is_host')::boolean AND (r2->'you'->>'seat')::int = 1
     AND (r2->'you'->>'nickname') = nick_b AND r2->>'status'='waiting';
  INSERT INTO _t103 VALUES ('2c_코드참가_소문자허용', jsonb_build_object('ok', okb));

  e1 := '';
  BEGIN PERFORM public.gemu_mcl_join_room(tok_c, 'ZZZZZZ'); EXCEPTION WHEN OTHERS THEN e1 := SQLERRM; END;
  r3 := public.gemu_mcl_quick_match(tok_c, 'onecard');
  okb := e1='MCL_ROOM_NOT_FOUND' AND (r3->>'id')::uuid = rid AND jsonb_array_length(r3->'players') = 3
     AND (r3->'you'->>'seat')::int = 2 AND NOT (r3->>'is_host')::boolean;
  INSERT INTO _t103 VALUES ('2d_빠른매칭_합류', jsonb_build_object('ok', okb, 'badcode', e1));

  rm := public.gemu_mcl_join_room(tok_c, code1); -- 이미 참가 중이면 같은 방 그대로
  okb := (rm->>'id')::uuid = rid AND jsonb_array_length(rm->'players') = 3;
  rm := public.gemu_mcl_leave_room(tok_c, rid);
  okb := okb AND (rm->>'ok')::boolean AND (rm->>'left')::boolean;
  sa := public.gemu_mcl_state(tok_a, rid);
  okb := okb AND jsonb_array_length(sa->'players') = 2;
  INSERT INTO _t103 VALUES ('2e_중복참가_나가기', jsonb_build_object('ok', okb));

  e1 := '';
  BEGIN PERFORM public.gemu_mcl_onecard_action(tok_b, rid, 'start', '{}'::jsonb); EXCEPTION WHEN OTHERS THEN e1 := SQLERRM; END;
  INSERT INTO _t103 VALUES ('2f_호스트만_시작', jsonb_build_object('ok', e1='MCL_HOST_ONLY', 'err', e1));

  /* ---------- 3) 시작 · 손패 5장 · 보안(타인 손패/덱 비노출) ---------- */
  r1 := public.gemu_mcl_onecard_action(tok_a, rid, 'start', '{}'::jsonb);
  okb := r1->>'status'='playing' AND jsonb_array_length(r1->'hand') = 5
     AND (r1->>'deck_count')::int = 41 AND (r1->'public_state'->>'turn')::int = 0
     AND (r1->'public_state'->'top_card'->>'kind') = 'num'
     AND jsonb_array_length(r1->'players') = 2
     AND (r1->'players'->0->>'hand_count')::int = 5 AND (r1->'players'->1->>'hand_count')::int = 5;
  INSERT INTO _t103 VALUES ('3a_시작_5장배분_첫카드숫자', jsonb_build_object('ok', okb, 'deck_count', r1->>'deck_count'));

  sa := public.gemu_mcl_state(tok_a, rid);
  sb := public.gemu_mcl_state(tok_b, rid);
  hand_b := sb->'hand';
  leaked := false;
  FOR i IN 0..jsonb_array_length(hand_b)-1 LOOP
    cid := hand_b->i->>'id';
    IF strpos(sa::text, '"'||cid||'"') > 0 THEN leaked := true; END IF;
  END LOOP;
  txt := sa::text;
  okb := NOT leaked
     AND jsonb_array_length(sa->'hand') = 5
     AND jsonb_array_length(sb->'hand') = 5
     AND NOT (sa ? 'secret_state') AND NOT (sb ? 'secret_state')
     AND strpos(txt, 'secret_state') = 0 AND strpos(txt, '"deck"') = 0
     AND strpos(txt, '"discard"') = 0 AND NOT (sa->'public_state' ? 'deck')
     AND (sa->>'deck_count')::int = 41
     AND (sa->'players'->1->>'hand_count')::int = 5
     AND NOT (sa->'players'->1 ? 'hand');
  INSERT INTO _t103 VALUES ('3b_보안_A조회_B손패_덱_비노출', jsonb_build_object('ok', okb, 'leaked', leaked,
     'a_keys', (SELECT jsonb_agg(k) FROM jsonb_object_keys(sa) k)));

  /* ---------- 4) 통제된 상태로 규칙 검증 ---------- */
  v_top := '{"id":"t0","color":"red","kind":"num","label":"5","value":5}'::jsonb;
  v_card_a1 := '{"id":"a1","color":"red","kind":"num","label":"5","value":5}'::jsonb;
  v_card_a2 := '{"id":"a2","color":"red","kind":"attack2","label":"2","value":2}'::jsonb;
  v_card_a3 := '{"id":"a3","color":"black","kind":"joker","label":"★","value":100}'::jsonb;
  v_card_a4 := '{"id":"a4","color":"blue","kind":"wild","label":"7","value":7}'::jsonb;
  v_card_a5 := '{"id":"a5","color":"red","kind":"skip","label":"J","value":12}'::jsonb;
  v_card_a6 := '{"id":"a6","color":"red","kind":"reverse","label":"Q","value":13}'::jsonb;
  v_card_a7 := '{"id":"a7","color":"red","kind":"num","label":"9","value":9}'::jsonb;
  v_card_a8 := '{"id":"a8","color":"red","kind":"num","label":"8","value":8}'::jsonb;
  v_card_b1 := '{"id":"b1","color":"green","kind":"num","label":"3","value":3}'::jsonb;
  v_card_b2 := '{"id":"b2","color":"blue","kind":"attack2","label":"2","value":2}'::jsonb;
  v_card_b3 := '{"id":"b3","color":"green","kind":"num","label":"6","value":6}'::jsonb;
  v_deck := jsonb_build_array(
    '{"id":"d1","color":"green","kind":"num","label":"4","value":4}'::jsonb,
    '{"id":"d2","color":"green","kind":"num","label":"1","value":1}'::jsonb,
    '{"id":"d3","color":"green","kind":"num","label":"3","value":3}'::jsonb,
    '{"id":"d4","color":"green","kind":"num","label":"4","value":4}'::jsonb,
    '{"id":"d5","color":"green","kind":"num","label":"6","value":6}'::jsonb,
    '{"id":"d6","color":"green","kind":"num","label":"8","value":8}'::jsonb,
    '{"id":"d7","color":"green","kind":"num","label":"9","value":9}'::jsonb,
    '{"id":"d8","color":"green","kind":"num","label":"1","value":1}'::jsonb,
    '{"id":"d9","color":"green","kind":"num","label":"3","value":3}'::jsonb,
    '{"id":"d10","color":"green","kind":"num","label":"5","value":5}'::jsonb,
    '{"id":"d11","color":"green","kind":"num","label":"6","value":6}'::jsonb,
    '{"id":"d12","color":"green","kind":"num","label":"8","value":8}'::jsonb,
    '{"id":"d13","color":"green","kind":"num","label":"9","value":9}'::jsonb,
    '{"id":"d14","color":"green","kind":"num","label":"1","value":1}'::jsonb
  );
  v_pub := jsonb_build_object('round',1,'turn',0,'direction',1,'current_color','red','top_card',v_top,
     'pending_draw',0,'deck_count',14,'declared',jsonb_build_object(uid_a::text,true,uid_b::text,true),
     'drawn_by',NULL,'winner_id',NULL,'winner_seat',NULL,
     'last_event',jsonb_build_object('type','deal','text','test'),'log','[]'::jsonb);
  v_sec := jsonb_build_object('deck', v_deck, 'discard', jsonb_build_array(v_top),
     'hands', jsonb_build_object(
        uid_a::text, jsonb_build_array(v_card_a1,v_card_a2,v_card_a3,v_card_a4,v_card_a5,v_card_a6,v_card_a7,v_card_a8),
        uid_b::text, jsonb_build_array(v_card_b1,v_card_b2,v_card_b3)
     ));
  UPDATE public.game_multi_classic_rooms SET public_state=v_pub, secret_state=v_sec WHERE id = rid;

  /* 4a) 턴/카드/색 검증 */
  e1:=''; e2:=''; e3:=''; e4:='';
  BEGIN PERFORM public.gemu_mcl_onecard_action(tok_b, rid, 'play', '{"card_id":"b1"}'::jsonb); EXCEPTION WHEN OTHERS THEN e1 := SQLERRM; END;
  BEGIN PERFORM public.gemu_mcl_onecard_action(tok_a, rid, 'play', '{"card_id":"zzz"}'::jsonb); EXCEPTION WHEN OTHERS THEN e2 := SQLERRM; END;
  BEGIN PERFORM public.gemu_mcl_onecard_action(tok_a, rid, 'play', '{"card_id":"a4"}'::jsonb); EXCEPTION WHEN OTHERS THEN e4 := SQLERRM; END;
  okb := e1='MCL_NOT_YOUR_TURN' AND e2='MCL_NO_SUCH_CARD' AND e4='MCL_NEED_COLOR';
  INSERT INTO _t103 VALUES ('4a_플레이_검증오류', jsonb_build_object('ok', okb, 'errs', jsonb_build_array(e1,e2,e4)));

  /* 4b) A: red 5 내기 → 턴 B */
  sa := public.gemu_mcl_onecard_action(tok_a, rid, 'play', '{"card_id":"a1"}'::jsonb);
  okb := (sa->'public_state'->'top_card'->>'id') = 'a1'
     AND (sa->'public_state'->>'turn')::int = 1
     AND (sa->'public_state'->>'current_color') = 'red'
     AND jsonb_array_length(sa->'hand') = 7
     AND (sa->'players'->0->>'hand_count')::int = 7
     AND (sa->>'deck_count')::int = 14;
  INSERT INTO _t103 VALUES ('4b_숫자카드_내기_턴이동', jsonb_build_object('ok', okb));

  /* 4c) B: 낼 수 없는 카드 → 드로우 → 낼 수 없으면 턴 넘김 */
  e1 := '';
  BEGIN PERFORM public.gemu_mcl_onecard_action(tok_b, rid, 'play', '{"card_id":"b1"}'::jsonb); EXCEPTION WHEN OTHERS THEN e1 := SQLERRM; END;
  sb := public.gemu_mcl_onecard_action(tok_b, rid, 'draw', '{}'::jsonb);
  okb := e1='MCL_NOT_PLAYABLE' AND (sb->'public_state'->>'turn')::int = 0
     AND jsonb_array_length(sb->'hand') = 4
     AND (sb->'players'->1->>'hand_count')::int = 4
     AND (sb->>'deck_count')::int = 13
     AND (sb->'public_state'->'last_event'->>'type') = 'draw';
  INSERT INTO _t103 VALUES ('4c_드로우_낼수없음_턴넘김', jsonb_build_object('ok', okb, 'err', e1));

  /* 4d) A: 공격카드(2) → pending 2, 턴 B */
  sa := public.gemu_mcl_onecard_action(tok_a, rid, 'play', '{"card_id":"a2"}'::jsonb);
  okb := (sa->'public_state'->>'pending_draw')::int = 2
     AND (sa->'public_state'->>'turn')::int = 1
     AND (sa->'public_state'->'top_card'->>'id') = 'a2'
     AND jsonb_array_length(sa->'hand') = 6;
  INSERT INTO _t103 VALUES ('4d_공격2_누적시작', jsonb_build_object('ok', okb));

  /* 4e) B: 공격 중 비공격 카드 거부 → 공격 카드로 방어(누적 4) */
  e1 := '';
  BEGIN PERFORM public.gemu_mcl_onecard_action(tok_b, rid, 'play', '{"card_id":"b1"}'::jsonb); EXCEPTION WHEN OTHERS THEN e1 := SQLERRM; END;
  sb := public.gemu_mcl_onecard_action(tok_b, rid, 'play', '{"card_id":"b2"}'::jsonb);
  okb := e1='MCL_MUST_DEFEND' AND (sb->'public_state'->>'pending_draw')::int = 4
     AND (sb->'public_state'->>'turn')::int = 0
     AND jsonb_array_length(sb->'hand') = 3;
  INSERT INTO _t103 VALUES ('4e_공격방어_누적4', jsonb_build_object('ok', okb, 'err', e1));

  /* 4f) A: 조커(+4, 색 지정) → pending 8 */
  sa := public.gemu_mcl_onecard_action(tok_a, rid, 'play', '{"card_id":"a3","color":"green"}'::jsonb);
  okb := (sa->'public_state'->>'pending_draw')::int = 8
     AND (sa->'public_state'->>'current_color') = 'green'
     AND (sa->'public_state'->>'turn')::int = 1
     AND jsonb_array_length(sa->'hand') = 5;
  INSERT INTO _t103 VALUES ('4f_조커공격_누적8_색지정', jsonb_build_object('ok', okb));

  /* 4g) B: 방어 못 하고 8장 받기 → pending 0, 턴 A, 덱 5 */
  sb := public.gemu_mcl_onecard_action(tok_b, rid, 'draw', '{}'::jsonb);
  okb := (sb->'public_state'->>'pending_draw')::int = 0
     AND (sb->'public_state'->>'turn')::int = 0
     AND jsonb_array_length(sb->'hand') = 11
     AND (sb->>'deck_count')::int = 5;
  INSERT INTO _t103 VALUES ('4g_공격8장_받기', jsonb_build_object('ok', okb));

  /* 4h) A: 7 무늬변경(빨강) → B 턴 */
  sa := public.gemu_mcl_onecard_action(tok_a, rid, 'play', '{"card_id":"a4","color":"red"}'::jsonb);
  okb := (sa->'public_state'->>'current_color') = 'red'
     AND (sa->'public_state'->'top_card'->>'id') = 'a4'
     AND (sa->'public_state'->>'turn')::int = 1
     AND jsonb_array_length(sa->'hand') = 4;
  INSERT INTO _t103 VALUES ('4h_7_무늬변경', jsonb_build_object('ok', okb));

  /* 4i) B: 드로우(낼 수 없음) → 턴 A, 덱 4 */
  sb := public.gemu_mcl_onecard_action(tok_b, rid, 'draw', '{}'::jsonb);
  okb := (sb->'public_state'->>'turn')::int = 0 AND (sb->>'deck_count')::int = 4
     AND jsonb_array_length(sb->'hand') = 12;
  INSERT INTO _t103 VALUES ('4i_B_한장드로우_턴넘김', jsonb_build_object('ok', okb));

  /* 4j) A: J 점프 → 2인은 한 번 더(A 턴 유지) */
  sa := public.gemu_mcl_onecard_action(tok_a, rid, 'play', '{"card_id":"a5"}'::jsonb);
  okb := (sa->'public_state'->>'turn')::int = 0 AND jsonb_array_length(sa->'hand') = 3
     AND (sa->'public_state'->'last_event'->>'type') = 'skip';
  INSERT INTO _t103 VALUES ('4j_J_점프', jsonb_build_object('ok', okb));

  /* 4k) A: Q 반전 → 2인은 한 번 더(A 턴 유지, 방향은 +1 유지) */
  sa := public.gemu_mcl_onecard_action(tok_a, rid, 'play', '{"card_id":"a6"}'::jsonb);
  okb := (sa->'public_state'->>'turn')::int = 0
     AND (sa->'public_state'->>'direction')::int = 1
     AND jsonb_array_length(sa->'hand') = 2
     AND (sa->'public_state'->'last_event'->>'type') = 'reverse';
  INSERT INTO _t103 VALUES ('4k_Q_2인_한번더', jsonb_build_object('ok', okb));

  /* 4l) A: 마지막 전 카드(8) → 1장 남음, 선언 false */
  sa := public.gemu_mcl_onecard_action(tok_a, rid, 'play', '{"card_id":"a8"}'::jsonb);
  okb := jsonb_array_length(sa->'hand') = 1
     AND (sa->'public_state'->'declared'->>uid_a::text)::boolean = false
     AND (sa->'public_state'->>'turn')::int = 1;
  INSERT INTO _t103 VALUES ('4l_원카드_미선언상태', jsonb_build_object('ok', okb));

  /* 4m) A: 원카드 외치기 */
  sa := public.gemu_mcl_onecard_action(tok_a, rid, 'call_onecard', '{}'::jsonb);
  okb := (sa->'public_state'->'declared'->>uid_a::text)::boolean = true
     AND (sa->'public_state'->'last_event'->>'type') = 'declare';
  INSERT INTO _t103 VALUES ('4m_원카드_외치기', jsonb_build_object('ok', okb));

  /* 4n) B: 한 장 뽑고 낼 수 없음 → 턴 A */
  sb := public.gemu_mcl_onecard_action(tok_b, rid, 'draw', '{}'::jsonb);
  okb := (sb->'public_state'->>'turn')::int = 0 AND (sb->>'deck_count')::int = 3;

  /* 4o) A: 마지막 카드(red 9) → 승리 판정 */
  sa := public.gemu_mcl_onecard_action(tok_a, rid, 'play', '{"card_id":"a7"}'::jsonb);
  okb := okb AND sa->>'status'='finished'
     AND sa->'public_state'->>'winner_id' = uid_a::text
     AND (sa->'public_state'->>'winner_seat')::int = 0
     AND jsonb_array_length(sa->'hand') = 0
     AND (sa->'players'->0->>'score')::int = 1
     AND (sa->'players'->0->>'hand_count')::int = 0
     AND (sa->'players'->1->>'hand_count')::int = 13;
  INSERT INTO _t103 VALUES ('4n_A_마지막카드_승리', jsonb_build_object('ok', okb,
     'winner', sa->'public_state'->>'winner_id', 'score', sa->'players'->0->>'score'));

  /* 4p) 재경기: 손님은 거부, 호스트 next_round → 새 판(점수 유지) */
  e1 := '';
  BEGIN PERFORM public.gemu_mcl_onecard_action(tok_b, rid, 'next_round', '{}'::jsonb); EXCEPTION WHEN OTHERS THEN e1 := SQLERRM; END;
  sa := public.gemu_mcl_onecard_action(tok_a, rid, 'next_round', '{}'::jsonb);
  okb := e1='MCL_HOST_ONLY' AND sa->>'status'='playing'
     AND (sa->'public_state'->>'round')::int = 2
     AND jsonb_array_length(sa->'hand') = 5
     AND (sa->>'deck_count')::int = 41
     AND (sa->'players'->0->>'score')::int = 1
     AND (sa->'public_state'->>'pending_draw')::int = 0;
  INSERT INTO _t103 VALUES ('4p_next_round_재경기', jsonb_build_object('ok', okb, 'err', e1));

  /* 4q) 원카드 선언 누락 패널티: 마지막 카드 내면 2장 받고 승리 아님 */
  v_pub := jsonb_build_object('round',2,'turn',0,'direction',1,'current_color','red','top_card',v_top,
     'pending_draw',0,'deck_count',3,'declared',jsonb_build_object(uid_a::text,false,uid_b::text,true),
     'drawn_by',NULL,'winner_id',NULL,'winner_seat',NULL,
     'last_event',jsonb_build_object('type','deal','text','test'),'log','[]'::jsonb);
  v_sec := jsonb_build_object('deck', jsonb_build_array(v_card_a7, v_card_a8, v_card_a5),
     'discard', jsonb_build_array(v_top),
     'hands', jsonb_build_object(
        uid_a::text, jsonb_build_array('{"id":"p1","color":"red","kind":"num","label":"5","value":5}'::jsonb),
        uid_b::text, jsonb_build_array(v_card_b1, v_card_b3)
     ));
  UPDATE public.game_multi_classic_rooms SET status='playing', public_state=v_pub, secret_state=v_sec,
     players=(SELECT coalesce(jsonb_agg(jsonb_set(t.e,'{hand_count}', CASE WHEN t.ord=1 THEN '1'::jsonb ELSE '2'::jsonb END, true) ORDER BY t.ord),'[]'::jsonb)
              FROM jsonb_array_elements(players) WITH ORDINALITY t(e,ord))
   WHERE id = rid;
  sa := public.gemu_mcl_onecard_action(tok_a, rid, 'play', '{"card_id":"p1"}'::jsonb);
  okb := sa->>'status'='playing'
     AND (sa->'public_state'->>'winner_id') IS NULL
     AND jsonb_array_length(sa->'hand') = 2
     AND (sa->'public_state'->>'turn')::int = 1
     AND (sa->'public_state'->'last_event'->>'type') = 'play'
     AND (sa->'public_state'->'declared'->>uid_a::text)::boolean = true
     AND (sa->'pending_draw') IS NULL; -- 헬퍼 필드 아님
  INSERT INTO _t103 VALUES ('4q_원카드_미선언_페널티2장', jsonb_build_object('ok', okb,
     'hand_len', jsonb_array_length(sa->'hand'), 'turn', sa->'public_state'->>'turn'));

  /* 4r) 진행 중 나가기 → 기권 종료, 남은 사람 승리 */
  rm := public.gemu_mcl_leave_room(tok_b, rid);
  sa := public.gemu_mcl_state(tok_a, rid);
  okb := (rm->>'forfeit')::boolean AND sa->>'status'='finished'
     AND sa->'public_state'->>'winner_id' = uid_a::text;
  INSERT INTO _t103 VALUES ('4r_진행중_나가기_기권', jsonb_build_object('ok', okb));

  /* ---------- 5) 3인 Q 방향 반전 · 기권 ---------- */
  r1 := public.gemu_mcl_create_room(tok_a, 'onecard', 3);
  rid2 := (r1->>'id')::uuid; code2 := r1->>'code';
  PERFORM public.gemu_mcl_join_room(tok_b, code2);
  PERFORM public.gemu_mcl_join_room(tok_c, code2);
  r1 := public.gemu_mcl_onecard_action(tok_a, rid2, 'start', '{}'::jsonb);
  okb := jsonb_array_length(r1->'hand') = 5 AND (r1->>'deck_count')::int = 36
     AND jsonb_array_length(r1->'players') = 3;
  INSERT INTO _t103 VALUES ('5a_3인_시작_덱36', jsonb_build_object('ok', okb));

  v_pub := jsonb_build_object('round',1,'turn',0,'direction',1,'current_color','red','top_card',v_top,
     'pending_draw',0,'deck_count',4,'declared',jsonb_build_object(uid_a::text,true,uid_b::text,true,uid_c::text,true),
     'drawn_by',NULL,'winner_id',NULL,'winner_seat',NULL,
     'last_event',jsonb_build_object('type','deal','text','test'),'log','[]'::jsonb);
  v_sec := jsonb_build_object('deck', jsonb_build_array(v_card_a7,v_card_a8,v_card_a5,v_card_a6),
     'discard', jsonb_build_array(v_top),
     'hands', jsonb_build_object(
        uid_a::text, jsonb_build_array('{"id":"q1","color":"red","kind":"reverse","label":"Q","value":13}'::jsonb,
                                       '{"id":"m1","color":"green","kind":"num","label":"9","value":9}'::jsonb),
        uid_b::text, jsonb_build_array(v_card_b1),
        uid_c::text, jsonb_build_array(v_card_b3)
     ));
  UPDATE public.game_multi_classic_rooms SET public_state=v_pub, secret_state=v_sec WHERE id = rid2;
  sa := public.gemu_mcl_onecard_action(tok_a, rid2, 'play', '{"card_id":"q1"}'::jsonb);
  okb := (sa->'public_state'->>'direction')::int = -1
     AND (sa->'public_state'->>'turn')::int = 2
     AND jsonb_array_length(sa->'hand') = 1
     AND (sa->'public_state'->'declared'->>uid_a::text)::boolean = false;
  INSERT INTO _t103 VALUES ('5b_3인_Q_방향반전_턴C', jsonb_build_object('ok', okb,
     'direction', sa->'public_state'->>'direction', 'turn', sa->'public_state'->>'turn'));

  /* C가 진행 중 나가면 → 남은 사람 중 첫 번째(A) 승리 */
  rm := public.gemu_mcl_leave_room(tok_c, rid2);
  sa := public.gemu_mcl_state(tok_a, rid2);
  okb := (rm->>'forfeit')::boolean AND sa->>'status'='finished'
     AND sa->'public_state'->>'winner_id' = uid_a::text
     AND (sa->'players'->2->>'left')::boolean = true;
  INSERT INTO _t103 VALUES ('5c_3인_C_기권_A승리', jsonb_build_object('ok', okb));

  /* ---------- 6) 퐁: 빠른 매칭 · 2인 자동 시작 · 결과 기록 · 재경기 ---------- */
  r1 := public.gemu_mcl_quick_match(tok_a, 'pong');
  rid3 := (r1->>'id')::uuid;
  okb := r1->>'game'='pong' AND r1->>'status'='waiting'
     AND (r1->>'max_players')::int = 2 AND jsonb_array_length(r1->'players') = 1
     AND (r1->'public_state'->'pong'->>'host_score')::int = 0;
  INSERT INTO _t103 VALUES ('6a_퐁_방생성_2인고정', jsonb_build_object('ok', okb, 'code', r1->>'code'));

  r2 := public.gemu_mcl_quick_match(tok_b, 'pong');
  okb := (r2->>'id')::uuid = rid3 AND r2->>'status'='playing'
     AND jsonb_array_length(r2->'players') = 2
     AND (r2->'public_state'->'pong'->>'host_score')::int = 0
     AND (r2->'public_state'->'pong'->>'guest_score')::int = 0
     AND (r2->'public_state'->'pong'->>'round')::int = 1
     AND NOT (r2->>'is_host')::boolean;
  INSERT INTO _t103 VALUES ('6b_퐁_두번째_합류_자동시작', jsonb_build_object('ok', okb));

  r3 := public.gemu_mcl_quick_match(tok_c, 'pong');
  okb := (r3->>'id')::uuid <> rid3 AND r3->>'status'='waiting' AND (r3->>'max_players')::int = 2;
  lst := public.gemu_mcl_list_rooms(tok_a, 'pong');
  okb := okb AND jsonb_array_length(lst->'rooms') = 1
     AND (lst->'rooms'->0->>'host_nickname') = nick_c
     AND (lst->'rooms'->0->>'players_count')::int = 1;
  INSERT INTO _t103 VALUES ('6c_퐁_새방_대기목록', jsonb_build_object('ok', okb));

  /* 결과 기록 검증 오류 */
  e1:=''; e2:=''; e3:=''; e4:='';
  BEGIN PERFORM public.gemu_mcl_pong_finish(tok_c, rid3, 7, 5, uid_a); EXCEPTION WHEN OTHERS THEN e1 := SQLERRM; END;
  BEGIN PERFORM public.gemu_mcl_pong_finish(tok_b, rid3, 5, 3, uid_a); EXCEPTION WHEN OTHERS THEN e2 := SQLERRM; END;
  BEGIN PERFORM public.gemu_mcl_pong_finish(tok_b, rid3, 7, 5, uid_b); EXCEPTION WHEN OTHERS THEN e3 := SQLERRM; END;
  BEGIN PERFORM public.gemu_mcl_onecard_action(tok_a, rid3, 'start', '{}'::jsonb); EXCEPTION WHEN OTHERS THEN e4 := SQLERRM; END;
  okb := e1='MCL_NOT_IN_ROOM' AND e2='MCL_BAD_SCORE' AND e3='MCL_BAD_SCORE' AND e4='MCL_WRONG_GAME';
  INSERT INTO _t103 VALUES ('6d_퐁_잘못된결과_거부', jsonb_build_object('ok', okb, 'errs', jsonb_build_array(e1,e2,e3,e4)));

  /* 정상 종료 7-5 A 승 */
  res := public.gemu_mcl_pong_finish(tok_b, rid3, 7, 5, uid_a);
  okb := (res->>'recorded')::boolean AND res->>'status'='finished'
     AND (res->'public_state'->'pong'->>'host_score')::int = 7
     AND (res->'public_state'->'pong'->>'guest_score')::int = 5
     AND res->'public_state'->>'winner_id' = uid_a::text
     AND (res->'players'->0->>'score')::int = 7
     AND (res->'players'->1->>'score')::int = 5;
  INSERT INTO _t103 VALUES ('6e_퐁_7대5_종료기록', jsonb_build_object('ok', okb));

  /* 중복 기록 방지 */
  res := public.gemu_mcl_pong_finish(tok_a, rid3, 7, 5, uid_a);
  okb := (res->>'duplicate')::boolean AND res->>'status'='finished'
     AND (res->'public_state'->'pong'->>'host_score')::int = 7;
  INSERT INTO _t103 VALUES ('6f_퐁_중복종료_방지', jsonb_build_object('ok', okb));

  /* 재경기 */
  e1 := '';
  BEGIN PERFORM public.gemu_mcl_pong_rematch(tok_c, rid3); EXCEPTION WHEN OTHERS THEN e1 := SQLERRM; END;
  res := public.gemu_mcl_pong_rematch(tok_b, rid3);
  okb := e1='MCL_NOT_IN_ROOM' AND res->>'status'='playing'
     AND (res->'public_state'->'pong'->>'host_score')::int = 0
     AND (res->'public_state'->'pong'->>'guest_score')::int = 0
     AND (res->'public_state'->'pong'->>'round')::int = 2
     AND (res->'players'->0->>'score')::int = 0
     AND (res->'players'->1->>'score')::int = 0;
  INSERT INTO _t103 VALUES ('6g_퐁_재경기_점수초기화', jsonb_build_object('ok', okb, 'err', e1));

  /* 게스트 승 3-7 */
  res := public.gemu_mcl_pong_finish(tok_a, rid3, 3, 7, uid_b);
  okb := (res->>'recorded')::boolean AND res->>'status'='finished'
     AND res->'public_state'->>'winner_id' = uid_b::text
     AND (res->'public_state'->'pong'->>'guest_score')::int = 7
     AND (res->'players'->1->>'score')::int = 7;
  INSERT INTO _t103 VALUES ('6h_퐁_게스트승_기록', jsonb_build_object('ok', okb));

  /* 대기방 나가기 → 방 삭제 */
  rm := public.gemu_mcl_leave_room(tok_c, (r3->>'id')::uuid);
  SELECT count(*) INTO cnt FROM public.game_multi_classic_rooms WHERE id = (r3->>'id')::uuid;
  e1 := '';
  BEGIN PERFORM public.gemu_mcl_state(tok_c, (r3->>'id')::uuid); EXCEPTION WHEN OTHERS THEN e1 := SQLERRM; END;
  okb := (rm->>'deleted')::boolean AND cnt = 0 AND e1='MCL_ROOM_NOT_FOUND';
  INSERT INTO _t103 VALUES ('6i_대기방_나가기_삭제', jsonb_build_object('ok', okb));

  /* 종료된 방에서 나가기 → 남은 사람이 호스트 */
  rm := public.gemu_mcl_leave_room(tok_a, rid3);
  sb := public.gemu_mcl_state(tok_b, rid3);
  okb := (rm->>'left')::boolean AND (sb->>'is_host')::boolean
     AND jsonb_array_length(sb->'players') = 1
     AND (sb->'players'->0->>'nickname') = nick_b;
  INSERT INTO _t103 VALUES ('6j_종료방_호스트이양', jsonb_build_object('ok', okb));

  /* ---------- 6k) 정원 초과 거부 ---------- */
  r1 := public.gemu_mcl_create_room(tok_a, 'onecard', 2);
  r2 := public.gemu_mcl_join_room(tok_b, r1->>'code');
  e1 := '';
  BEGIN PERFORM public.gemu_mcl_join_room(tok_c, r1->>'code'); EXCEPTION WHEN OTHERS THEN e1 := SQLERRM; END;
  okb := jsonb_array_length(r2->'players') = 2 AND e1='MCL_ROOM_FULL';
  INSERT INTO _t103 VALUES ('6k_정원초과_거부', jsonb_build_object('ok', okb, 'err', e1));

  /* ---------- 7) 방표에 남은 검증 데이터(트랜잭션 내) 확인용 ---------- */
  SELECT count(*) INTO v_cnt FROM public.game_multi_classic_rooms;
  INSERT INTO _t103 VALUES ('7_검증방수_롤백예정', jsonb_build_object('ok', true, 'rooms', v_cnt));
END $$;

SELECT jsonb_build_object(
  'total', count(*),
  'failed', count(*) FILTER (WHERE coalesce((v->>'ok')::boolean, false) IS NOT TRUE),
  'failed_keys', coalesce(jsonb_agg(key) FILTER (WHERE coalesce((v->>'ok')::boolean, false) IS NOT TRUE), '[]'::jsonb),
  'checks', jsonb_object_agg(key, v ORDER BY key)
) AS verify103
FROM _t103;

ROLLBACK;
