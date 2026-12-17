-- 76 / ACX 자동 시장 운영. 75 적용 후 실행. Supabase pg_cron 필요(무료 플랜 지원).
-- 미상장 종목의 시세·캔들도 이 1분 크론이 계속 쌓는다.
CREATE EXTENSION IF NOT EXISTS pg_cron;
DO $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM cron.job WHERE jobname='acx-market-tick') THEN
  PERFORM cron.schedule('acx-market-tick','* * * * *','SELECT public.acx_tick();');
 END IF;
END $$;
-- 확인: SELECT jobid,jobname,schedule,active FROM cron.job WHERE jobname='acx-market-tick';
-- 중단: SELECT cron.unschedule('acx-market-tick');
