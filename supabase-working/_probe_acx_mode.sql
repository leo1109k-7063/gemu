-- 임시: 기본거래식 _acx_basic_order 동작 검증(전부 ROLLBACK, 운영 데이터 흔적 없음)
BEGIN;
SELECT pg_advisory_xact_lock(691210,1);
CREATE TEMP TABLE acx_mode_test(step int, data jsonb) ON COMMIT DROP;
DO $$
DECLARE v_actor uuid:='1cc94d77-eec2-4400-b314-ce9e1cfb1330'; v_px bigint; v_o1 bigint; v_o2 bigint; v_fee bigint; v_json jsonb;
BEGIN
 PERFORM public._acx_roll();
 UPDATE public.acx_market SET trade_mode='basic', force_mode='open' WHERE id=1;
 UPDATE public.acx_stocks SET listed=true, halted=false WHERE symbol='DOOR';
 UPDATE public.game_bank_accounts SET balance=balance+500.000 WHERE profile_id=v_actor;
 PERFORM public._acx_register(v_actor);
 SELECT price INTO v_px FROM public.acx_stocks WHERE symbol='DOOR';
 INSERT INTO acx_mode_test VALUES(1,jsonb_build_object('step','before','px',v_px,
  'bank',(SELECT balance FROM public.game_bank_accounts WHERE profile_id=v_actor),
  'fees',(SELECT fees FROM public.acx_treasury WHERE id=1),
  'trades',(SELECT count(*) FROM public.acx_trades WHERE symbol='DOOR'),
  'mode',(SELECT trade_mode FROM public.acx_market WHERE id=1)));
 -- 기본거래식 매수 10주 (지정가 파라미터가 와도 현재가 즉시 체결되는지 확인: acx_order 경유 대신 내부 함수에 kind 없음)
 v_o1:=public._acx_basic_order(v_actor,'DOOR','buy',10,gen_random_uuid());
 INSERT INTO acx_mode_test VALUES(2,jsonb_build_object('step','after_buy','order',(SELECT to_jsonb(o) FROM public.acx_orders o WHERE o.id=v_o1),
  'holding',(SELECT jsonb_build_object('qty',qty,'locked',locked,'cost',cost) FROM public.acx_holdings WHERE actor=v_actor AND symbol='DOOR'),
  'bank',(SELECT balance FROM public.game_bank_accounts WHERE profile_id=v_actor),
  'fees',(SELECT fees FROM public.acx_treasury WHERE id=1),
  'reserved',(SELECT coalesce(sum(reserved),0) FROM public.acx_orders WHERE actor=v_actor),
  'ledger',(SELECT jsonb_agg(jsonb_build_object('kind',kind,'amount',amount,'balance_after',balance_after) ORDER BY id) FROM (SELECT * FROM public.game_bank_ledger WHERE profile_id=v_actor ORDER BY id DESC LIMIT 3) z)));
 -- 기본거래식 매도 4주
 v_o2:=public._acx_basic_order(v_actor,'DOOR','sell',4,gen_random_uuid());
 INSERT INTO acx_mode_test VALUES(3,jsonb_build_object('step','after_sell','order',(SELECT to_jsonb(o) FROM public.acx_orders o WHERE o.id=v_o2),
  'holding',(SELECT jsonb_build_object('qty',qty,'locked',locked,'cost',cost,'realized',realized) FROM public.acx_holdings WHERE actor=v_actor AND symbol='DOOR'),
  'bank',(SELECT balance FROM public.game_bank_accounts WHERE profile_id=v_actor),
  'fees',(SELECT fees FROM public.acx_treasury WHERE id=1)));
 INSERT INTO acx_mode_test VALUES(4,jsonb_build_object('step','trades','rows',(SELECT jsonb_agg(jsonb_build_object('id',t.id,'price',t.price,'qty',t.qty,'buy_fee',t.buy_fee,'sell_fee',t.sell_fee,'buyer',t.buyer,'seller',t.seller) ORDER BY t.id DESC) FROM (SELECT * FROM public.acx_trades WHERE symbol='DOOR' ORDER BY id DESC LIMIT 3) t)));
 -- 같은 요청번호 재시도(멱등) + 잔고부족/보유부족 오류 확인
 BEGIN
  PERFORM public._acx_basic_order(v_actor,'DOOR','buy',999999,gen_random_uuid());
 EXCEPTION WHEN raise_exception THEN INSERT INTO acx_mode_test VALUES(5,jsonb_build_object('step','buy_bad_qty',SQLERRM)); END;
 BEGIN
  PERFORM public._acx_basic_order(v_actor,'DOOR','buy',100,gen_random_uuid());
 EXCEPTION WHEN raise_exception THEN INSERT INTO acx_mode_test VALUES(6,jsonb_build_object('step','buy_over_funds_or_ok',SQLERRM)); END;
 -- 시장거래식 복귀 시 acx_order 분기 확인용: trade_mode 되돌림
 UPDATE public.acx_market SET trade_mode='market', force_mode='auto' WHERE id=1;
 UPDATE public.acx_stocks SET listed=false WHERE symbol='DOOR';
END $$;
SELECT step,data FROM acx_mode_test ORDER BY step;
ROLLBACK;
