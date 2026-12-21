-- 게임놀이터 82 / 카지노 경마 칩 베팅 — 마권 구매(차감)·경주 정산(지급)
-- 선행: 69_casino_center_I.sql, 73_casino_real_games_I.sql, 80_casino_max_bet_1500_I.sql
--  · 경마 시뮬레이터의 '카지노 칩 베팅' 모드가 쓰는 두 RPC만 추가합니다. 기존 지갑·원장·티켓·설정·함수는 건드리지 않습니다.
--  · gemu_casino_horse_bet    : 1~1,500칩 범위에서 차감, game_casino_wallets 차감 + game_casino_ledger(kind='stake') 기록, p_request_id 멱등.
--  · gemu_casino_horse_settle : 해당 구매(p_request_id)의 정산 지급, game_casino_ledger(kind='settle') 기록, 멱등, 잔액 10억 CASINO_LIMIT 체크.
--      · 파리뮤추얼 고배당 남용 방지를 위해 1장 정산 상한 = 구매 칩 × 50 (초과분은 지급하지 않음).
--      · 경주는 클라이언트에서 진행되므로 pending 티켓(game_casino_tickets)을 만들지 않아 여러 승식·복수 마권이 그대로 동작합니다.
--        (구매 시점에 이미 차감되고, 완주 정산 시 당첨금만 입금 — 중도 이탈 시 잃는 것은 그 마권 구매 칩뿐)
--  · 재실행 안전(CREATE OR REPLACE + IF NOT EXISTS).
BEGIN;

/* ---------- 1. 마권 구매(칩 차감) ---------- */
CREATE OR REPLACE FUNCTION public.gemu_casino_horse_bet(p_token text,p_stake integer,p_request_id uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE u uuid:=public._gemu_bank_user(p_token); l public.game_casino_ledger%ROWTYPE; bal bigint;
BEGIN
 IF p_stake IS NULL OR p_stake NOT BETWEEN 1 AND 1500 OR p_request_id IS NULL THEN RAISE EXCEPTION 'CASINO_BAD_AMOUNT'; END IF;
 PERFORM 1 FROM public.game_profiles WHERE id=u FOR UPDATE;
 -- 같은 요청 번호 재시도: 이미 같은 금액으로 차감됐으면 그대로 성공 처리(중복 차감 없음)
 SELECT * INTO l FROM public.game_casino_ledger WHERE profile_id=u AND request_id=p_request_id;
 IF FOUND THEN
  IF l.kind<>'stake' OR l.chips_delta<>-p_stake THEN RAISE EXCEPTION 'CASINO_BAD_REQUEST'; END IF;
  RETURN public._gemu_casino_state(u);
 END IF;
 INSERT INTO public.game_casino_wallets(profile_id) VALUES(u) ON CONFLICT (profile_id) DO NOTHING;
 SELECT chips INTO bal FROM public.game_casino_wallets WHERE profile_id=u FOR UPDATE;
 IF bal<p_stake THEN RAISE EXCEPTION 'CASINO_NO_CHIPS'; END IF;
 UPDATE public.game_casino_wallets SET chips=chips-p_stake WHERE profile_id=u;
 INSERT INTO public.game_casino_ledger(profile_id,request_id,kind,chips_delta) VALUES(u,p_request_id,'stake',-p_stake);
 RETURN public._gemu_casino_state(u);
END $$;

/* ---------- 2. 경주 정산(당첨금 지급, 1장 상한 = 구매 칩 × 50) ---------- */
CREATE OR REPLACE FUNCTION public.gemu_casino_horse_settle(p_token text,p_request_id uuid,p_payout bigint) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE u uuid:=public._gemu_bank_user(p_token); l public.game_casino_ledger%ROWTYPE; s public.game_casino_ledger%ROWTYPE; bal bigint; stake bigint; pay bigint; cap bigint;
BEGIN
 IF p_request_id IS NULL OR p_payout IS NULL OR p_payout<0 THEN RAISE EXCEPTION 'CASINO_BAD_AMOUNT'; END IF;
 PERFORM 1 FROM public.game_profiles WHERE id=u FOR UPDATE;
 SELECT * INTO l FROM public.game_casino_ledger WHERE profile_id=u AND request_id=p_request_id AND kind='stake';
 IF NOT FOUND THEN RAISE EXCEPTION 'CASINO_BAD_REQUEST'; END IF;
 -- 같은 구매의 정산 재시도: 이미 정산됐으면 추가 지급 없이 그때 지급액을 그대로 반환
 SELECT * INTO s FROM public.game_casino_ledger WHERE profile_id=u AND request_id=p_request_id AND kind='settle';
 IF FOUND THEN RETURN public._gemu_casino_state(u)||jsonb_build_object('payout',s.chips_delta); END IF;
 stake:=-l.chips_delta;
 cap:=stake*50;
 pay:=LEAST(p_payout,cap);
 IF pay>0 THEN
  INSERT INTO public.game_casino_wallets(profile_id) VALUES(u) ON CONFLICT (profile_id) DO NOTHING;
  SELECT chips INTO bal FROM public.game_casino_wallets WHERE profile_id=u FOR UPDATE;
  IF bal+pay>1000000000 THEN RAISE EXCEPTION 'CASINO_LIMIT'; END IF;
  UPDATE public.game_casino_wallets SET chips=chips+pay WHERE profile_id=u;
 END IF;
 INSERT INTO public.game_casino_ledger(profile_id,request_id,kind,chips_delta) VALUES(u,p_request_id,'settle',pay);
 RETURN public._gemu_casino_state(u)||jsonb_build_object('payout',pay);
END $$;

/* ---------- 3. 권한 ---------- */
REVOKE ALL ON FUNCTION public.gemu_casino_horse_bet(text,integer,uuid),public.gemu_casino_horse_settle(text,uuid,bigint) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.gemu_casino_horse_bet(text,integer,uuid),public.gemu_casino_horse_settle(text,uuid,bigint) TO anon,authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
