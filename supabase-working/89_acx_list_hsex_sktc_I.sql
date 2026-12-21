-- 89 / ACX 신규 상장: 육망성전자(HSEX) · 선경기술(SKTC) 상장 처리.
-- 배경: 은우 요청 "육망성전자랑 선경기술 상장하고 주식 개장 처럼 홈에서 육망성전자&선경기술 신규 상장 광고".
-- 선행: 75·79·83번 적용된 운영 DB. 재실행 안전(이미 상장된 종목은 건드리지 않음).
--
-- 동작(개발자 센터 acx_admin 'stock'의 listed 토글과 같은 효과를 SQL로 적용):
--  1) HSEX·SKTC가 아직 미상장(listed=false)일 때만 listed=true, halted=false, prev=price로 바꾼다.
--     → 신규 상장 첫 세션의 등락률이 0%에서 시작하도록 직전가(prev)를 현재가(price)로 맞춘다.
--  2) 상장으로 시가총액이 늘어난 만큼 지수 기준(index_divisor)을 다시 맞춰 지수(ACPI)가 튀지 않게 한다.
--     old_index = 지금 지수 → new_divisor = (상장 종목 시가총액 합) / old_index.
--  3) 나머지 종목(ACBK 등 기존 상장 종목과 미상장 종목 전부)의 상장·정지·가격·발행주식수·배당·외부시세 필드는 그대로 둔다.
--  4) acx_audit에 HSEX·SKTC 상장 기록을 남긴다(actor NULL = SQL 직접 실행).
--  5) 이미 상장된 뒤 다시 실행하면 아무것도 바꾸지 않는다(멱등). halted만 true인 경우 halted=false만 되돌린다.
BEGIN;
SELECT pg_advisory_xact_lock(691210,1);
DO $$
DECLARE oldindex numeric; n int := 0;
BEGIN
 IF to_regclass('public.acx_stocks') IS NULL OR to_regclass('public.acx_market') IS NULL THEN
  RAISE EXCEPTION '75번 ACX SQL 먼저 실행';
 END IF;
 IF NOT EXISTS(SELECT 1 FROM public.acx_stocks WHERE symbol='HSEX') OR NOT EXISTS(SELECT 1 FROM public.acx_stocks WHERE symbol='SKTC') THEN
  RAISE EXCEPTION 'HSEX/SKTC 종목이 없습니다 — 75번 시드 확인';
 END IF;
 -- 1) 미상장 상태인 HSEX·SKTC만 상장한다.
 IF EXISTS(SELECT 1 FROM public.acx_stocks WHERE symbol IN ('HSEX','SKTC') AND NOT listed) THEN
  oldindex := public._acx_index_value();
  UPDATE public.acx_stocks
     SET listed=true, halted=false, prev=price
   WHERE symbol IN ('HSEX','SKTC') AND NOT listed;
  GET DIAGNOSTICS n = ROW_COUNT;
  -- 2) 지수 기준 재조정(상장 종목이 하나도 없는 경우는 제외).
  IF n > 0 THEN
   UPDATE public.acx_market
      SET index_divisor=greatest(.000001,
            coalesce((SELECT sum(price::numeric*issued) FROM public.acx_stocks WHERE listed),0)
            / greatest(oldindex,1))
    WHERE id=1 AND oldindex IS NOT NULL AND oldindex > 0;
  END IF;
 END IF;
 -- 이미 상장된 HSEX·SKTC가 정지 상태면 정지만 해제.
 UPDATE public.acx_stocks SET halted=false WHERE symbol IN ('HSEX','SKTC') AND listed AND halted;
 -- 4) 감사 기록.
 IF n > 0 THEN
  INSERT INTO public.acx_audit(actor,action,data) VALUES
   (NULL,'stock',jsonb_build_object('symbol','HSEX','listed',true,'note','89_acx_list_hsex_sktc_I.sql')),
   (NULL,'stock',jsonb_build_object('symbol','SKTC','listed',true,'note','89_acx_list_hsex_sktc_I.sql'));
 END IF;
END $$;
NOTIFY pgrst,'reload schema';
COMMIT;

-- 검증: HSEX·SKTC 상장 상태 + 기존 종목 보존 + 지수 기준 확인.
SELECT jsonb_pretty(jsonb_build_object(
 'listed', (SELECT jsonb_agg(jsonb_build_object('symbol',symbol,'name',name,'sector',sector,'listed',listed,'halted',halted,'price',price,'prev',prev,'issued',issued,'div_pct',div_pct,'ext_code',ext_code,'ext_price',ext_price,'ext_source',ext_source,'ipo_left',ipo_left) ORDER BY symbol)
            FROM public.acx_stocks WHERE symbol IN ('HSEX','SKTC','ACBK')),
 'unlisted_others', (SELECT jsonb_agg(jsonb_build_object('symbol',symbol,'listed',listed,'halted',halted,'price',price,'prev',prev) ORDER BY symbol)
            FROM public.acx_stocks WHERE symbol NOT IN ('HSEX','SKTC','ACBK')),
 'market', (SELECT jsonb_build_object('enabled',enabled,'force_mode',force_mode,'trade_mode',trade_mode,'index_divisor',index_divisor,'index_prev',index_prev) FROM public.acx_market WHERE id=1),
 'index_now', round(public._acx_index_value(),3),
 'listed_count', (SELECT count(*) FROM public.acx_stocks WHERE listed)
)) AS verify;
