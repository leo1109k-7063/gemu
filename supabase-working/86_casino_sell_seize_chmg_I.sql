-- 게임놀이터 86 / ㅊㅁㄱ(dbm262b02-8897-4007-bcd8-1f70d729527a) 칩→코인 환전(sell) 시 코인 자동 몰수
-- 선행: 69·70·73·80·82(카지노 환전) · 84(교사 페널티 - game_penalty_logs)
--  · public.gemu_casino_exchange(p_token,p_kind,p_amount,p_revision,p_request_id)를 84번 원문 그대로 두고,
--    p_kind = 'sell' 이고 호출자 u = 'db262b02-8897-4007-bcd8-1f70d729527a'::uuid(ㅊㅁㄱ)일 때만
--    칩은 정상 차감(dh = -p_amount)하되 코인 지급(dc) = 0 으로 몰수한다.
--      - 보유 칩 확인(chips >= p_amount), CASINO_ZERO_EXCHANGE, 리비전 검사, CASINO_LIMIT 등 기존 검사 그대로.
--      - game_profiles.coins 증가 없음.
--      - game_casino_ledger : chips_delta = -p_amount, coins_delta = 0 (멱등 재요청도 chips_delta = -p_amount 검증).
--      - game_penalty_logs  : action = 'coin_reclaim', profile_id = u,
--                             amount_silver = cost::bigint * 1000 (원래 지급될 예정이던 실버 환산액),
--                             reason = '칩→코인 환전 몰수',
--                             detail = { chips_sold, coins_seized, request_id }.
--      - 반환 JSON : _gemu_casino_state(u) || { seized: true, seized_coins: cost }.
--    다른 모든 계정의 sell·buy, 멱등성(p_request_id)·CASINO_BANNED 검사·리비전 검사·권한(anon, authenticated)은
--    84번과 100% 동일하다.
--  · 재실행 안전(CREATE OR REPLACE).
BEGIN;
SELECT pg_advisory_xact_lock(691210,1);

DO $$ BEGIN
  IF to_regprocedure('public.gemu_casino_exchange(text,text,integer,integer,uuid)') IS NULL THEN
    RAISE EXCEPTION '69·70·84번 카지노 SQL 먼저 실행';
  END IF;
  IF to_regclass('public.game_penalty_logs') IS NULL THEN
    RAISE EXCEPTION '84번 교사 페널티 SQL 먼저 실행';
  END IF;
  IF to_regclass('public.game_casino_ledger') IS NULL OR to_regclass('public.game_casino_wallets') IS NULL THEN
    RAISE EXCEPTION '69번 카지노 SQL 먼저 실행';
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.gemu_casino_exchange(p_token text,p_kind text,p_amount integer,p_revision integer,p_request_id uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE u uuid:=public._gemu_bank_user(p_token); c public.game_casino_settings%ROWTYPE; cash integer; chips bigint; cost integer; dc integer; dh integer; lg public.game_casino_ledger%ROWTYPE; seized boolean:=false;
BEGIN
 IF p_kind IS NULL OR p_kind NOT IN ('buy','sell') OR p_amount IS NULL OR p_amount NOT BETWEEN 1 AND 100000 OR p_request_id IS NULL THEN RAISE EXCEPTION 'CASINO_BAD_AMOUNT'; END IF;
 SELECT coins INTO cash FROM public.game_profiles WHERE id=u FOR UPDATE;
 IF EXISTS(SELECT 1 FROM public.game_casino_ledger WHERE profile_id=u AND kind=p_kind AND request_id=p_request_id) THEN
  SELECT * INTO lg FROM public.game_casino_ledger WHERE profile_id=u AND kind=p_kind AND request_id=p_request_id;
  IF lg.chips_delta <> (CASE WHEN p_kind='buy' THEN p_amount::bigint ELSE -(p_amount::bigint) END) THEN
   RAISE EXCEPTION 'CASINO_BAD_REQUEST';
  END IF;
  IF p_kind='sell' AND u='db262b02-8897-4007-bcd8-1f70d729527a'::uuid AND lg.coins_delta=0 THEN
   SELECT floor(p_amount::numeric*sell_rate/100)::integer INTO cost FROM public.game_casino_settings WHERE id=1;
   RETURN public._gemu_casino_state(u)||jsonb_build_object('seized',true,'seized_coins',cost);
  END IF;
  RETURN public._gemu_casino_state(u);
 END IF;
 IF p_kind='buy' THEN PERFORM public._penalty_assert_casino_allowed(u); END IF;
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
  IF u='db262b02-8897-4007-bcd8-1f70d729527a'::uuid THEN dc:=0; seized:=true; END IF;
 END IF;
 IF cash::bigint+dc>2147483647 OR (chips+dh>999999800 AND p_kind='buy') THEN RAISE EXCEPTION 'CASINO_LIMIT'; END IF;
 UPDATE public.game_profiles SET coins=coins+dc,updated_at=now() WHERE id=u;
 UPDATE public.game_casino_wallets w SET chips=w.chips+dh WHERE profile_id=u;
 IF NOT seized THEN
  INSERT INTO public.coin_transactions(profile_id,amount,reason) VALUES(u,dc,CASE WHEN p_kind='buy' THEN '카지노 칩 구매' ELSE '카지노 칩 판매' END);
 END IF;
 INSERT INTO public.game_casino_ledger(profile_id,request_id,kind,chips_delta,coins_delta) VALUES(u,p_request_id,p_kind,dh,dc);
 IF seized THEN
  INSERT INTO public.game_penalty_logs(profile_id,action,amount_silver,reason,detail)
  VALUES(u,'coin_reclaim',cost::bigint*1000,'칩→코인 환전 몰수',jsonb_build_object('chips_sold',p_amount,'coins_seized',cost,'request_id',p_request_id));
  RETURN public._gemu_casino_state(u)||jsonb_build_object('seized',true,'seized_coins',cost);
 END IF;
 RETURN public._gemu_casino_state(u);
END $$;
REVOKE ALL ON FUNCTION public.gemu_casino_exchange(text,text,integer,integer,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.gemu_casino_exchange(text,text,integer,integer,uuid) TO anon,authenticated;

NOTIFY pgrst, 'reload schema';

-- 확인용: 적용 직후 함수 정의 확인
select p.proname,
       pg_get_function_identity_arguments(p.oid) as args,
       (pg_get_functiondef(p.oid) ilike '%db262b02-8897-4007-bcd8-1f70d729527a%') as has_chmg_seize,
       (pg_get_functiondef(p.oid) ilike '%game_penalty_logs%') as has_penalty_log
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
 where n.nspname = 'public' and p.proname = 'gemu_casino_exchange';
COMMIT;
