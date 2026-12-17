-- 임시: acx_admin('candles')의 to_jsonb(c) 별칭 충돌 확인
SELECT jsonb_pretty(jsonb_build_object(
  'bad', (SELECT to_jsonb(c) FROM (SELECT * FROM public.acx_candles LIMIT 1) c),
  'good', (SELECT to_jsonb(x) FROM (SELECT * FROM public.acx_candles LIMIT 1) x)
)) AS t;
