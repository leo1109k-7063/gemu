-- 112 검증: 운영 DB 에서 BEGIN … ROLLBACK (데이터 무흔적)
-- 디버그 ON/OFF × 테스터/일반/개발자 케이스로 gemu_casino_start·settle·horse_bet·horse_settle·트리거 확인
BEGIN;
CREATE TEMP TABLE _t112(step int, name text, ok boolean, detail text) ON COMMIT DROP;
DO $$
DECLARE
  v_norm uuid; v_dev uuid; v_pw text; tok_n text := repeat('5',64); tok_d text := repeat('6',64);
  r jsonb; bad boolean; w0 bigint; w1 bigint; w_start bigint;
  v_rev integer; v_max integer; v_stake integer := 100;
  tid uuid; hid uuid;
BEGIN
  SELECT p.id, p.password_hash INTO v_norm, v_pw FROM public.game_profiles p
   WHERE p.is_developer IS NOT TRUE AND p.password_hash IS NOT NULL
     AND NOT EXISTS (SELECT 1 FROM public.game_casino_tickets t WHERE t.profile_id=p.id AND t.settled_at IS NULL)
     AND NOT EXISTS (SELECT 1 FROM public.game_test_debug d WHERE d.profile_id=p.id)
   ORDER BY p.account_number NULLS FIRST LIMIT 1;
  IF v_norm IS NULL THEN RAISE EXCEPTION 'no normal test account'; END IF;
  SELECT p.id INTO v_dev FROM public.game_profiles p
   WHERE p.is_developer IS TRUE AND p.password_hash IS NOT NULL
   ORDER BY p.account_number NULLS FIRST LIMIT 1;
  IF v_dev IS NULL THEN RAISE EXCEPTION 'no developer test account'; END IF;

  INSERT INTO public.game_bank_sessions(token_hash, profile_id, expires_at, password_fingerprint)
  VALUES (extensions.digest(tok_n,'sha256'), v_norm, now()+interval '5 min', extensions.digest(v_pw,'sha256'));
  INSERT INTO public.game_bank_sessions(token_hash, profile_id, expires_at, password_fingerprint)
  SELECT extensions.digest(tok_d,'sha256'), p.id, now()+interval '5 min', extensions.digest(p.password_hash,'sha256')
    FROM public.game_profiles p WHERE p.id=v_dev;

  SELECT revision, max_stake INTO v_rev, v_max FROM public.game_casino_settings WHERE id=1;
  v_stake := LEAST(100, v_max);

  INSERT INTO public.game_casino_wallets(profile_id, chips) VALUES (v_norm, 10000)
  ON CONFLICT (profile_id) DO UPDATE SET chips = public.game_casino_wallets.chips + 10000;
  INSERT INTO public.game_casino_wallets(profile_id, chips) VALUES (v_dev, 10000)
  ON CONFLICT (profile_id) DO UPDATE SET chips = public.game_casino_wallets.chips + 10000;

  -- 1) 디버그 없는 일반(테스터 포함) 계정 → 도우미 false
  INSERT INTO _t112 VALUES (1,'디버그 OFF 계정 → 차단 아님(false)',
    public._gemu_casino_test_debug_blocked(v_norm)=false, 'false');

  -- 2) 테스터가 blackjack 디버그 ON → 도우미 true
  INSERT INTO public.game_test_debug(profile_id, game) VALUES (v_norm, 'blackjack');
  INSERT INTO _t112 VALUES (2,'테스터 blackjack 디버그 ON → 차단(true)',
    public._gemu_casino_test_debug_blocked(v_norm)=true, 'true');

  -- 3) 디버그 ON: 카지노 시작(칩 베팅) 거부 + 지갑·티켓 무변화
  SELECT chips INTO w0 FROM public.game_casino_wallets WHERE profile_id=v_norm;
  tid := '11200000-0000-4000-8000-000000000001';
  bad := false; BEGIN PERFORM public.gemu_casino_start(tok_n,'blackjack',v_stake,v_rev,tid); EXCEPTION WHEN OTHERS THEN bad := (SQLERRM='CASINO_TEST_DEBUG_BLOCKED'); END;
  SELECT chips INTO w1 FROM public.game_casino_wallets WHERE profile_id=v_norm;
  INSERT INTO _t112 VALUES (3,'디버그 ON: gemu_casino_start → CASINO_TEST_DEBUG_BLOCKED·지갑 Δ0·티켓 0',
    bad AND w0=w1 AND NOT EXISTS(SELECT 1 FROM public.game_casino_tickets WHERE id=tid), 'wΔ='||(w1-w0));

  -- 4) 디버그 ON: 경마 마권 구매 거부 + 지갑 무변화
  hid := '11200000-0000-4000-8000-000000000002';
  bad := false; BEGIN PERFORM public.gemu_casino_horse_bet(tok_n,v_stake,hid); EXCEPTION WHEN OTHERS THEN bad := (SQLERRM='CASINO_TEST_DEBUG_BLOCKED'); END;
  SELECT chips INTO w1 FROM public.game_casino_wallets WHERE profile_id=v_norm;
  INSERT INTO _t112 VALUES (4,'디버그 ON: gemu_casino_horse_bet → CASINO_TEST_DEBUG_BLOCKED·지갑 Δ0',
    bad AND w0=w1, 'wΔ='||(w1-w0));

  -- 5) 디버그 ON 중 정산: 보유 티켓(사전 발급 가정)이 target=win 이어도 패배·지급 0
  tid := '11200000-0000-4000-8000-000000000003';
  INSERT INTO public.game_casino_tickets(id,profile_id,game,stake,odds,revision,target,seed)
  VALUES (tid, v_norm, 'blackjack', v_stake, '[25,46,29]'::jsonb, 20, 'win', 11);
  r := public.gemu_casino_settle(tok_n, tid, 'blackjack', 'win');
  SELECT chips INTO w1 FROM public.game_casino_wallets WHERE profile_id=v_norm;
  INSERT INTO _t112 VALUES (5,'디버그 ON: gemu_casino_settle(win) → lose·지급 0·지갑 Δ0',
    (r->'ticket'->>'outcome')='lose' AND (r->'ticket'->>'payout')::int=0 AND w0=w1
    AND EXISTS(SELECT 1 FROM public.game_casino_ledger WHERE profile_id=v_norm AND request_id=tid AND kind='settle' AND chips_delta=0),
    (r->'ticket'->>'outcome')||'/'||(r->'ticket'->>'payout')||' wΔ='||(w1-w0));

  -- 6) 디버그 OFF로 해제 → 베팅 정상 성공·정산 승리 2배 지급
  DELETE FROM public.game_test_debug WHERE profile_id=v_norm;
  SELECT chips INTO w0 FROM public.game_casino_wallets WHERE profile_id=v_norm;
  tid := '11200000-0000-4000-8000-000000000004';
  r := public.gemu_casino_start(tok_n,'blackjack',v_stake,v_rev,tid);
  r := public.gemu_casino_settle(tok_n, tid, 'blackjack', 'win');
  -- target 이 랜덤(25/46/29)이라 win 이면 2배, push 면 1배, lose 면 0 — 지급액은 서버 target 규칙을 따라야 함
  SELECT chips INTO w1 FROM public.game_casino_wallets WHERE profile_id=v_norm;
  INSERT INTO _t112 VALUES (6,'디버그 OFF: start 성공 후 settle 정상 지급(target 규칙)',
    (r->'ticket'->>'outcome') IN ('win','push','lose')
    AND (w1 - w0) = (r->'ticket'->>'payout')::int - v_stake,
    (r->'ticket'->>'outcome')||'/'||(r->'ticket'->>'payout')||' wΔ='||(w1-w0));

  -- 7) 디버그 OFF: 경마 마권 구매·정산 정상(상금 3배 지급·멱등)
  SELECT chips INTO w0 FROM public.game_casino_wallets WHERE profile_id=v_norm;
  hid := '11200000-0000-4000-8000-000000000005';
  r := public.gemu_casino_horse_bet(tok_n, v_stake, hid);
  r := public.gemu_casino_horse_settle(tok_n, hid, v_stake*3);
  SELECT chips INTO w1 FROM public.game_casino_wallets WHERE profile_id=v_norm;
  r := public.gemu_casino_horse_settle(tok_n, hid, v_stake*3);
  INSERT INTO _t112 VALUES (7,'디버그 OFF: horse_bet→horse_settle 3배 지급·재정산 멱등',
    (w1 - w0) = v_stake*2 AND (r->>'payout')::bigint = v_stake*3
    AND (SELECT chips FROM public.game_casino_wallets WHERE profile_id=v_norm)=w1,
    'wΔ='||(w1-w0)||' payout='||(r->>'payout'));

  -- 8) 경마 마권 구매 후 디버그 ON → 정산 payout 0 (지갑 Δ0)
  SELECT chips INTO w0 FROM public.game_casino_wallets WHERE profile_id=v_norm;
  hid := '11200000-0000-4000-8000-000000000006';
  r := public.gemu_casino_horse_bet(tok_n, v_stake, hid);  -- 디버그 OFF(아직)
  INSERT INTO public.game_test_debug(profile_id, game) VALUES (v_norm, 'battleship');  -- 다른 게임 디버그도 전체 차단
  r := public.gemu_casino_horse_settle(tok_n, hid, v_stake*4);
  SELECT chips INTO w1 FROM public.game_casino_wallets WHERE profile_id=v_norm;
  INSERT INTO _t112 VALUES (8,'마권 구매 후 디버그 ON: horse_settle payout 0·지갑 Δ0',
    (r->>'payout')::bigint=0 AND w1 = w0 - v_stake
    AND (SELECT chips_delta FROM public.game_casino_ledger WHERE profile_id=v_norm AND request_id=hid AND kind='settle')=0,
    'payout='||(r->>'payout')||' wΔ='||(w1-w0));

  -- 9) 미정산 티켓 있는 상태에서 디버그를 켜면 트리거가 즉시 패배·0칩 정산
  DELETE FROM public.game_test_debug WHERE profile_id=v_norm;
  SELECT chips INTO w0 FROM public.game_casino_wallets WHERE profile_id=v_norm;
  tid := '11200000-0000-4000-8000-000000000007';
  r := public.gemu_casino_start(tok_n,'blackjack',v_stake,v_rev,tid);  -- 디버그 OFF → 성공
  INSERT INTO public.game_test_debug(profile_id, game) VALUES (v_norm, 'blackjack');  -- 켜는 순간 무효화
  SELECT chips INTO w1 FROM public.game_casino_wallets WHERE profile_id=v_norm;
  r := public.gemu_casino_settle(tok_n, tid, 'blackjack', 'win');
  INSERT INTO _t112 VALUES (9,'디버그 켜는 순간 미정산 티켓 자동 무효(lose·0)·이후 settle도 0',
    (r->'ticket'->>'outcome')='lose' AND (r->'ticket'->>'payout')::int=0 AND w1 = w0 - v_stake
    AND EXISTS(SELECT 1 FROM public.game_casino_ledger WHERE profile_id=v_norm AND request_id=tid AND kind='settle' AND chips_delta=0),
    (r->'ticket'->>'outcome')||'/'||(r->'ticket'->>'payout')||' wΔ='||(w1-w0));

  -- 10) 개발자(is_developer=true)가 디버그를 켜도 베팅·정산 정상 (65번 규칙 유지)
  INSERT INTO public.game_test_debug(profile_id, game) VALUES (v_dev, 'blackjack');
  SELECT chips INTO w0 FROM public.game_casino_wallets WHERE profile_id=v_dev;
  tid := '11200000-0000-4000-8000-000000000008';
  r := public.gemu_casino_start(tok_d,'blackjack',v_stake,v_rev,tid);
  r := public.gemu_casino_settle(tok_d, tid, 'blackjack', 'win');
  SELECT chips INTO w1 FROM public.game_casino_wallets WHERE profile_id=v_dev;
  INSERT INTO _t112 VALUES (10,'개발자+디버그 ON: 차단 안 함·start/settle 정상',
    public._gemu_casino_test_debug_blocked(v_dev)=false
    AND (r->'ticket'->>'outcome') IN ('win','push','lose')
    AND (w1 - w0) = (r->'ticket'->>'payout')::int - v_stake,
    (r->'ticket'->>'outcome')||'/'||(r->'ticket'->>'payout')||' wΔ='||(w1-w0));

  -- 11) 110 규칙 유지 확인: 디버그 OFF + target=lose 인데 p_result=win → 강제 lose·0
  DELETE FROM public.game_test_debug WHERE profile_id=v_norm;
  SELECT chips INTO w0 FROM public.game_casino_wallets WHERE profile_id=v_norm;
  tid := '11200000-0000-4000-8000-000000000009';
  INSERT INTO public.game_casino_tickets(id,profile_id,game,stake,odds,revision,target,seed)
  VALUES (tid, v_norm, 'blackjack', v_stake, '[25,46,29]'::jsonb, 20, 'lose', 12);
  r := public.gemu_casino_settle(tok_n, tid, 'blackjack', 'win');
  SELECT chips INTO w1 FROM public.game_casino_wallets WHERE profile_id=v_norm;
  INSERT INTO _t112 VALUES (11,'110 규칙 유지: 디버그 OFF target=lose+win → 강제 lose·0',
    (r->'ticket'->>'outcome')='lose' AND (r->'ticket'->>'payout')::int=0 AND w0=w1, 'wΔ='||(w1-w0));

  -- 12) 권한: 도우미는 anon/authenticated 실행 불가, 카지노 RPC 는 실행 가능
  INSERT INTO _t112 VALUES (12,'권한: 도우미 anon/auth EXECUTE false · gemu_casino_start auth true',
    has_function_privilege('anon','public._gemu_casino_test_debug_blocked(uuid)','EXECUTE')=false
    AND has_function_privilege('authenticated','public._gemu_casino_test_debug_blocked(uuid)','EXECUTE')=false
    AND has_function_privilege('authenticated','public.gemu_casino_start(text,text,integer,integer,uuid)','EXECUTE')=true
    AND has_function_privilege('authenticated','public.gemu_casino_settle(text,uuid,text,text)','EXECUTE')=true
    AND has_function_privilege('authenticated','public.gemu_casino_horse_bet(text,integer,uuid)','EXECUTE')=true
    AND has_function_privilege('authenticated','public.gemu_casino_horse_settle(text,uuid,bigint)','EXECUTE')=true,
    'ok');
END $$;
SELECT step, ok, name, detail FROM _t112 ORDER BY step;
ROLLBACK;
