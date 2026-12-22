-- 91 / ACX 강산관광공사(KSTC) 신규 상장 + 카지노·경마 실적 지표 연동.
-- 은우 요청 "강산관광공사 신규 상장 하고 카지노&경마 실적 연동".
-- 선행: 75·79·83·89 적용된 운영 DB + 69·73·80·82·90(카지노·경마). 재실행 안전.
--
-- 1) _acx_collect(p_day) 교체 — 기존 13개 지표(login_users … shop_users) 로직은 그대로 두고,
--    KST 기준 그날의 카지노·경마 실적 4개를 acx_metrics에 추가 집계한다.
--    · casino      : game_casino_tickets에 그날 만들어진 베팅 수(카지노 일반 게임, game<>'horse')
--    · casino_users: 그날 카지노 일반 게임을 한 고유 이용자 수
--    · horse       : game_casino_ledger(kind='stake', ticket_id IS NULL = 82번 경마 마권 구매) 건수
--    · horse_users : 그날 경마 마권을 구매한 고유 이용자 수
-- 2) acx_admin 교체 — perf_weights 허용 키와 'metric' 직접 입력 허용 지표에 위 4개를 추가.
-- 3) 강산관광공사(KSTC)를 상장 종목으로 등록하고 75번 55~57행과 같이 발행사·지분을 만든다.
--    · 80,000주, 2,500실버, vol 5, mult 0, div 1.0%, ext_code NULL, internal true, listed true,
--      ipo_left 4,000주, perf_weights {"casino":40,"casino_users":20,"horse":25,"horse_users":15}
--    · 상장으로 늘어난 시가총액만큼 index_divisor를 다시 맞춰 지수(ACPI)가 튀지 않게 한다.
--    · acx_audit에 상장 기록을 남기고, 이미 상장돼 있으면 아무것도 바꾸지 않는다(멱등).
BEGIN;
SELECT pg_advisory_xact_lock(691210,1);
DO $$ BEGIN
 IF to_regclass('public.acx_stocks') IS NULL OR to_regclass('public.acx_market') IS NULL THEN RAISE EXCEPTION '75번 ACX SQL 먼저 실행'; END IF;
 IF to_regclass('public.game_casino_tickets') IS NULL OR to_regclass('public.game_casino_ledger') IS NULL THEN RAISE EXCEPTION '69·73·82번 카지노 SQL 먼저 실행'; END IF;
END $$;

/* 1) 실적 집계 함수 교체 — 기존 지표 보존 + 카지노·경마 지표 추가 */
CREATE OR REPLACE FUNCTION public._acx_collect(p_day date)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE a timestamptz:=p_day::timestamp AT TIME ZONE 'Asia/Seoul'; b timestamptz:=(p_day+1)::timestamp AT TIME ZONE 'Asia/Seoul'; v numeric; k text;
BEGIN
 IF p_day < (SELECT (done_at AT TIME ZONE 'Asia/Seoul')::date FROM public.acx_silver_migration LIMIT 1) THEN RETURN; END IF;
 FOR k IN SELECT unnest(ARRAY['login_users','login_minutes','bank_users','stock_users','bank_trades','updates','flight','bus','retro','retro_users','shop_sales','shop_buys','shop_users','casino','casino_users','horse','horse_users']) LOOP
 v:=NULL;
 CASE k
 WHEN 'login_users' THEN SELECT count(DISTINCT profile_id) INTO v FROM public.acx_activity WHERE kind='login' AND bucket>=a AND bucket<b;
 WHEN 'login_minutes' THEN SELECT count(*)*5 INTO v FROM public.acx_activity WHERE kind='login' AND bucket>=a AND bucket<b;
 WHEN 'bank_users' THEN SELECT count(DISTINCT profile_id) INTO v FROM public.acx_activity WHERE kind='bank' AND bucket>=a AND bucket<b;
 WHEN 'stock_users' THEN SELECT count(DISTINCT profile_id) INTO v FROM public.acx_activity WHERE kind='stock' AND bucket>=a AND bucket<b;
 WHEN 'bank_trades' THEN SELECT count(*) INTO v FROM public.game_bank_ledger WHERE kind IN ('deposit','withdraw','send') AND created_at>=a AND created_at<b;
 WHEN 'updates' THEN IF to_regclass('public.arcade_version_logs_20261209') IS NOT NULL THEN EXECUTE 'SELECT count(*) FROM public.arcade_update_logs_20261209 WHERE release_date=$1' INTO v USING p_day; END IF;
 WHEN 'flight' THEN IF to_regclass('public.landing3d_reward_claims') IS NOT NULL THEN EXECUTE 'SELECT count(*) FROM public.landing3d_reward_claims WHERE created_at>=$1 AND created_at<$2' INTO v USING a,b; END IF;
 WHEN 'bus' THEN SELECT count(*) INTO v FROM public.acx_activity WHERE kind='bus' AND bucket>=a AND bucket<b;
 WHEN 'retro' THEN IF to_regclass('public.game_xp_claims_20261108') IS NOT NULL THEN EXECUTE 'SELECT count(DISTINCT (profile_id,game,match_id)) FROM public.game_xp_claims_20261108 WHERE game IN (''pong'',''pacman'',''tetris'',''rummikub'') AND created_at>=$1 AND created_at<$2' INTO v USING a,b; END IF;
 WHEN 'retro_users' THEN IF to_regclass('public.game_xp_claims_20261108') IS NOT NULL THEN EXECUTE 'SELECT count(DISTINCT profile_id) FROM public.game_xp_claims_20261108 WHERE game IN (''pong'',''pacman'',''tetris'',''rummikub'') AND created_at>=$1 AND created_at<$2' INTO v USING a,b; END IF;
 WHEN 'shop_sales' THEN SELECT coalesce(sum(-amount),0) INTO v FROM public.coin_transactions WHERE amount<0 AND (reason LIKE '%구매%' OR reason LIKE 'chess_skin:%' OR reason LIKE 'card_skin:%' OR reason LIKE 'aircraft:%') AND reason NOT LIKE '카지노 %' AND created_at>=a AND created_at<b;
 WHEN 'shop_buys' THEN SELECT count(*) INTO v FROM public.coin_transactions WHERE amount<0 AND (reason LIKE '%구매%' OR reason LIKE 'chess_skin:%' OR reason LIKE 'card_skin:%' OR reason LIKE 'aircraft:%') AND reason NOT LIKE '카지노 %' AND created_at>=a AND created_at<b;
 WHEN 'shop_users' THEN SELECT count(DISTINCT profile_id) INTO v FROM public.acx_activity WHERE kind='shop' AND bucket>=a AND bucket<b;
 WHEN 'casino' THEN IF to_regclass('public.game_casino_tickets') IS NOT NULL THEN SELECT count(*) INTO v FROM public.game_casino_tickets WHERE created_at>=a AND created_at<b AND game<>'horse'; END IF;
 WHEN 'casino_users' THEN IF to_regclass('public.game_casino_tickets') IS NOT NULL THEN SELECT count(DISTINCT profile_id) INTO v FROM public.game_casino_tickets WHERE created_at>=a AND created_at<b AND game<>'horse'; END IF;
 WHEN 'horse' THEN IF to_regclass('public.game_casino_ledger') IS NOT NULL THEN SELECT count(*) INTO v FROM public.game_casino_ledger WHERE kind='stake' AND ticket_id IS NULL AND created_at>=a AND created_at<b; END IF;
 WHEN 'horse_users' THEN IF to_regclass('public.game_casino_ledger') IS NOT NULL THEN SELECT count(DISTINCT profile_id) INTO v FROM public.game_casino_ledger WHERE kind='stake' AND ticket_id IS NULL AND created_at>=a AND created_at<b; END IF;
 END CASE;
 IF v IS NOT NULL THEN INSERT INTO public.acx_metrics(day,metric,value) VALUES(p_day,k,v) ON CONFLICT(day,metric) DO UPDATE SET value=excluded.value WHERE NOT acx_metrics.manual; END IF;
 END LOOP;
END $function$;

/* 2) acx_admin 교체 — perf_weights·metric 허용 지표에 카지노·경마 4개 추가 */
CREATE OR REPLACE FUNCTION public.acx_admin(p_token text, p_action text, p_data jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE v uuid:=public._acx_admin_check(p_token); s public.acx_stocks%ROWTYPE; m public.acx_market%ROWTYPE; sym text:=upper(p_data->>'symbol'); eid bigint; i int; q bigint; x bigint; y bigint; r record; oldindex numeric; p bigint; issuedv bigint; newname text; cashv bigint; aid uuid; n int; keys text[]; ratio numeric; islisted boolean;
BEGIN
 PERFORM pg_advisory_xact_lock(691210,1); PERFORM public._acx_roll();
 IF p_action='read' THEN RETURN jsonb_build_object('market',(SELECT to_jsonb(mm) FROM public.acx_market mm WHERE mm.id=1),'stocks',(SELECT jsonb_agg(to_jsonb(ss) ORDER BY ss.symbol) FROM public.acx_stocks ss),'events',coalesce((SELECT jsonb_agg(to_jsonb(e) ORDER BY id DESC) FROM public.acx_events e),'[]'),'metrics',coalesce((SELECT jsonb_agg(to_jsonb(z) ORDER BY day DESC,metric) FROM (SELECT * FROM public.acx_metrics ORDER BY day DESC LIMIT 100) z),'[]'),'audit',coalesce((SELECT jsonb_agg(to_jsonb(z) ORDER BY id DESC) FROM (SELECT * FROM public.acx_audit ORDER BY id DESC LIMIT 50)z),'[]'),'trades',coalesce((SELECT jsonb_agg(to_jsonb(z) ORDER BY id DESC) FROM (SELECT t.*,b.label buyer_name,a.label seller_name FROM public.acx_trades t JOIN public.acx_actors b ON b.id=t.buyer JOIN public.acx_actors a ON a.id=t.seller ORDER BY t.id DESC LIMIT 100)z),'[]'),'orders',coalesce((SELECT jsonb_agg(to_jsonb(z) ORDER BY id DESC) FROM (SELECT o.*,a.label FROM public.acx_orders o JOIN public.acx_actors a ON a.id=o.actor ORDER BY o.id DESC LIMIT 100)z),'[]'),'ai',(SELECT jsonb_build_object('count',count(*),'active',count(*) FILTER(WHERE active),'cash',sum(cash)) FROM public.acx_actors WHERE kind='ai'),'maker_cash',(SELECT cash FROM public.acx_actors WHERE id=public._acx_maker()),'fees',(SELECT fees FROM public.acx_treasury WHERE id=1),'index',public._acx_index_value(),'feed',coalesce((SELECT jsonb_agg(to_jsonb(z)) FROM (SELECT * FROM public.acx_external_log ORDER BY observed_at DESC LIMIT 30)z),'[]'),'reversion',coalesce((SELECT jsonb_agg(to_jsonb(z) ORDER BY z.id DESC) FROM (SELECT id,at,symbol,target,price,mult_base,mult_eff,dev_pct,gap_pct,step_pct,anchor_before,anchor_after FROM public.acx_ext_reversion_log ORDER BY id DESC LIMIT 60)z),'[]'),'candles',coalesce((SELECT jsonb_object_agg(symbol,cnt) FROM (SELECT symbol,count(*) cnt FROM public.acx_candles WHERE period=1 GROUP BY symbol) q),'{}'::jsonb)); END IF;
 SELECT * INTO s FROM public.acx_stocks WHERE symbol=sym; SELECT * INTO m FROM public.acx_market WHERE id=1;
 -- 종목·주기별 캔들 조회(미상장 포함).
 IF p_action='candles' THEN
 IF s.symbol IS NULL THEN RAISE EXCEPTION 'ACX_BAD_SYMBOL'; END IF;
 IF coalesce((p_data->>'period')::int,1) NOT IN (1,5,60,1440,10080) THEN RAISE EXCEPTION 'ACX_BAD_PERIOD'; END IF;
 RETURN jsonb_build_object('ok',true,'stock',to_jsonb(s),'period',(p_data->>'period')::int,'candles',coalesce((SELECT jsonb_agg(to_jsonb(k) ORDER BY k.bucket) FROM (SELECT * FROM public.acx_candles WHERE symbol=sym AND period=(p_data->>'period')::int ORDER BY bucket DESC LIMIT 240)k),'[]'),'counts',coalesce((SELECT jsonb_object_agg(period,cnt) FROM (SELECT period,count(*) cnt FROM public.acx_candles WHERE symbol=sym GROUP BY period)q),'{}'::jsonb));
 END IF;
 IF p_action='market' THEN
 IF p_data?'trade_mode' AND coalesce(p_data->>'trade_mode','') NOT IN ('market','basic') THEN RAISE EXCEPTION 'ACX_BAD_TRADE_MODE'; END IF;
 IF p_data?'cycle' OR p_data?'open_min' OR p_data?'close_min' OR p_data?'limit_pct' OR p_data?'fee_ppm' OR p_data->>'force_mode'='closed' OR p_data->>'enabled'='false' OR (p_data?'trade_mode' AND p_data->>'trade_mode' IS DISTINCT FROM m.trade_mode) THEN FOR r IN SELECT id FROM public.acx_orders WHERE state IN ('open','queued') LOOP PERFORM public._acx_cancel(r.id); END LOOP; END IF;
 UPDATE public.acx_market SET enabled=coalesce((p_data->>'enabled')::boolean,enabled),force_mode=coalesce(p_data->>'force_mode',force_mode),cycle=coalesce((p_data->>'cycle')::int,cycle),open_min=coalesce((p_data->>'open_min')::int,open_min),close_min=coalesce((p_data->>'close_min')::int,close_min),tick_minutes=coalesce((p_data->>'tick_minutes')::int,tick_minutes),fee_ppm=coalesce((p_data->>'fee_ppm')::int,fee_ppm),limit_pct=coalesce((p_data->>'limit_pct')::numeric,limit_pct),circuit_pct=coalesce((p_data->>'circuit_pct')::numeric,circuit_pct),circuit_minutes=coalesce((p_data->>'circuit_minutes')::int,circuit_minutes),ai_min=coalesce((p_data->>'ai_min')::int,ai_min),ai_max=coalesce((p_data->>'ai_max')::int,ai_max),mm_size=coalesce((p_data->>'mm_size')::int,mm_size),dividend_days=coalesce((p_data->>'dividend_days')::int,dividend_days),trade_mode=coalesce(nullif(p_data->>'trade_mode',''),trade_mode),paused_until=CASE WHEN p_data->>'resume'='true' THEN NULL ELSE paused_until END,last_tick=CASE WHEN p_data?'tick_minutes' THEN -1 ELSE last_tick END WHERE id=1;
 ELSIF p_action='stock' THEN
 IF s.symbol IS NULL THEN RAISE EXCEPTION 'ACX_BAD_SYMBOL'; END IF;
 islisted:=coalesce((p_data->>'listed')::boolean,s.listed);
 IF p_data->>'halted'='true' OR p_data?'price' OR (p_data?'listed' AND NOT islisted) THEN FOR r IN SELECT id FROM public.acx_orders WHERE symbol=sym AND state IN ('open','queued') LOOP PERFORM public._acx_cancel(r.id); END LOOP; END IF;
 IF p_data?'price' THEN p:=(p_data->>'price')::bigint; IF p NOT BETWEEN 1 AND 100000000000 THEN RAISE EXCEPTION 'ACX_BAD_PRICE'; END IF; END IF;
 IF p_data?'perf_weights' THEN IF jsonb_typeof(p_data->'perf_weights')<>'object' OR EXISTS(SELECT 1 FROM jsonb_each_text(p_data->'perf_weights') w WHERE w.key NOT IN ('login_users','login_minutes','bank_users','stock_users','bank_trades','updates','flight','bus','retro','retro_users','shop_sales','shop_buys','shop_users','casino','casino_users','horse','horse_users') OR w.value::numeric NOT BETWEEN 0 AND 100) THEN RAISE EXCEPTION 'ACX_BAD_METRIC'; END IF; END IF;
 IF p_data?'listed' THEN oldindex:=public._acx_index_value(); END IF;
 UPDATE public.acx_stocks SET name=coalesce(p_data->>'name',name),sector=coalesce(p_data->>'sector',sector),description=coalesce(p_data->>'description',description),listed=islisted,halted=coalesce((p_data->>'halted')::boolean,halted),vol=coalesce((p_data->>'vol')::numeric,vol),mult=coalesce((p_data->>'mult')::numeric,mult),div_pct=coalesce((p_data->>'div_pct')::numeric,div_pct),perf_pct=coalesce((p_data->>'perf_pct')::numeric,perf_pct),zero_pct=coalesce((p_data->>'zero_pct')::numeric,zero_pct),perf_cap=coalesce((p_data->>'perf_cap')::numeric,perf_cap),perf_weights=coalesce(p_data->'perf_weights',perf_weights),price=coalesce(p,price),prev=CASE WHEN p IS NOT NULL THEN p WHEN (p_data?'listed' AND islisted) THEN price ELSE prev END,anchor=coalesce(p,anchor),ext_code=CASE WHEN p_data?'ext_code' THEN nullif(p_data->>'ext_code','') ELSE ext_code END WHERE symbol=sym;
 IF p IS NOT NULL THEN PERFORM public._acx_candle(sym,p,0); END IF;
 IF p_data?'listed' THEN UPDATE public.acx_market SET index_divisor=greatest(.000001,coalesce((SELECT sum(price::numeric*issued) FROM public.acx_stocks WHERE listed),0)/greatest(oldindex,1)) WHERE id=1; END IF;
 ELSIF p_action='ext_rebase' THEN
 IF s.symbol IS NULL OR s.ext_code IS NULL OR s.ext_price IS NULL THEN RAISE EXCEPTION 'ACX_BAD_SYMBOL'; END IF;
 UPDATE public.acx_stocks SET ext_base_game=price,ext_base_price=ext_price,ext_target=price::numeric,ext_mult_eff=mult,ext_dev_pct=0 WHERE symbol=sym;
 ELSIF p_action='ext_reversion' THEN
 RETURN public.acx_ext_reversion(coalesce((p_data->>'gain')::numeric,.12),coalesce((p_data->>'cap')::numeric,.008),coalesce((p_data->>'dry')::boolean,false));
 ELSIF p_action='event_save' THEN
 keys:=ARRAY(SELECT jsonb_array_elements_text(p_data->'targets')); IF cardinality(keys)=0 OR EXISTS(SELECT 1 FROM unnest(keys) k WHERE k<>'*' AND NOT EXISTS(SELECT 1 FROM public.acx_stocks WHERE symbol=k)) THEN RAISE EXCEPTION 'ACX_BAD_SYMBOL'; END IF;
 IF length(coalesce(p_data->>'title','')) NOT BETWEEN 1 AND 200 OR length(coalesce(p_data->>'body',''))>10000 THEN RAISE EXCEPTION 'ACX_BAD_EVENT'; END IF;
 IF p_data?'id' THEN UPDATE public.acx_events SET targets=keys,title=p_data->>'title',body=coalesce(p_data->>'body',''),impact=(p_data->>'impact')::numeric,chance=(p_data->>'chance')::numeric,duration=(p_data->>'duration')::int,enabled=coalesce((p_data->>'enabled')::boolean,true),scheduled=(p_data->>'scheduled')::timestamptz WHERE id=(p_data->>'id')::bigint; IF NOT FOUND THEN RAISE EXCEPTION 'ACX_EVENT_NOT_FOUND'; END IF;
 ELSE INSERT INTO public.acx_events(targets,title,body,impact,chance,duration,enabled,scheduled) VALUES(keys,p_data->>'title',coalesce(p_data->>'body',''),(p_data->>'impact')::numeric,(p_data->>'chance')::numeric,(p_data->>'duration')::int,coalesce((p_data->>'enabled')::boolean,true),(p_data->>'scheduled')::timestamptz); END IF;
 ELSIF p_action='event_run' THEN PERFORM public._acx_event_start((p_data->>'id')::bigint);
 ELSIF p_action='event_delete' THEN DELETE FROM public.acx_events WHERE id=(p_data->>'id')::bigint;
 ELSIF p_action='feed' THEN PERFORM public._acx_feed(sym,(p_data->>'price')::numeric,(p_data->>'observed_at')::timestamptz,'developer manual');
 ELSIF p_action='metric' THEN
 IF p_data->>'metric' NOT IN ('login_users','login_minutes','bank_users','stock_users','bank_trades','updates','flight','bus','retro','retro_users','shop_sales','shop_buys','shop_users','casino','casino_users','horse','horse_users') THEN RAISE EXCEPTION 'ACX_BAD_METRIC'; END IF;
 INSERT INTO public.acx_metrics VALUES((p_data->>'day')::date,p_data->>'metric',(p_data->>'value')::numeric,true) ON CONFLICT(day,metric) DO UPDATE SET value=excluded.value,manual=true;
 UPDATE public.acx_stocks SET perf_day=NULL WHERE internal;
 ELSIF p_action='ai' THEN
 n:=coalesce((p_data->>'count')::int,m.ai_count); IF n IS NULL OR n NOT BETWEEN 0 AND 1000 THEN RAISE EXCEPTION 'ACX_BAD_AI'; END IF;
 FOR i IN 1..n LOOP aid:=md5('acx-ai:'||i)::uuid; cashv:=coalesce((p_data->>'new_cash_silver')::bigint,100000); IF cashv NOT BETWEEN 0 AND 30000000 THEN RAISE EXCEPTION 'ACX_BAD_AI'; END IF;
 INSERT INTO public.acx_actors(id,kind,label,cash,initial_cash,style) VALUES(aid,'ai','AI-'||lpad(i::text,3,'0'),cashv,cashv,coalesce(p_data->>'style','normal')) ON CONFLICT(id) DO UPDATE SET active=true;
 END LOOP;
 UPDATE public.acx_actors SET active=false WHERE kind='ai' AND substring(label from 4)::int>n;
 IF p_data?'actor' THEN UPDATE public.acx_actors SET style=coalesce(p_data->>'style',style),active=coalesce((p_data->>'active')::boolean,active) WHERE kind='ai' AND id=(p_data->>'actor')::uuid; END IF;
 UPDATE public.acx_market SET ai_count=n WHERE id=1;
 ELSIF p_action='fund' THEN
 aid:=CASE WHEN sym IS NULL OR sym='' THEN public._acx_maker() ELSE public._acx_issuer(sym) END; cashv:=(p_data->>'silver')::bigint;
 IF cashv NOT BETWEEN 0 AND 1000000000 THEN RAISE EXCEPTION 'ACX_BAD_FUND'; END IF; UPDATE public.acx_actors SET cash=cash+cashv WHERE id=aid AND kind IN ('issuer','maker'); IF NOT FOUND THEN RAISE EXCEPTION 'ACX_BAD_SYMBOL'; END IF;
 ELSIF p_action='list' THEN
 p:=(p_data->>'price')::bigint; issuedv:=(p_data->>'issued')::bigint; newname:=p_data->>'name'; IF p NOT BETWEEN 1 AND 1000000000 OR issuedv NOT BETWEEN 1 AND 1000000000 OR length(newname) NOT BETWEEN 1 AND 80 THEN RAISE EXCEPTION 'ACX_BAD_LIST'; END IF;
 oldindex:=public._acx_index_value(); INSERT INTO public.acx_stocks(symbol,name,price,prev,anchor,issued,vol,ipo_left,sector,div_pct,ext_code,mult,listed) VALUES(sym,newname,p,p,p,issuedv,coalesce((p_data->>'vol')::numeric,4),issuedv*5/100,coalesce(p_data->>'sector',''),coalesce((p_data->>'div_pct')::numeric,0),nullif(p_data->>'ext_code',''),coalesce((p_data->>'mult')::numeric,0),true);
 aid:=public._acx_issuer(sym); INSERT INTO public.acx_actors(id,kind,label) VALUES(aid,'issuer',newname||' 발행사'); INSERT INTO public.acx_holdings(actor,symbol,qty) VALUES(aid,sym,issuedv-issuedv*30/100); INSERT INTO public.acx_holdings(actor,symbol,qty,cost) VALUES(public._acx_maker(),sym,issuedv*30/100,p::numeric*(issuedv*30/100));
 UPDATE public.acx_market SET index_divisor=greatest(.000001,(SELECT sum(price::numeric*issued) FROM public.acx_stocks WHERE listed)/greatest(oldindex,1)) WHERE id=1;
 ELSIF p_action IN ('split','issue','delist') THEN
 IF s.symbol IS NULL OR NOT s.listed THEN RAISE EXCEPTION 'ACX_BAD_SYMBOL'; END IF;
 oldindex:=public._acx_index_value(); FOR r IN SELECT id FROM public.acx_orders WHERE symbol=sym AND state IN ('open','queued') LOOP PERFORM public._acx_cancel(r.id); END LOOP;
 IF p_action='split' THEN
 x:=(p_data->>'numerator')::bigint;y:=(p_data->>'denominator')::bigint; IF x NOT BETWEEN 1 AND 100 OR y NOT BETWEEN 1 AND 100 OR s.price::numeric*y/x<1 OR EXISTS(SELECT 1 FROM public.acx_holdings WHERE symbol=sym AND mod(qty*x,y)<>0) OR mod(s.issued*x,y)<>0 THEN RAISE EXCEPTION 'ACX_SPLIT_FRACTION'; END IF;
 UPDATE public.acx_holdings SET qty=qty*x/y WHERE symbol=sym;
 UPDATE public.acx_stocks SET issued=issued*x/y,ipo_left=ipo_left*x/y,price=greatest(1,round(price::numeric*y/x)::bigint),prev=greatest(1,round(prev::numeric*y/x)::bigint),anchor=greatest(1,anchor*y/x) WHERE symbol=sym;
 ELSIF p_action='issue' THEN q:=(p_data->>'qty')::bigint; IF q NOT BETWEEN 1 AND 1000000000 THEN RAISE EXCEPTION 'ACX_BAD_ORDER'; END IF; UPDATE public.acx_stocks SET issued=issued+q WHERE symbol=sym; UPDATE public.acx_holdings SET qty=qty+q WHERE actor=public._acx_issuer(sym) AND symbol=sym;
 ELSE
 p:=(p_data->>'price')::bigint; IF p IS NULL OR p<0 OR NOT s.halted OR NOT EXISTS(SELECT 1 FROM public.acx_event_runs WHERE sym=ANY(targets) AND title LIKE '%상장폐지%' AND started<clock_timestamp()-interval '1 hour') THEN RAISE EXCEPTION 'ACX_DELIST_NOTICE_REQUIRED'; END IF;
 aid:=public._acx_issuer(sym); SELECT coalesce(sum(qty*p),0) INTO cashv FROM public.acx_holdings WHERE symbol=sym AND actor<>aid; IF public._acx_wallet(aid)<cashv THEN RAISE EXCEPTION 'ACX_NO_FUNDS'; END IF;
 FOR r IN SELECT * FROM public.acx_holdings WHERE symbol=sym AND actor<>aid AND qty>0 LOOP PERFORM public._acx_delta(aid,-r.qty*p,'stock_liquidation',sym); PERFORM public._acx_delta(r.actor,r.qty*p,'stock_liquidation',sym); UPDATE public.acx_holdings SET realized=realized+r.qty*p-cost,qty=0,locked=0,cost=0 WHERE actor=r.actor AND symbol=sym; END LOOP;
 UPDATE public.acx_stocks SET listed=false,halted=true,clearing_price=p WHERE symbol=sym; UPDATE public.acx_holdings SET qty=s.issued WHERE actor=aid AND symbol=sym;
 END IF;
 UPDATE public.acx_market SET index_divisor=greatest(.000001,coalesce((SELECT sum(price::numeric*issued) FROM public.acx_stocks WHERE listed),0)/greatest(oldindex,1)) WHERE id=1;
 ELSE RAISE EXCEPTION 'ACX_BAD_ACTION'; END IF;
 INSERT INTO public.acx_audit(actor,action,data) VALUES(v,p_action,p_data); RETURN '{"ok":true}';
END $function$;

/* 3) 강산관광공사(KSTC) 신규 상장 + 발행사·시장조성자 지분 초기화 */
DO $$
DECLARE oldindex numeric; n int := 0;
BEGIN
 IF EXISTS(SELECT 1 FROM public.acx_stocks WHERE symbol='KSTC') THEN
  -- 이미 있으면 상장 상태만 확인한다(정지 중이면 해제). 가격·발행주식수·가중치는 건드리지 않는다.
  UPDATE public.acx_stocks SET halted=false WHERE symbol='KSTC' AND listed AND halted;
  INSERT INTO public.acx_actors(id,kind,label,cash,initial_cash)
   SELECT public._acx_issuer('KSTC'),'issuer','강산관광공사 발행사',ceil(price*issued*div_pct/100*4)::bigint,ceil(price*issued*div_pct/100*4)::bigint
     FROM public.acx_stocks WHERE symbol='KSTC' ON CONFLICT(id) DO NOTHING;
  INSERT INTO public.acx_holdings(actor,symbol,qty,cost)
   SELECT public._acx_maker(),'KSTC',issued*30/100,price::numeric*(issued*30/100)
     FROM public.acx_stocks WHERE symbol='KSTC' ON CONFLICT(actor,symbol) DO NOTHING;
  INSERT INTO public.acx_holdings(actor,symbol,qty,cost)
   SELECT public._acx_issuer('KSTC'),'KSTC',issued-issued*30/100,0
     FROM public.acx_stocks WHERE symbol='KSTC' ON CONFLICT(actor,symbol) DO NOTHING;
 ELSE
  oldindex := public._acx_index_value();
  INSERT INTO public.acx_stocks(symbol,name,sector,description,listed,halted,issued,price,prev,anchor,vol,mult,div_pct,ext_code,internal,perf_weights,ipo_left)
  VALUES('KSTC','강산관광공사','관광·레저','카지노·경마 등 아케이드 레저·관광 사업 실적이 반영되는 내부 종목',true,false,80000,2500,2500,2500,5,0,1.0,NULL,true,'{"casino":40,"casino_users":20,"horse":25,"horse_users":15}'::jsonb,80000*5/100);
  GET DIAGNOSTICS n = ROW_COUNT;
  -- 75번 55~57행과 같은 초기화: 발행사 준비금·시장조성자 30%·발행사 나머지 지분.
  INSERT INTO public.acx_actors(id,kind,label,cash,initial_cash)
   VALUES(public._acx_issuer('KSTC'),'issuer','강산관광공사 발행사',8000000,8000000)
   ON CONFLICT(id) DO NOTHING;
  INSERT INTO public.acx_holdings(actor,symbol,qty,cost)
   VALUES(public._acx_maker(),'KSTC',80000*30/100,2500::numeric*(80000*30/100))
   ON CONFLICT(actor,symbol) DO NOTHING;
  INSERT INTO public.acx_holdings(actor,symbol,qty,cost)
   VALUES(public._acx_issuer('KSTC'),'KSTC',80000-80000*30/100,0)
   ON CONFLICT(actor,symbol) DO NOTHING;
  -- 상장으로 늘어난 시가총액만큼 지수 기준을 다시 맞춰 지수(ACPI)가 튀지 않게 한다.
  IF n > 0 AND oldindex IS NOT NULL AND oldindex > 0 THEN
   UPDATE public.acx_market
      SET index_divisor=greatest(.000001,
            coalesce((SELECT sum(price::numeric*issued) FROM public.acx_stocks WHERE listed),0)
            / greatest(oldindex,1))
    WHERE id=1;
   INSERT INTO public.acx_audit(actor,action,data) VALUES
    (NULL,'stock',jsonb_build_object('symbol','KSTC','name','강산관광공사','listed',true,'price',2500,'issued',80000,'note','91_acx_list_gangsan_I.sql'));
  END IF;
 END IF;
END $$;

NOTIFY pgrst,'reload schema';
COMMIT;

-- 검증: KSTC 상장 정보 + 기존 상장 종목 보존 + 지수 기준 + 새 지표 + 감사 기록.
SELECT jsonb_pretty(jsonb_build_object(
 'kstc', (SELECT jsonb_agg(jsonb_build_object('symbol',symbol,'name',name,'sector',sector,'description',description,'listed',listed,'halted',halted,'issued',issued,'price',price,'prev',prev,'anchor',round(anchor,2),'vol',vol,'mult',mult,'div_pct',div_pct,'ext_code',ext_code,'internal',internal,'ipo_left',ipo_left,'perf_weights',perf_weights,'perf_effect',round(perf_effect,3),'perf_day',perf_day))
            FROM public.acx_stocks WHERE symbol='KSTC'),
 'listed', (SELECT jsonb_agg(jsonb_build_object('symbol',symbol,'name',name,'sector',sector,'price',price,'prev',prev,'issued',issued,'listed',listed,'halted',halted) ORDER BY symbol)
            FROM public.acx_stocks WHERE listed),
 'unlisted_others', (SELECT jsonb_agg(jsonb_build_object('symbol',symbol,'listed',listed,'price',price,'prev',prev) ORDER BY symbol)
            FROM public.acx_stocks WHERE NOT listed),
 'kstc_actor', (SELECT jsonb_build_object('kind',kind,'label',label,'cash',cash,'initial_cash',initial_cash) FROM public.acx_actors WHERE id=public._acx_issuer('KSTC')),
 'kstc_holdings', (SELECT jsonb_agg(jsonb_build_object('who',CASE WHEN actor=public._acx_maker() THEN 'maker' WHEN actor=public._acx_issuer('KSTC') THEN 'issuer' ELSE actor::text END,'qty',qty,'cost',cost) ORDER BY qty DESC) FROM public.acx_holdings WHERE symbol='KSTC'),
 'market', (SELECT jsonb_build_object('trade_mode',trade_mode,'index_divisor',index_divisor,'index_prev',round(index_prev,3)) FROM public.acx_market WHERE id=1),
 'index_now', round(public._acx_index_value(),3),
 'listed_count', (SELECT count(*) FROM public.acx_stocks WHERE listed),
 'metrics_new', (SELECT jsonb_agg(jsonb_build_object('day',day,'metric',metric,'value',value,'manual',manual) ORDER BY day DESC,metric) FROM (SELECT * FROM public.acx_metrics WHERE metric IN ('casino','casino_users','horse','horse_users') ORDER BY day DESC, metric LIMIT 60) m),
 'audit', (SELECT jsonb_agg(jsonb_build_object('id',id,'action',action,'data',data,'at',created_at) ORDER BY id DESC) FROM (SELECT * FROM public.acx_audit ORDER BY id DESC LIMIT 3) z)
)) AS verify;
