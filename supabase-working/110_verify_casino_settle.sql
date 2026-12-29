-- 110 검증: 운영 DB 에서 BEGIN … ROLLBACK (데이터 무흔적)
BEGIN;
CREATE TEMP TABLE _t110(step int, name text, ok boolean, detail text) ON COMMIT DROP;
DO $$
DECLARE
  v_norm uuid; v_pw text; tok text := repeat('4',64);
  r jsonb; bad boolean; w0 bigint; w1 bigint; w_start bigint;
  tid_win_lose uuid := '11000000-0000-4000-8000-000000000001';
  tid_push_win uuid := '11000000-0000-4000-8000-000000000002';
  tid_win_losecli uuid := '11000000-0000-4000-8000-000000000003';
  tid_win_win uuid := '11000000-0000-4000-8000-000000000004';
  tid_old_rev uuid := '11000000-0000-4000-8000-000000000005';
  tid_null_rsn uuid := '11000000-0000-4000-8000-000000000006';
  tid_null_res uuid := '11000000-0000-4000-8000-000000000007';
  tid_slots uuid := '11000000-0000-4000-8000-000000000008';
  tid_badres uuid := '11000000-0000-4000-8000-000000000009';
  pay7 integer;
BEGIN
  SELECT p.id, p.password_hash INTO v_norm, v_pw FROM public.game_profiles p
   WHERE p.is_developer IS NOT TRUE AND p.password_hash IS NOT NULL
     AND NOT EXISTS (SELECT 1 FROM public.game_casino_tickets t WHERE t.profile_id=p.id AND t.settled_at IS NULL)
   ORDER BY p.account_number NULLS FIRST LIMIT 1;
  IF v_norm IS NULL THEN RAISE EXCEPTION 'no test account'; END IF;
  INSERT INTO public.game_bank_sessions(token_hash, profile_id, expires_at, password_fingerprint)
  VALUES (extensions.digest(tok,'sha256'), v_norm, now()+interval '5 min', extensions.digest(v_pw,'sha256'));
  INSERT INTO public.game_casino_wallets(profile_id, chips) VALUES (v_norm, 10000)
  ON CONFLICT (profile_id) DO UPDATE SET chips = public.game_casino_wallets.chips + 10000;
  SELECT chips INTO w_start FROM public.game_casino_wallets WHERE profile_id=v_norm;

  INSERT INTO public.game_casino_tickets(id,profile_id,game,stake,odds,revision,target,seed) VALUES
   (tid_win_lose, v_norm, 'blackjack', 100, '[25,46,29]'::jsonb, 20, 'lose', 1),
   (tid_push_win, v_norm, 'blackjack', 100, '[25,46,29]'::jsonb, 20, 'push', 2),
   (tid_win_losecli, v_norm, 'blackjack', 100, '[25,46,29]'::jsonb, 20, 'win', 3),
   (tid_win_win, v_norm, 'blackjack', 100, '[25,46,29]'::jsonb, 20, 'win', 4),
   (tid_old_rev, v_norm, 'blackjack', 100, '[32,33,35]'::jsonb, 19, 'lose', 5),
   (tid_null_rsn, v_norm, 'blackjack', 100, '[25,46,29]'::jsonb, 20, NULL, 6),
   (tid_null_res, v_norm, 'blackjack', 100, '[25,46,29]'::jsonb, 20, 'lose', 7),
   (tid_slots, v_norm, 'slots', 50, '[44,0,56]'::jsonb, 20, 'lose', 8),
   (tid_badres, v_norm, 'blackjack', 100, '[25,46,29]'::jsonb, 20, 'lose', 9);

  -- 1) target=lose 인데 클라이언트가 win → 서버 target(lose) 강제 정산 (어뷰징 차단)
  r := public.gemu_casino_settle(tok, tid_win_lose, 'blackjack', 'win');
  INSERT INTO _t110 VALUES (1,'target=lose + p_result=win → 강제 lose·지급 0', (r->'ticket'->>'outcome')='lose' AND (r->'ticket'->>'payout')::int=0,
    (r->'ticket'->>'outcome')||'/'||(r->'ticket'->>'payout'));

  -- 2) target=push 인데 클라이언트가 win → 서버 target(push) 강제 정산 (원금 100 반환)
  r := public.gemu_casino_settle(tok, tid_push_win, 'blackjack', 'win');
  INSERT INTO _t110 VALUES (2,'target=push + p_result=win → 강제 push·원금 100', (r->'ticket'->>'outcome')='push' AND (r->'ticket'->>'payout')::int=100,
    (r->'ticket'->>'outcome')||'/'||(r->'ticket'->>'payout'));

  -- 3) target=win 인데 클라이언트가 lose → 실제 게임(패배)대로 지급 (화면과 정산 일치)
  r := public.gemu_casino_settle(tok, tid_win_losecli, 'blackjack', 'lose');
  INSERT INTO _t110 VALUES (3,'target=win + p_result=lose → 클라이언트 결과대로 lose·지급 0', (r->'ticket'->>'outcome')='lose' AND (r->'ticket'->>'payout')::int=0,
    (r->'ticket'->>'outcome')||'/'||(r->'ticket'->>'payout'));

  -- 4) target=win + p_result=win → 정상 승리 2배(200)
  r := public.gemu_casino_settle(tok, tid_win_win, 'blackjack', 'win');
  INSERT INTO _t110 VALUES (4,'target=win + p_result=win → 정상 win·200', (r->'ticket'->>'outcome')='win' AND (r->'ticket'->>'payout')::int=200,
    (r->'ticket'->>'outcome')||'/'||(r->'ticket'->>'payout'));

  -- 5) 110 이전 발급 티켓(revision 19)은 73번 원문 동작 유지 → p_result 대로 win·200
  r := public.gemu_casino_settle(tok, tid_old_rev, 'blackjack', 'win');
  INSERT INTO _t110 VALUES (5,'revision 19 옛 티켓 → 73번 원문(p_result win·200)', (r->'ticket'->>'outcome')='win' AND (r->'ticket'->>'payout')::int=200,
    (r->'ticket'->>'outcome')||'/'||(r->'ticket'->>'payout'));

  -- 6) target NULL 옛 티켓도 73번 원문 동작 유지
  r := public.gemu_casino_settle(tok, tid_null_rsn, 'blackjack', 'win');
  INSERT INTO _t110 VALUES (6,'target NULL 옛 티켓 → 73번 원문(p_result win·200)', (r->'ticket'->>'outcome')='win' AND (r->'ticket'->>'payout')::int=200,
    (r->'ticket'->>'outcome')||'/'||(r->'ticket'->>'payout'));

  -- 7) p_result NULL(옛 화면) → 서버 확률 추첨 정산 유지
  r := public.gemu_casino_settle(tok, tid_null_res, 'blackjack', NULL);
  pay7 := (r->'ticket'->>'payout')::int;
  INSERT INTO _t110 VALUES (7,'p_result NULL → 서버 추첨 정상 정산', r->'ticket'->>'outcome' IN ('win','push','lose')
    AND pay7 = CASE r->'ticket'->>'outcome' WHEN 'win' THEN 200 WHEN 'push' THEN 100 ELSE 0 END,
    (r->'ticket'->>'outcome')||'/'||pay7);

  -- 8) 멱등: 이미 정산한 티켓을 다시 win 으로 정산해도 중복 지급 없음
  SELECT chips INTO w0 FROM public.game_casino_wallets WHERE profile_id=v_norm;
  r := public.gemu_casino_settle(tok, tid_win_win, 'blackjack', 'win');
  SELECT chips INTO w1 FROM public.game_casino_wallets WHERE profile_id=v_norm;
  INSERT INTO _t110 VALUES (8,'이미 정산한 티켓 재정산 → 지갑 변화 0(멱등)', w0=w1 AND (r->'ticket'->>'payout')::int=200, 'Δ'||(w1-w0));

  -- 9) 무승부 없는 게임(slots) push → CASINO_BAD_RESULT 유지
  bad := false; BEGIN PERFORM public.gemu_casino_settle(tok, tid_slots, 'slots', 'push'); EXCEPTION WHEN OTHERS THEN bad := (SQLERRM='CASINO_BAD_RESULT'); END;
  INSERT INTO _t110 VALUES (9,'slots + push → CASINO_BAD_RESULT 유지', bad, '');

  -- 10) 잘못된 결과 문자열 → CASINO_BAD_RESULT
  bad := false; BEGIN PERFORM public.gemu_casino_settle(tok, tid_badres, 'blackjack', 'draw'); EXCEPTION WHEN OTHERS THEN bad := (SQLERRM='CASINO_BAD_RESULT'); END;
  INSERT INTO _t110 VALUES (10,'p_result=draw → CASINO_BAD_RESULT', bad, '');

  -- 11) 감사 표: 강제 정산 2건 + below_target 1건 = 3행, 사유 정확
  INSERT INTO _t110 VALUES (11,'감사 표 3행(clamped 2·below 1) 기록', 
    (SELECT count(*) FROM public.game_casino_settle_audit WHERE ticket_id IN (tid_win_lose,tid_push_win,tid_win_losecli,tid_win_win,tid_old_rev,tid_null_rsn,tid_null_res))=3
    AND (SELECT reason FROM public.game_casino_settle_audit WHERE ticket_id=tid_win_lose)='clamped_to_target'
    AND (SELECT settled_result FROM public.game_casino_settle_audit WHERE ticket_id=tid_win_lose)='lose'
    AND (SELECT reason FROM public.game_casino_settle_audit WHERE ticket_id=tid_push_win)='clamped_to_target'
    AND (SELECT reason FROM public.game_casino_settle_audit WHERE ticket_id=tid_win_losecli)='below_target',
    (SELECT string_agg(ticket_id::text||':'||reason,', ') FROM public.game_casino_settle_audit WHERE ticket_id IN (tid_win_lose,tid_push_win,tid_win_losecli,tid_win_win,tid_old_rev,tid_null_rsn,tid_null_res)));

  -- 12) 지갑 잔액 = 시작 + 지급 합계 (0 + 100 + 0 + 200 + 200 + 200 + pay7)
  SELECT chips INTO w1 FROM public.game_casino_wallets WHERE profile_id=v_norm;
  INSERT INTO _t110 VALUES (12,'지갑 증가분 = 지급 합계(700+pay7)', (w1 - w_start) = (700 + pay7),
    'w1-w_start='||(w1-w_start)||' pay7='||pay7);
END $$;
SELECT step, ok, name, detail FROM _t110 ORDER BY step;
ROLLBACK;
