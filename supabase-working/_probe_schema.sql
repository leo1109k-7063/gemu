-- 임시 진단용: 운영 gemu 스키마/데이터 현황 확인. 실행 후 결과만 읽는다.
select 'version' as k, version() as v
union all select 'public_tables', string_agg(table_name, ', ' order by table_name) from information_schema.tables where table_schema='public' and table_name ~ '^(game_|arcade|coin|casino|acx)'
union all select 'profiles', (select count(*)::text||' rows, coins sum '||coalesce(sum(coins),0)::text||', max '||coalesce(max(coins),0)::text from public.game_profiles)
union all select 'bank_accounts_cols', (select string_agg(column_name||':'||data_type||':'||is_nullable, ', ' order by ordinal_position) from information_schema.columns where table_schema='public' and table_name='game_bank_accounts')
union all select 'bank_accounts', (select count(*)::text||' rows, balance sum '||coalesce(sum(balance),0)::text||', loan sum '||coalesce(sum(loan_debt),0)::text from public.game_bank_accounts)
union all select 'bank_ledger', (select count(*)::text||' rows' from public.game_bank_ledger)
union all select 'bank_loan_ledger', (select count(*)::text||' rows' from public.game_bank_loan_ledger)
union all select 'bank_rates', (select count(*)::text||' rows, latest '||coalesce(max(effective_on)::text,'-') from public.game_bank_rate_history)
union all select 'coin_transactions', (select count(*)::text||' rows' from public.coin_transactions)
union all select 'bank_constraints', (select string_agg(conname||'='||pg_get_constraintdef(oid), ' | ' order by conname) from pg_constraint where contype='c' and conrelid in ('public.game_bank_accounts'::regclass,'public.game_bank_loan_ledger'::regclass,'public.game_bank_ledger'::regclass))
union all select 'bank_functions', (select string_agg(p.proname||'('||pg_get_function_identity_arguments(p.oid)||')', ' | ' order by p.proname) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname like '%gemu_bank%')
union all select 'silver_exists', (select to_regclass('public.acx_silver_migration')::text||' / '||to_regclass('public.acx_stocks')::text||' / '||to_regclass('public.acx_cash_fraction')::text)
union all select 'casino_tables', (select string_agg(table_name||'('||(xpath('/row/c/text()', query_to_xml('select count(*) c from public.'||quote_ident(table_name), false, true, '')))[1]::text||')', ', ' order by table_name) from information_schema.tables where table_schema='public' and table_name like 'casino%')
union all select 'casino_cols', (select string_agg(table_name||'.'||column_name||':'||data_type, ', ' order by table_name, ordinal_position) from information_schema.columns where table_schema='public' and table_name like 'casino%')
union all select 'arcade_tables', (select string_agg(table_name, ', ' order by table_name) from information_schema.tables where table_schema='public' and table_name like 'arcade%')
union all select 'cron_ext', (select coalesce(string_agg(name||':'||default_version, ', ' order by name),'none') from pg_available_extensions where name in ('pg_cron','pg_net','http'))
union all select 'installed_ext', (select string_agg(extname, ', ' order by extname) from pg_extension)
union all select 'cron_schema', (select coalesce(to_regclass('cron.job')::text,'cron.job 없음'))
union all select 'vault_schema', (select coalesce(to_regclass('vault.secrets')::text,'vault.secrets 없음'))
union all select 'rls_policies', (select count(*)::text||' policies on public' from pg_policies where schemaname='public')
union all select 'profiles_cols', (select string_agg(column_name, ', ' order by ordinal_position) from information_schema.columns where table_schema='public' and table_name='game_profiles')
union all select 'edge_functions', (select coalesce(string_agg(slug, ', ' order by slug),'none') from (select 1) x, lateral (select null::text slug limit 0) y);
