-- 임시: 라이브 검증 원복 — naru_test 권한 회수, trade_mode market, DOOR 미상장, index_divisor 원복
DO $$ BEGIN
 UPDATE public.acx_market SET trade_mode='market', index_divisor=448050 WHERE id=1;
 UPDATE public.acx_stocks SET listed=false WHERE symbol='DOOR';
 UPDATE public.game_profiles SET is_developer=false WHERE nickname='naru_test';
 DELETE FROM public.game_tester_roles WHERE profile_id=(SELECT id FROM public.game_profiles WHERE nickname='naru_test');
END $$;
SELECT 'market' AS k, jsonb_build_object('trade_mode',trade_mode,'enabled',enabled,'force_mode',force_mode,'index_divisor',index_divisor,'index_prev',index_prev,'cycle',cycle,'open_min',open_min,'close_min',close_min,'fee_ppm',fee_ppm,'paused_until',paused_until)::text AS v FROM public.acx_market WHERE id=1
UNION ALL SELECT 'stocks_listed', (SELECT string_agg(symbol||'='||listed::text,', ' ORDER BY symbol) FROM public.acx_stocks)
UNION ALL SELECT 'naru_test', (SELECT jsonb_build_object('is_developer',is_developer,'tester',EXISTS(SELECT 1 FROM public.game_tester_roles t WHERE t.profile_id=p.id),'bank_balance',(SELECT balance FROM public.game_bank_accounts a WHERE a.profile_id=p.id))::text FROM public.game_profiles p WHERE nickname='naru_test')
UNION ALL SELECT 'testers', (SELECT string_agg(p.nickname,', ' ORDER BY p.nickname) FROM public.game_tester_roles t JOIN public.game_profiles p ON p.id=t.profile_id)
UNION ALL SELECT 'developers', (SELECT string_agg(nickname,', ' ORDER BY nickname) FROM public.game_profiles WHERE is_developer);
