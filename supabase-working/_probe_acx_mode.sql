-- 임시: 기본거래식 _acx_basic_order 동작 검증(전부 ROLLBACK, 운영 데이터 흔적 없음)
BEGIN;
SELECT pg_advisory_xact_lock(691210,1);
CREATE TEMP TABLE acx_mode_test(step int, data jsonb) ON COMMIT DROP;
DO $$
DECLARE v_actor uuid:='1cc94d77-eec2-4400-b314-ce9e1cfb1330'; v_px bigint; v_o1 bigint; v_o2 bigint; v_o3 bigint; v_req uuid; v_oldindex numeric;
BEGIN
 PERFORM public._acx_roll();
 SELECT public._acx_index_value() INTO v_oldindex;
 UPDATE public.acx_market SET trade_mode='basic', force_mode='open' WHERE id=1;
 UPDATE public.acx_stocks SET listed=true, halted=false WHERE symbol='DOOR';
 UPDATE public.acx_market SET index_divisor=greatest(.000001,(SELECT sum(price::numeric*issued) FROM public.acx_stocks WHERE listed)/greatest(v_oldindex,1)), session_no=public._acx_session() WHERE id=1;
 UPDATE public.game_bank_accounts SET balance=balance+500.000 WHERE profile_id=v_actor;
 PERFORM public._acx_register(v_actor);
 SELECT price INTO v_px FROM public.acx_stocks WHERE symbol='DOOR';
 INSERT INTO acx_mode_test VALUES(1,jsonb_build_object('step','before','px',v_px,
  'bank',(SELECT balance FROM public.game_bank_accounts WHERE profile_id=v_actor),
  'fees',(SELECT fees FROM public.acx_treasury WHERE id=1),
  'trades',(SELECT count(*) FROM public.acx_trades WHERE symbol='DOOR'),
  'open',public._acx_open(),'index',public._acx_index_value(),'mode',(SELECT trade_mode FROM public.acx_market WHERE id=1)));
 v_req:=gen_random_uuid();
 v_o1:=public._acx_basic_order(v_actor,'DOOR','buy',10,v_req);
 INSERT INTO acx_mode_test VALUES(2,jsonb_build_object('step','after_buy','order',(SELECT to_jsonb(o) FROM public.acx_orders o WHERE o.id=v_o1),
  'holding',(SELECT jsonb_build_object('qty',qty,'locked',locked,'cost',cost) FROM public.acx_holdings WHERE actor=v_actor AND symbol='DOOR'),
  'bank',(SELECT balance FROM public.game_bank_accounts WHERE profile_id=v_actor),
  'fees',(SELECT fees FROM public.acx_treasury WHERE id=1),
  'reserved',(SELECT coalesce(sum(reserved),0) FROM public.acx_orders WHERE actor=v_actor),
  'open',public._acx_open(),
  'ledger',(SELECT jsonb_agg(jsonb_build_object('kind',kind,'amount',amount,'balance_after',balance_after) ORDER BY id) FROM (SELECT * FROM public.game_bank_ledger WHERE profile_id=v_actor ORDER BY id DESC LIMIT 3) z)));
 -- 같은 요청번호 재시도 → 같은 주문 id 반환(멱등)
 v_o3:=public._acx_basic_order(v_actor,'DOOR','buy',10,v_req);
 INSERT INTO acx_mode_test VALUES(3,jsonb_build_object('step','idempotent_retry','same',v_o1=v_o3,'id1',v_o1,'id3',v_o3));
 v_o2:=public._acx_basic_order(v_actor,'DOOR','sell',4,gen_random_uuid());
 INSERT INTO acx_mode_test VALUES(4,jsonb_build_object('step','after_sell','order',(SELECT to_jsonb(o) FROM public.acx_orders o WHERE o.id=v_o2),
  'holding',(SELECT jsonb_build_object('qty',qty,'locked',locked,'cost',cost,'realized',realized) FROM public.acx_holdings WHERE actor=v_actor AND symbol='DOOR'),
  'bank',(SELECT balance FROM public.game_bank_accounts WHERE profile_id=v_actor),
  'fees',(SELECT fees FROM public.acx_treasury WHERE id=1)));
 INSERT INTO acx_mode_test VALUES(5,jsonb_build_object('step','trades','rows',(SELECT jsonb_agg(jsonb_build_object('id',t.id,'price',t.price,'qty',t.qty,'buy_fee',t.buy_fee,'sell_fee',t.sell_fee,'buyer',t.buyer,'seller',t.seller) ORDER BY t.id DESC) FROM (SELECT * FROM public.acx_trades WHERE symbol='DOOR' ORDER BY id DESC LIMIT 3) t)));
 BEGIN
  PERFORM public._acx_basic_order(v_actor,'DOOR','buy',999999,gen_random_uuid());
 EXCEPTION WHEN raise_exception THEN INSERT INTO acx_mode_test VALUES(6,jsonb_build_object('step','buy_bad_qty','err',SQLERRM)); END;
 BEGIN
  PERFORM public._acx_basic_order(v_actor,'DOOR','buy',10000,gen_random_uuid());
 EXCEPTION WHEN raise_exception THEN INSERT INTO acx_mode_test VALUES(7,jsonb_build_object('step','buy_over_funds','err',SQLERRM)); END;
 BEGIN
  PERFORM public._acx_basic_order(v_actor,'DOOR','sell',100000,gen_random_uuid());
 EXCEPTION WHEN raise_exception THEN INSERT INTO acx_mode_test VALUES(8,jsonb_build_object('step','sell_over_shares','err',SQLERRM)); END;
 BEGIN
  UPDATE public.acx_market SET trade_mode='basic' WHERE id=1;
  PERFORM public._acx_basic_order(v_actor,'HSEX','buy',1,gen_random_uuid());
 EXCEPTION WHEN raise_exception THEN INSERT INTO acx_mode_test VALUES(9,jsonb_build_object('step','unlisted_stock','err',SQLERRM)); END;
 UPDATE public.acx_market SET trade_mode='market', force_mode='auto' WHERE id=1;
 UPDATE public.acx_stocks SET listed=false WHERE symbol='DOOR';
END $$;
SELECT step,data FROM acx_mode_test ORDER BY step;
ROLLBACK;
