-- 게임놀이터 93 / ㅊㅁㄱ 칩→코인 환전(sell) 자동 몰수(86번) 해제 + 몰수 코인 복구
-- 배경: 86_casino_sell_seize_chmg_I.sql(2026-12-21 20:10 적용)은 ㅊㅁㄱ(dbm262b02-8897-4007-bcd8-1f70d729527a)의
--   sell 때마다 칩만 차감하고 코인 지급을 0으로 몰수했다. 사목 부당이득 회수(2026-12-21 18:57, 9,464코인/9,525XP)는
--   이미 100% 완료된 상태여서, 86번은 2026-12-22 12:59:35 KST ㅊㅁㄱ의 정상 sell(3,358칩 → 3,022코인)을
--   추가로 몰수했다(game_penalty_logs id 48, reason '칩→코인 환전 몰수', detail {chips_sold:3358, coins_seized:3022,
--   request_id:fcd862f3-ec76-472f-bdec-ac5b898d63f5}, game_casino_ledger id 1166 coins_delta=0).
-- 조치:
--   1) 86번 ㅊㅁㄱ 자동 몰수 건을 원금 그대로 복구: game_profiles.coins += coins_seized(3,022),
--      coin_transactions('추가 몰수분 복구'), game_penalty_logs(action 'coin_restore', reason '추가 몰수분 복구'),
--      game_casino_ledger 해당 sell 행 coins_delta 0 → 3,022.
--      · 복구 금액은 86번이 몰수 당시 detail.coins_seized 에 기록한 값 = floor(chips_sold × sell_rate/100) 로 검산해 일치할 때만 지급.
--      · 같은 몰수 로그에 대한 coin_restore 가 이미 있으면 다시 지급하지 않는다(재실행 안전).
--   2) game_penalty_logs.action CHECK 에 'coin_restore' 추가(기존 6종 그대로 유지).
--   3) public.gemu_casino_exchange 를 90번 원문(84번 교사 페널티 검사 + 90번 도박 근절 서명 검사) 그대로 두고
--      86번이 끼워 넣은 ㅊㅁㄱ 전용 몰수 분기 3곳만 제거한다:
--        - 멱등 재요청 분기: 'sell AND u=ㅊㅁㄱ AND lg.coins_delta=0' 조기 반환 블록
--        - sell 계산 분기: 'IF u=ㅊㅁㄱ THEN dc:=0; seized:=true; END IF;'
--        - 기록 분기: seized 일 때 coin_transactions 생략 / game_penalty_logs '칩→코인 환전 몰수' 기록 / seized 반환
--      → ㅊㅁㄱ도 다른 계정과 똑같이 정상 sell(코인 지급 + '카지노 칩 판매' 기록)을 한다.
--   4) 84번 페널티(_penalty_assert_casino_allowed: CASINO_BANNED)·90번 도박 근절(_pledge_assert_casino_allowed:
--      GAMBLING_PLEDGE_BLOCKED) 검사와 buy 때만 적용되는 규칙은 그대로 보존.
-- 재실행 안전(CREATE OR REPLACE + coin_restore 중복 방지 + ADD CONSTRAINT 전 DROP IF EXISTS).
BEGIN;
SELECT pg_advisory_xact_lock(691210,1);

/* ---------- 0. 선행 확인 ---------- */
DO $chk$ BEGIN
  IF to_regprocedure('public.gemu_casino_exchange(text,text,integer,integer,uuid)') IS NULL THEN
    RAISE EXCEPTION '69·70·84·86·90번 카지노 SQL 먼저 실행';
  END IF;
  IF to_regclass('public.game_penalty_logs') IS NULL OR to_regprocedure('public._penalty_assert_casino_allowed(uuid)') IS NULL THEN
    RAISE EXCEPTION '84번 교사 페널티 SQL 먼저 실행';
  END IF;
  IF to_regprocedure('public._pledge_assert_casino_allowed(uuid)') IS NULL THEN
    RAISE EXCEPTION '90번 도박 근절 SQL 먼저 실행';
  END IF;
  IF to_regclass('public.game_casino_ledger') IS NULL OR to_regclass('public.game_casino_wallets') IS NULL THEN
    RAISE EXCEPTION '69번 카지노 SQL 먼저 실행';
  END IF;
END $chk$;

/* ---------- 1. game_penalty_logs.action 에 'coin_restore' 추가 ---------- */
ALTER TABLE public.game_penalty_logs DROP CONSTRAINT IF EXISTS game_penalty_logs_action_check;
ALTER TABLE public.game_penalty_logs ADD CONSTRAINT game_penalty_logs_action_check
  CHECK (action IN ('coin_reclaim','xp_reclaim','account_freeze','account_unfreeze','casino_ban','casino_unban','coin_restore'));

/* ---------- 2. 86번 ㅊㅁㄱ 자동 몰수 코인 복구 ---------- */
DO $fix$
DECLARE
  v_uid uuid := 'db262b02-8897-4007-bcd8-1f70d729527a'::uuid;
  v_log public.game_penalty_logs%ROWTYPE;
  v_sell_rate integer;
  v_seized integer;
  v_chips integer;
  v_req uuid;
  v_coins_before integer;
  v_coins_after integer;
  v_tx_id bigint;
  v_n integer := 0;
  v_total integer := 0;
BEGIN
  SELECT sell_rate INTO v_sell_rate FROM public.game_casino_settings WHERE id = 1;
  FOR v_log IN
    SELECT l.* FROM public.game_penalty_logs l
     WHERE l.profile_id = v_uid
       AND l.action = 'coin_reclaim'
       AND l.reason = '칩→코인 환전 몰수'
       AND NOT EXISTS (
         SELECT 1 FROM public.game_penalty_logs r
          WHERE r.profile_id = v_uid
            AND r.action = 'coin_restore'
            AND r.detail->>'related_penalty_log_id' = l.id::text)
     ORDER BY l.id
  LOOP
    v_seized := coalesce((v_log.detail->>'coins_seized')::int, 0);
    v_chips  := coalesce((v_log.detail->>'chips_sold')::int, 0);
    v_req    := nullif(v_log.detail->>'request_id','')::uuid;
    IF v_seized <= 0 OR v_seized <> floor(v_chips::numeric * v_sell_rate / 100)::int THEN
      RAISE EXCEPTION '86 몰수 로그 id=%: coins_seized=% 가 chips_sold=% × sell_rate=% 와 일치하지 않습니다',
        v_log.id, v_seized, v_chips, v_sell_rate;
    END IF;
    SELECT coins INTO v_coins_before FROM public.game_profiles WHERE id = v_uid FOR UPDATE;
    UPDATE public.game_profiles SET coins = coins + v_seized, updated_at = now() WHERE id = v_uid RETURNING coins INTO v_coins_after;
    INSERT INTO public.coin_transactions(profile_id, amount, reason)
      VALUES (v_uid, v_seized, '추가 몰수분 복구') RETURNING id INTO v_tx_id;
    INSERT INTO public.game_penalty_logs(profile_id, action, amount_silver, reason, detail)
      VALUES (v_uid, 'coin_restore', v_seized::bigint * 1000, '추가 몰수분 복구',
        jsonb_build_object('related_penalty_log_id', v_log.id, 'request_id', v_req,
          'chips_sold', v_chips, 'coins_restored', v_seized, 'sell_rate', v_sell_rate,
          'coin_transaction_id', v_tx_id, 'coins_before', v_coins_before, 'coins_after', v_coins_after,
          'source', '86_casino_sell_seize_chmg_I 자동 몰수 복구'));
    IF v_req IS NOT NULL THEN
      UPDATE public.game_casino_ledger SET coins_delta = v_seized
       WHERE profile_id = v_uid AND kind = 'sell' AND request_id = v_req AND coins_delta = 0;
    END IF;
    v_n := v_n + 1;
    v_total := v_total + v_seized;
  END LOOP;
  RAISE NOTICE '86 자동 몰수 복구: %건 %코인', v_n, v_total;
END $fix$;

/* ---------- 3. gemu_casino_exchange: 86번 ㅊㅁㄱ 몰수 분기 제거 (90번 원문 유지) ---------- */
CREATE OR REPLACE FUNCTION public.gemu_casino_exchange(p_token text,p_kind text,p_amount integer,p_revision integer,p_request_id uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE u uuid:=public._gemu_bank_user(p_token); c public.game_casino_settings%ROWTYPE; cash integer; chips bigint; cost integer; dc integer; dh integer; lg public.game_casino_ledger%ROWTYPE;
BEGIN
 IF p_kind IS NULL OR p_kind NOT IN ('buy','sell') OR p_amount IS NULL OR p_amount NOT BETWEEN 1 AND 100000 OR p_request_id IS NULL THEN RAISE EXCEPTION 'CASINO_BAD_AMOUNT'; END IF;
 SELECT coins INTO cash FROM public.game_profiles WHERE id=u FOR UPDATE;
 IF EXISTS(SELECT 1 FROM public.game_casino_ledger WHERE profile_id=u AND kind=p_kind AND request_id=p_request_id) THEN
  SELECT * INTO lg FROM public.game_casino_ledger WHERE profile_id=u AND kind=p_kind AND request_id=p_request_id;
  IF lg.chips_delta <> (CASE WHEN p_kind='buy' THEN p_amount::bigint ELSE -(p_amount::bigint) END) THEN
   RAISE EXCEPTION 'CASINO_BAD_REQUEST';
  END IF;
  RETURN public._gemu_casino_state(u);
 END IF;
 IF p_kind='buy' THEN PERFORM public._penalty_assert_casino_allowed(u); PERFORM public._pledge_assert_casino_allowed(u); END IF;
 SELECT * INTO c FROM public.game_casino_settings WHERE id=1 FOR SHARE;
 IF p_revision IS DISTINCT FROM c.revision THEN RAISE EXCEPTION 'CASINO_CONFIG_CHANGED'; END IF;
 INSERT INTO public.game_casino_wallets(profile_id) VALUES(u) ON CONFLICT DO NOTHING;
 SELECT w.chips INTO chips FROM public.game_casino_wallets w WHERE profile_id=u FOR UPDATE;
 IF p_kind='buy' THEN
  cost:=ceil(p_amount::numeric*c.buy_rate/100)::integer; dc:=-cost; dh:=p_amount;
  IF cash<cost THEN RAISE EXCEPTION 'CASINO_NO_COINS'; END IF;
 ELSE
  cost:=floor(p_amount::numeric*c.sell_rate/100)::integer; dc:=cost; dh:=-p_amount;
  IF cost<1 THEN RAISE EXCEPTION 'CASINO_ZERO_EXCHANGE'; END IF;
  IF chips<p_amount THEN RAISE EXCEPTION 'CASINO_NO_CHIPS'; END IF;
 END IF;
 IF cash::bigint+dc>2147483647 OR (chips+dh>999999800 AND p_kind='buy') THEN RAISE EXCEPTION 'CASINO_LIMIT'; END IF;
 UPDATE public.game_profiles SET coins=coins+dc,updated_at=now() WHERE id=u;
 UPDATE public.game_casino_wallets w SET chips=w.chips+dh WHERE profile_id=u;
 INSERT INTO public.coin_transactions(profile_id,amount,reason) VALUES(u,dc,CASE WHEN p_kind='buy' THEN '카지노 칩 구매' ELSE '카지노 칩 판매' END);
 INSERT INTO public.game_casino_ledger(profile_id,request_id,kind,chips_delta,coins_delta) VALUES(u,p_request_id,p_kind,dh,dc);
 RETURN public._gemu_casino_state(u);
END $$;
REVOKE ALL ON FUNCTION public.gemu_casino_exchange(text,text,integer,integer,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.gemu_casino_exchange(text,text,integer,integer,uuid) TO anon,authenticated;

NOTIFY pgrst, 'reload schema';

-- 확인용: ㅊㅁㄱ 흔적 제거 · 84/90 검사 보존 확인
SELECT p.proname,
       pg_get_function_identity_arguments(p.oid) AS args,
       (pg_get_functiondef(p.oid) ILIKE '%db262b02-8897-4007-bcd8-1f70d729527a%') AS has_chmg_seize,
       (pg_get_functiondef(p.oid) ILIKE '%_penalty_assert_casino_allowed%') AS has_penalty_check,
       (pg_get_functiondef(p.oid) ILIKE '%_pledge_assert_casino_allowed%') AS has_pledge_check,
       (pg_get_functiondef(p.oid) ILIKE '%칩→코인 환전 몰수%') AS has_seize_log
  FROM pg_proc p
  JOIN pg_namespace n ON n.oid = p.pronamespace
 WHERE n.nspname = 'public' AND p.proname = 'gemu_casino_exchange';
COMMIT;
