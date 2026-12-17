-- 78 / ACX 개발자 차트 수정: acx_admin('candles')가 캔들 행 전체가 아니라 종가 숫자만 돌려주던 문제.
-- 원인: 서브쿼리 별칭 `c`가 acx_candles의 종가 컬럼 `c`에 가려져 to_jsonb(c)가 행이 아니라 숫자를 반환
--       → 개발자 화면 drawCandles가 v.h/v.l/v.o/v.c를 읽지 못해(NaN) 캔들이 그려지지 않음.
-- 수정: 서브쿼리 별칭을 `k`로 바꿔 `to_jsonb(k)`가 행 전체를 돌려주게 한다.
--       (함수 DECLARE의 x·y·p 같은 변수명과 겹치지 않는 별칭을 써야 한다: x는 PL/pgSQL 변수라 ambiguous).
-- 75번 적용된 운영 DB에는 이 파일을 실행한다. 새 DB는 75(수정본)→76→77→78 순서로 실행하면 된다.
BEGIN;
CREATE OR REPLACE FUNCTION public.acx_admin(p_token text,p_action text,p_data jsonb DEFAULT '{}') RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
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
  IF p_data?'cycle' OR p_data?'open_min' OR p_data?'close_min' OR p_data?'limit_pct' OR p_data?'fee_ppm' OR p_data->>'force_mode'='closed' OR p_data->>'enabled'='false' THEN FOR r IN SELECT id FROM public.acx_orders WHERE state IN ('open','queued') LOOP PERFORM public._acx_cancel(r.id); END LOOP; END IF;
  UPDATE public.acx_market SET enabled=coalesce((p_data->>'enabled')::boolean,enabled),force_mode=coalesce(p_data->>'force_mode',force_mode),cycle=coalesce((p_data->>'cycle')::int,cycle),open_min=coalesce((p_data->>'open_min')::int,open_min),close_min=coalesce((p_data->>'close_min')::int,close_min),tick_minutes=coalesce((p_data->>'tick_minutes')::int,tick_minutes),fee_ppm=coalesce((p_data->>'fee_ppm')::int,fee_ppm),limit_pct=coalesce((p_data->>'limit_pct')::numeric,limit_pct),circuit_pct=coalesce((p_data->>'circuit_pct')::numeric,circuit_pct),circuit_minutes=coalesce((p_data->>'circuit_minutes')::int,circuit_minutes),ai_min=coalesce((p_data->>'ai_min')::int,ai_min),ai_max=coalesce((p_data->>'ai_max')::int,ai_max),mm_size=coalesce((p_data->>'mm_size')::int,mm_size),dividend_days=coalesce((p_data->>'dividend_days')::int,dividend_days),paused_until=CASE WHEN p_data->>'resume'='true' THEN NULL ELSE paused_until END,last_tick=CASE WHEN p_data?'tick_minutes' THEN -1 ELSE last_tick END WHERE id=1;
 ELSIF p_action='stock' THEN
  IF s.symbol IS NULL THEN RAISE EXCEPTION 'ACX_BAD_SYMBOL'; END IF;
  islisted:=coalesce((p_data->>'listed')::boolean,s.listed);
  IF p_data->>'halted'='true' OR p_data?'price' OR (p_data?'listed' AND NOT islisted) THEN FOR r IN SELECT id FROM public.acx_orders WHERE symbol=sym AND state IN ('open','queued') LOOP PERFORM public._acx_cancel(r.id); END LOOP; END IF;
  IF p_data?'price' THEN p:=(p_data->>'price')::bigint; IF p NOT BETWEEN 1 AND 100000000000 THEN RAISE EXCEPTION 'ACX_BAD_PRICE'; END IF; END IF;
  IF p_data?'perf_weights' THEN IF jsonb_typeof(p_data->'perf_weights')<>'object' OR EXISTS(SELECT 1 FROM jsonb_each_text(p_data->'perf_weights') w WHERE w.key NOT IN ('login_users','login_minutes','bank_users','stock_users','bank_trades','updates','flight','bus','retro','retro_users','shop_sales','shop_buys','shop_users') OR w.value::numeric NOT BETWEEN 0 AND 100) THEN RAISE EXCEPTION 'ACX_BAD_METRIC'; END IF; END IF;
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
  IF p_data->>'metric' NOT IN ('login_users','login_minutes','bank_users','stock_users','bank_trades','updates','flight','bus','retro','retro_users','shop_sales','shop_buys','shop_users') THEN RAISE EXCEPTION 'ACX_BAD_METRIC'; END IF;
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
END $$;
GRANT EXECUTE ON FUNCTION public.acx_admin(text,text,jsonb) TO anon,authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
