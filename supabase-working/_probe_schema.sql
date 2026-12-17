-- 임시 진단 2: 크론/확장/카지노 지갑/권한 확인
select 'cron_ext' as k, (select coalesce(string_agg(name||':'||default_version, ', ' order by name),'none') from pg_available_extensions where name in ('pg_cron','pg_net','http')) as v
union all select 'installed_ext', (select string_agg(extname, ', ' order by extname) from pg_extension)
union all select 'cron_schema', (select coalesce(to_regclass('cron.job')::text,'none'))
union all select 'vault_schema', (select coalesce(to_regclass('vault.secrets')::text,'none'))
union all select 'casino_wallet_cols', (select string_agg(column_name||':'||data_type, ', ' order by ordinal_position) from information_schema.columns where table_schema='public' and table_name='game_casino_wallets')
union all select 'casino_wallets', (select count(*)::text||' rows, '||coalesce(sum(chips),0)::text||' chips' from public.game_casino_wallets)
union all select 'casino_ledger', (select count(*)::text||' rows' from public.game_casino_ledger)
union all select 'casino_tickets', (select count(*)::text||' rows' from public.game_casino_tickets)
union all select 'avatar_owned', (select count(*)::text||' rows' from public.game_avatar_owned)
union all select 'profiles_cols', (select string_agg(column_name, ', ' order by ordinal_position) from information_schema.columns where table_schema='public' and table_name='game_profiles')
union all select 'roles', (select count(*) FILTER (WHERE is_developer)::text||' dev, '||count(*) FILTER (WHERE is_tester)::text||' tester, '||count(*)::text||' total' from public.game_profiles)
union all select 'functions_acx', (select coalesce(string_agg(p.proname, ', ' order by p.proname),'none') from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname like 'acx%')
union all select 'grants_anon', (select count(*)::text from information_schema.role_routine_grants where grantee='anon' and routine_schema='public')
union all select 'tables_rls', (select count(*)::text||' of '||(select count(*)::text from information_schema.tables where table_schema='public' and table_type='BASE TABLE')||' tables with RLS' from pg_tables where schemaname='public' and rowsecurity)
union all select 'db_size', pg_size_pretty(pg_database_size(current_database()));
