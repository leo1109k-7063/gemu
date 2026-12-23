-- 99 / ACX 상장폐지(delist) '사전 1시간 공지' 요건만 제거.
-- 은우 요청 "상폐 그냥 맘대로 할 수 있게 해" → 사용자 정정 "2번만 없애".
--   · 유지 1: 거래정지(s.halted) 상태에서만 상장폐지 가능 — 아니면 ACX_DELIST_HALT_REQUIRED
--            (기존에는 공지 요건과 묶여 ACX_DELIST_NOTICE_REQUIRED 하나였음)
--   · 제거 2: acx_event_runs에 제목이 '%상장폐지%'이고 1시간 전에 시작된 공지 이벤트가
--            있어야 한다는 NOT EXISTS(...) 조건을 삭제
--   · 유지 3: 발행사 준비금이 청산 총액보다 부족하면 자동 보충 없이 ACX_NO_FUNDS
--   · 유지  : p IS NULL OR p<0 이면 ACX_BAD_PRICE, p=0 무상 상폐 허용,
--            미체결 주문 취소·보유자 청산 지급·realized 갱신·listed=false/halted=true/clearing_price=p·
--            index_divisor 재조정·acx_audit 기록은 기존 그대로.
-- 선행: 75·79·83·89·91. 운영 Supabase(idzbckhztsdnzablelaf)의 현재
--       pg_get_functiondef('public.acx_admin(text,text,jsonb)'::regprocedure) 본문을 그대로 읽어
--       delist 분기의 조건 문자열 한 곳만 정확히 치환한다(나머지 본문·91번 카지노·경마 지표 로직 무변경).
-- 재실행 안전: 이미 새 분기면 아무것도 바꾸지 않는다.
BEGIN;
SELECT pg_advisory_xact_lock(691210,1);
DO $do$
DECLARE
  d text;
  oldc text;
  newc text;
  n int;
BEGIN
  IF to_regprocedure('public.acx_admin(text,text,jsonb)') IS NULL THEN RAISE EXCEPTION '75번 ACX SQL 먼저 실행'; END IF;
  d := pg_get_functiondef('public.acx_admin(text,text,jsonb)'::regprocedure);
  oldc := $q$p:=(p_data->>'price')::bigint; IF p IS NULL OR p<0 OR NOT s.halted OR NOT EXISTS(SELECT 1 FROM public.acx_event_runs WHERE sym=ANY(targets) AND title LIKE '%상장폐지%' AND started<clock_timestamp()-interval '1 hour') THEN RAISE EXCEPTION 'ACX_DELIST_NOTICE_REQUIRED'; END IF;$q$;
  newc := $q$p:=(p_data->>'price')::bigint; IF p IS NULL OR p<0 THEN RAISE EXCEPTION 'ACX_BAD_PRICE'; END IF; IF NOT s.halted THEN RAISE EXCEPTION 'ACX_DELIST_HALT_REQUIRED'; END IF;$q$;
  IF position(oldc in d) > 0 THEN
    n := (length(d)-length(replace(d, oldc, '')))/length(oldc);
    IF n <> 1 THEN RAISE EXCEPTION '99: delist 분기 원문이 %회 발견됨(정확히 1회여야 함)', n; END IF;
    d := replace(d, oldc, newc);
    EXECUTE d;
  ELSIF position(newc in d) = 0 THEN
    RAISE EXCEPTION '99: acx_admin delist 분기 원문을 찾지 못했습니다 (운영 본문 변경 확인 필요)';
  END IF;
  d := pg_get_functiondef('public.acx_admin(text,text,jsonb)'::regprocedure);
  IF position('ACX_DELIST_HALT_REQUIRED' in d) = 0 OR position('acx_event_runs' in d) > 0 THEN
    RAISE EXCEPTION '99: 치환 후 검증 실패';
  END IF;
END $do$;
REVOKE ALL ON FUNCTION public.acx_admin(text,text,jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.acx_admin(text,text,jsonb) TO anon, authenticated;
NOTIFY pgrst, 'reload schema';
COMMIT;

-- 검증(읽기 전용): 바뀐 delist 분기·권한·91번 카지노·경마 지표 보존·현재 상장 종목.
SELECT jsonb_pretty(jsonb_build_object(
 'delist_clause', substring(pg_get_functiondef('public.acx_admin(text,text,jsonb)'::regprocedure) from position('p:=(p_data->>''price'')::bigint; IF p IS NULL' in pg_get_functiondef('public.acx_admin(text,text,jsonb)'::regprocedure)) for 240),
 'notice_condition_gone', position('acx_event_runs' in pg_get_functiondef('public.acx_admin(text,text,jsonb)'::regprocedure)) = 0,
 'anon_exec', has_function_privilege('anon','public.acx_admin(text,text,jsonb)','EXECUTE'),
 'authenticated_exec', has_function_privilege('authenticated','public.acx_admin(text,text,jsonb)','EXECUTE'),
 'casino_horse_metrics_preserved', position('''casino'',''casino_users'',''horse'',''horse_users''' in pg_get_functiondef('public.acx_admin(text,text,jsonb)'::regprocedure)) > 0
   AND position('''casino'',''casino_users'',''horse'',''horse_users''' in pg_get_functiondef('public._acx_collect(date)'::regprocedure)) > 0,
 'listed', (SELECT jsonb_agg(jsonb_build_object('symbol',symbol,'listed',listed,'halted',halted) ORDER BY symbol) FROM public.acx_stocks WHERE listed)
)) AS verify;
