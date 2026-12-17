-- 임시 진단 쿼리 (작업 후 삭제)
SELECT jsonb_pretty(jsonb_build_object(
  'now', now(),
  'ext', (SELECT jsonb_agg(extname ORDER BY extname) FROM pg_extension WHERE extname IN ('pg_cron','pg_net','pgcrypto')),
  'cron_jobs', (SELECT coalesce(jsonb_agg(jsonb_build_object('jobid',jobid,'jobname',jobname,'schedule',schedule,'active',active)),'[]') FROM cron.job),
  'cron_runs', (SELECT coalesce(jsonb_agg(to_jsonb(x)),'[]') FROM (SELECT jobid,status,return_message,start_time,end_time FROM cron.job_run_details ORDER BY start_time DESC LIMIT 15) x),
  'vault_names', (SELECT coalesce(jsonb_agg(jsonb_build_object('name',name,'len',length(decrypted_secret))),'[]') FROM vault.decrypted_secrets),
  'stocks', (SELECT coalesce(jsonb_agg(to_jsonb(x) ORDER BY x.symbol),'[]') FROM (SELECT symbol,name,listed,halted,price,prev,anchor,vol,mult,ext_code,ext_price,ext_time,ext_target,ext_mult_eff,ext_pending,ext_dev_pct,ext_rev_at,issued FROM public.acx_stocks) x),
  'candle_counts', (SELECT coalesce(jsonb_agg(to_jsonb(x) ORDER BY x.symbol,x.period),'[]') FROM (SELECT symbol,period,count(*) n,min(bucket) mn,max(bucket) mx FROM public.acx_candles GROUP BY symbol,period) x),
  'ext_log', (SELECT coalesce(jsonb_agg(to_jsonb(x)),'[]') FROM (SELECT * FROM public.acx_external_log ORDER BY observed_at DESC LIMIT 10) x),
  'ext_log_count', (SELECT count(*) FROM public.acx_external_log),
  'market', (SELECT to_jsonb(m) FROM public.acx_market m WHERE id=1),
  'testers', (SELECT coalesce(jsonb_agg(to_jsonb(t)),'[]') FROM public.game_tester_roles t),
  'profiles', (SELECT coalesce(jsonb_agg(jsonb_build_object('id',id,'nickname',nickname,'is_developer',is_developer)),'[]') FROM public.game_profiles WHERE nickname ILIKE '%naru%' OR is_developer IS TRUE),
  'fn_acx_admin_len', (SELECT length(pg_get_functiondef(p.oid)) FROM pg_proc p WHERE p.proname='acx_admin' LIMIT 1),
  'fn_acx_tick_len', (SELECT length(pg_get_functiondef(p.oid)) FROM pg_proc p WHERE p.proname='acx_tick' LIMIT 1)
)) AS probe;
