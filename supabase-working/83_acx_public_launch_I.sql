-- 83 / ACX 주식시장 전체 배포 — 테스터 전용 게이트 해제(모든 로그인·은행 인증 회원 이용 가능).
-- 선행: 75~79 적용된 운영 DB. 재실행 안전.
--  - _acx_stock_access(uuid): 테스터(game_tester_roles)·개발자(is_developer) 조건을 제거한다.
--    각 공개 RPC(acx_view·acx_order·acx_cancel·acx_watch_set·acx_activity_ping)는 진입부에서
--    _gemu_bank_user(p_token)로 은행 토큰을 검증한 뒤 이 함수 하나로 게이트를 검사하므로,
--    이 함수 교체만으로 공개 RPC 5종이 모두 일반 회원에게 열린다(ACX_TESTER_ONLY는 더 이상 발생하지 않음).
--  - 개발자 전용 관리 함수(acx_admin·_acx_admin_check)는 건드리지 않는다 — ACX_DEV_ONLY 유지.
--  - 상장 종목이 하나도 없을 때에만 시드 8종을 기본 상장(listed=true)하고 지수 기준(index_divisor)을 맞춘다.
--    이미 상장(listed=true)된 종목이 있으면 상장 상태·거래 방식(trade_mode)·시세는 그대로 유지한다.
BEGIN;
SELECT pg_advisory_xact_lock(691210,1);
DO $$ BEGIN
 IF to_regclass('public.acx_market') IS NULL OR to_regclass('public.acx_stocks') IS NULL THEN RAISE EXCEPTION '75번 ACX SQL 먼저 실행'; END IF;
 IF to_regclass('public.game_profiles') IS NULL THEN RAISE EXCEPTION 'game_profiles 테이블이 없습니다'; END IF;
END $$;

-- 1) 공개 게이트: 로그인(은행 토큰)으로 확인된 게임 계정이면 누구나 이용. 내부 함수 실행 권한은 회수 유지.
CREATE OR REPLACE FUNCTION public._acx_stock_access(p_id uuid) RETURNS void LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,public AS $$
BEGIN
 IF p_id IS NULL OR NOT EXISTS(SELECT 1 FROM public.game_profiles g WHERE g.id=p_id) THEN RAISE EXCEPTION 'ACX_AUTH'; END IF;
END $$;
REVOKE ALL ON FUNCTION public._acx_stock_access(uuid) FROM PUBLIC,anon,authenticated;

-- 2) 상장 종목이 하나도 없을 때만 시드 8종을 기본 상장한다(전체 배포 직후 빈 화면 방지).
DO $$ DECLARE n int; BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.acx_stocks WHERE listed) THEN
  UPDATE public.acx_stocks SET listed=true, halted=false
   WHERE symbol IN ('HSEX','SKTC','CLHD','ADLT','ACBK','DWRT','DOOR','OWRT');
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n>0 THEN
   UPDATE public.acx_market
      SET index_divisor=greatest(.000001,(SELECT sum(price::numeric*issued) FROM public.acx_stocks WHERE listed)/greatest(index_prev,1))
    WHERE id=1;
  END IF;
 END IF;
END $$;

-- 3) 공개 RPC 실행 권한 재확인(75번과 동일). acx_admin은 개발자 전용 게이트 그대로.
GRANT EXECUTE ON FUNCTION public.acx_view(text,text,int),public.acx_order(text,text,text,text,bigint,bigint,uuid),public.acx_cancel(text,bigint),public.acx_watch_set(text,text,boolean),public.acx_activity_ping(text,text),public.acx_admin(text,text,jsonb) TO anon,authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
