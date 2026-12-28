-- 107 / ACX 강산관광공사(KSTC) 실적 지표에 카지노 순수익(casino_profit = 플레이어가 잃은 돈) 추가.
-- 은우 요청 "그린 센터 주가는 3개의 수치를 합산하여 적용. 이용자, 참가, 플레이어가 잃은(카지노에서 벌어들인) 돈"
--           + "지금 관광공사 실적에 플레이어가 잃은 돈 항목 추가".
-- 선행: 91번 적용된 운영 DB. 운영 DB의 현재 _acx_collect·acx_admin 정의를 그대로 읽어(pg_get_functiondef)
--       필요한 문자열만 치환하므로 91번 이후 다른 변경(99번 상장폐지 조건 등)도 그대로 보존된다. 재실행 안전.
--
-- 1) _acx_collect(p_day): 기존 17개 지표 집계식은 그대로 두고 'casino_profit' 하나만 추가한다.
--    · 지표 목록에 'casino_profit' 추가(모든 지표 집계식은 무변경)
--    · CASE 'casino_profit': 그날(KST, created_at>=a AND <b) 카지노 일반 게임(game_casino_tickets, game<>'horse') 중
--      정산 완료(settled_at IS NOT NULL) 티켓의 stake - payout 합계 = 플레이어가 잃은 칩(카지노 순수익).
--      acx_metrics.value>=0 제약에 맞춰 greatest(0, coalesce(sum(stake-payout),0)).
-- 2) acx_admin: perf_weights 허용 키와 'metric' 직접 입력 허용 지표 목록에 'casino_profit' 추가(치환으로 두 곳 모두).
-- 3) 강산관광공사(KSTC)만 perf_weights를 {"casino":20,"casino_users":20,"casino_profit":20,"horse":25,"horse_users":15}로
--    갱신(카지노 60%를 3개 지표에 균등 20%씩, 경마 40% 유지)하고 perf_day=NULL로 두어 다음 틱에서 새 가중치로
--    perf_effect가 다시 계산되게 한다. acx_audit에 기록 1건 추가(중복 방지).
--    가격·보유수량·발행주식수·다른 종목은 건드리지 않는다.
BEGIN;
SELECT pg_advisory_xact_lock(691210,1);
DO $$ BEGIN
 IF to_regclass('public.acx_stocks') IS NULL OR to_regclass('public.acx_metrics') IS NULL THEN RAISE EXCEPTION '75번 ACX SQL 먼저 실행'; END IF;
 IF to_regclass('public.game_casino_tickets') IS NULL THEN RAISE EXCEPTION '73번 카지노 SQL 먼저 실행'; END IF;
END $$;

/* 1) _acx_collect 교체 — 기존 17개 지표 보존 + casino_profit 추가 */
DO $$ DECLARE d text; BEGIN
 d:=pg_get_functiondef('public._acx_collect(date)'::regprocedure);
 IF position('casino_profit' in d)>0 THEN RETURN; END IF;
 d:=replace(d, chr(13)||chr(10), chr(10));  /* 운영 DB 정의의 CRLF 줄바꿈을 LF로 정규화(치환 앵커 일치용) */
 d:=replace(d, '''shop_users'',''casino'',''casino_users'',''horse'',''horse_users''', '''shop_users'',''casino'',''casino_users'',''casino_profit'',''horse'',''horse_users''');
 d:=replace(d, 'END IF;'||chr(10)||' WHEN ''horse'' THEN', 'END IF;'||chr(10)||' WHEN ''casino_profit'' THEN IF to_regclass(''public.game_casino_tickets'') IS NOT NULL THEN SELECT greatest(0,coalesce(sum(stake-payout),0)) INTO v FROM public.game_casino_tickets WHERE created_at>=a AND created_at<b AND game<>''horse'' AND settled_at IS NOT NULL; END IF;'||chr(10)||' WHEN ''horse'' THEN');
 IF position('''casino_profit''' in d)=0 OR position('WHEN ''casino_profit'' THEN' in d)=0 THEN RAISE EXCEPTION '107: _acx_collect 패치 실패(운영 정의 확인 필요)'; END IF;
 EXECUTE d;
END $$;

/* 2) acx_admin 교체 — perf_weights·metric 허용 목록에 casino_profit 추가 */
DO $$ DECLARE d text; BEGIN
 d:=pg_get_functiondef('public.acx_admin(text,text,jsonb)'::regprocedure);
 IF position('casino_profit' in d)>0 THEN RETURN; END IF;
 d:=replace(d, '''shop_users'',''casino'',''casino_users'',''horse'',''horse_users''', '''shop_users'',''casino'',''casino_users'',''casino_profit'',''horse'',''horse_users''');
 IF position('''casino_profit''' in d)=0 THEN RAISE EXCEPTION '107: acx_admin 패치 실패(운영 정의 확인 필요)'; END IF;
 EXECUTE d;
END $$;

/* 3) 강산관광공사(KSTC) 실적 가중치 갱신 + 감사 기록(1회) */
DO $$
DECLARE w jsonb := '{"casino":20,"casino_users":20,"casino_profit":20,"horse":25,"horse_users":15}'::jsonb;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.acx_stocks WHERE symbol='KSTC') THEN RAISE EXCEPTION 'KSTC 종목 없음(91번 먼저 실행)'; END IF;
 UPDATE public.acx_stocks SET perf_weights=w, perf_day=NULL WHERE symbol='KSTC';
 IF NOT EXISTS(SELECT 1 FROM public.acx_audit WHERE action='stock' AND data->>'note'='107_acx_kstc_casino_profit_I.sql') THEN
  INSERT INTO public.acx_audit(actor,action,data) VALUES(NULL,'stock',
   jsonb_build_object('symbol','KSTC','name','강산관광공사','perf_weights',w,'perf_day',NULL,'note','107_acx_kstc_casino_profit_I.sql'));
 END IF;
END $$;

NOTIFY pgrst,'reload schema';
COMMIT;

-- 검증: KSTC 상태 + 최근 지표(새 casino_profit 포함) + 감사 기록 + 함수 반영 여부.
SELECT jsonb_pretty(jsonb_build_object(
 'kstc', (SELECT jsonb_build_object('symbol',symbol,'name',name,'price',price,'prev',prev,'issued',issued,'listed',listed,'halted',halted,'perf_weights',perf_weights,'perf_pct',perf_pct,'zero_pct',zero_pct,'perf_cap',perf_cap,'perf_effect',perf_effect,'perf_day',perf_day) FROM public.acx_stocks WHERE symbol='KSTC'),
 'metrics_recent', (SELECT jsonb_agg(jsonb_build_object('day',day,'metric',metric,'value',value,'manual',manual) ORDER BY day, metric) FROM (SELECT * FROM public.acx_metrics WHERE metric IN ('casino','casino_users','casino_profit','horse','horse_users') AND day >= (CURRENT_DATE - 8) ORDER BY day, metric LIMIT 80) m),
 'audit_latest', (SELECT jsonb_agg(jsonb_build_object('id',id,'action',action,'data',data,'at',created_at) ORDER BY id DESC) FROM (SELECT * FROM public.acx_audit ORDER BY id DESC LIMIT 3) z),
 'fn_flags', (SELECT jsonb_build_object(
   'collect_has_casino_profit', position('casino_profit' in pg_get_functiondef('public._acx_collect(date)'::regprocedure)) > 0,
   'admin_casino_profit_mentions', (SELECT count(*) FROM regexp_matches(pg_get_functiondef('public.acx_admin(text,text,jsonb)'::regprocedure), 'casino_profit', 'g')),
   'collect_metric_cases', (SELECT count(*) FROM regexp_matches(pg_get_functiondef('public._acx_collect(date)'::regprocedure), 'WHEN ''', 'g'))))
)) AS verify;
