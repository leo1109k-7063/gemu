-- 임시: acx_order 경유 기본거래식/시장거래식 분기 검증(전부 ROLLBACK)
BEGIN;
SELECT pg_advisory_xact_lock(691210,1);
CREATE TEMP TABLE acx_mode_test(step int, data jsonb) ON COMMIT DROP;
DO $$
DECLARE v_actor uuid:='1cc94d77-eec2-4400-b314-ce9e1cfb1330'; v_tok text; v_o1 jsonb; v_o2 jsonb; v_view jsonb; v_oldindex numeric; v_px bigint; v_o_limit bigint;
BEGIN
 PERFORM public._acx_roll();
 SELECT public._acx_index_value() INTO v_oldindex;
 INSERT INTO public.game_tester_roles(profile_id) VALUES(v_actor) ON CONFLICT DO NOTHING;
 v_tok:=public.gemu_bank_login('naru_test','naru1203')->>'bank_token';
 UPDATE public.acx_market SET trade_mode='basic', force_mode='open' WHERE id=1;
 UPDATE public.acx_stocks SET listed=true, halted=false WHERE symbol='DOOR';
 UPDATE public.acx_market SET index_divisor=greatest(.000001,(SELECT sum(price::numeric*issued) FROM public.acx_stocks WHERE listed)/greatest(v_oldindex,1)), session_no=public._acx_session() WHERE id=1;
 UPDATE public.game_bank_accounts SET balance=balance+500.000 WHERE profile_id=v_actor;
 SELECT price INTO v_px FROM public.acx_stocks WHERE symbol='DOOR';
 -- acx_view market.trade_mode (basic)
 v_view:=public.acx_view(v_tok,'DOOR',1);
 INSERT INTO acx_mode_test VALUES(1,jsonb_build_object('step','view_basic','trade_mode',v_view#>>'{market,trade_mode}','open',v_view->>'open'));
 -- 기본거래식: 지정가 파라미터(가격 999999)로 들어와도 현재가로 즉시 전량 체결
 v_o1:=public.acx_order(v_tok,'DOOR','buy','limit',999999,2,gen_random_uuid());
 INSERT INTO acx_mode_test VALUES(2,jsonb_build_object('step','order_basic_limit_as_market','order',v_o1,'px',v_px,'holding',(SELECT jsonb_build_object('qty',qty,'cost',cost) FROM public.acx_holdings WHERE actor=v_actor AND symbol='DOOR')));
 -- 시장거래식: 같은 함수가 지정가 주문을 호가창에 넣는다(즉시 체결 또는 대기)
 UPDATE public.acx_market SET trade_mode='market', force_mode='open' WHERE id=1;
 v_view:=public.acx_view(v_tok,'DOOR',1);
 INSERT INTO acx_mode_test VALUES(3,jsonb_build_object('step','view_market','trade_mode',v_view#>>'{market,trade_mode}'));
 v_o2:=public.acx_order(v_tok,'DOOR','buy','limit',v_px,1,gen_random_uuid());
 INSERT INTO acx_mode_test VALUES(4,jsonb_build_object('step','order_market_limit','order',v_o2));
 -- 기본거래식 ock시장거래식으로 되돌린 뒤 시장가 주문(호가 매칭 경로) 확인
 UPDATE public.acx_market SET trade_mode='basic', force_mode='open' WHERE id=1;
 v_o_limit:=public._acx_place(v_actor,'DOOR','sell','limit',greatest((SELECT lo FROM public._acx_bounds('DOOR')),v_px+10),1,gen_random_uuid(),false);
 INSERT INTO acx_mode_test VALUES(5,jsonb_build_object('step','place_market_fn_ok','id',v_o_limit));
 UPDATE public.acx_market SET trade_mode='market', force_mode='auto' WHERE id=1;
 UPDATE public.acx_stocks SET listed=false WHERE symbol='DOOR';
 DELETE FROM public.game_tester_roles WHERE profile_id=v_actor;
END $$;
SELECT step,data FROM acx_mode_test ORDER BY step;
ROLLBACK;
