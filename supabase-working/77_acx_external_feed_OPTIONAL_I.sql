-- 77 / 선택 실행: 외부 시세(네이버 금융) Edge Function acx-feed 배포와 Vault 비밀 등록을 마친 경우에만 사용.
-- Vault secrets 이름: acx_feed_url (전체 https URL), acx_feed_secret (함수 환경변수 ACX_FEED_SECRET와 같은 랜덤 값).
-- 실제 값은 대시보드 Vault에서 등록한다. GitHub에는 올리지 않는다.
-- 배포하지 않아도 75번 acx_tick만으로 미상장 종목의 시세·캔들은 계속 쌓인다.
CREATE EXTENSION IF NOT EXISTS pg_net;
DO $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM vault.decrypted_secrets WHERE name='acx_feed_url') OR NOT EXISTS(SELECT 1 FROM vault.decrypted_secrets WHERE name='acx_feed_secret') THEN RAISE EXCEPTION 'Vault에 acx_feed_url / acx_feed_secret 먼저 등록'; END IF;
 IF NOT EXISTS(SELECT 1 FROM cron.job WHERE jobname='acx-external-feed') THEN
  PERFORM cron.schedule('acx-external-feed','*/5 * * * *', $job$
   SELECT net.http_post(url := (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name='acx_feed_url' LIMIT 1),headers:=jsonb_build_object('Content-Type','application/json','x-acx-feed-secret',(SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name='acx_feed_secret' LIMIT 1)),body:='{}'::jsonb,timeout_milliseconds:=25000);
  $job$);
 END IF;
END $$;
-- 중단: SELECT cron.unschedule('acx-external-feed');
