-- 라이브 검증 종료: 테스트 계정(naru_test) 권한을 원래대로 되돌리고, 검증 중 상장한 ACBK를 다시 미상장으로 되돌린 뒤 최종 상태를 확인한다.
update public.game_profiles set is_developer=false where nickname='naru_test';
delete from public.game_tester_roles where profile_id=(select id from public.game_profiles where nickname='naru_test');
update public.acx_stocks set listed=false, halted=false where symbol='ACBK';
select 'profile' as chk, nickname||' dev='||is_developer::text||' tester='||(select count(*) from public.game_tester_roles t where t.profile_id=p.id)::text as v from public.game_profiles p where nickname='naru_test'
union all select 'silver_migration', (select done_at::text from public.acx_silver_migration limit 1)
union all select 'coins_sum', (select coalesce(sum(coins),0)::text from public.game_profiles)
union all select 'bank_balance_sum', (select coalesce(sum(balance),0)::text from public.game_bank_accounts)
union all select 'cash_fraction', (select coalesce(sum(silver),0)::text from public.acx_cash_fraction)
union all select 'chips_sum', (select coalesce(sum(chips),0)::text from public.game_casino_wallets)
union all select 'coin_txn_rows', (select count(*)::text from public.coin_transactions)
union all select 'ledger_rows', (select count(*)::text from public.game_bank_ledger)
union all select 'acx_stocks', (select count(*)::text||'종 / 상장 '||count(*) filter(where listed)::text from public.acx_stocks)
union all select 'acx_candles', (select count(*)::text||'행 / 1분봉 '||count(*) filter(where period=1)::text||' / 종목 '||count(distinct symbol)::text from public.acx_candles)
union all select 'candles_by_symbol', (select string_agg(symbol||':'||c1::text,', ' order by symbol) from (select symbol,count(*) filter(where period=1) c1 from public.acx_candles group by symbol) q)
union all select 'cron', (select coalesce(string_agg(jobname||':'||schedule||':'||active::text,', ' order by jobid),'없음') from cron.job)
union all select 'cron_status', (select coalesce(string_agg(status||'x'||n::text,', ' order by status),'없음') from (select status,count(*) n from cron.job_run_details where start_time>now()-interval '1 hour' group by status) q)
union all select 'cron_last', (select coalesce(string_agg(jobname||':'||status||':'||to_char(start_time AT TIME ZONE 'Asia/Seoul','HH24:MI')||coalesce(' '||left(return_message,40),''),' | ' order by start_time desc),'없음') from (select j.jobname,r.status,r.return_message,r.start_time from cron.job_run_details r join cron.job j on j.jobid=r.jobid order by r.start_time desc limit 3) q)
union all select 'tick_test', (select public.acx_tick()::text);
