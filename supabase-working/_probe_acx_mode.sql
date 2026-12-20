select 'profile' as k, coalesce((select jsonb_build_object('id',id,'nickname',nickname,'is_developer',is_developer)::text from public.game_profiles where nickname='naru_test'),'none') as v
union all select 'tester_role', coalesce((select exists(select 1 from public.game_tester_roles t join public.game_profiles p on p.id=t.profile_id where p.nickname='naru_test')::text),'none')
union all select 'bank', coalesce((select balance::text from public.game_bank_accounts a join public.game_profiles p on p.id=a.profile_id where p.nickname='naru_test'),'none')
union all select 'stocks', coalesce((select jsonb_agg(jsonb_build_object('symbol',symbol,'price',price,'listed',listed,'halted',halted) order by symbol)::text from public.acx_stocks),'none')
union all select 'market', coalesce((select (to_jsonb(m)-'index_divisor')::text from public.acx_market m where id=1),'none')
union all select 'holdings', coalesce((select string_agg(h.symbol||'='||h.qty::text||'/'||h.cost::text,', ') from public.acx_holdings h join public.game_profiles p on p.id=h.actor where p.nickname='naru_test'),'none');
