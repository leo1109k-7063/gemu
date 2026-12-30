-- 113 / 아케이드 랭킹 '주식왕'(주간·월간 ACX 수익률) (2026-12-30)
-- 은우 요청: "그리고 랭킹에 주식왕 넣어서 주간/월간 수익률이 큰 순서로 배치"
-- 기존 get_arcade_rank_20261209(59·64)와 기존 테이블·기능은 변경하지 않고 새 RPC만 추가합니다. 재실행 안전.
--
-- [수익률 산식 — 실제 원장(acx_trades·acx_holdings·acx_stocks·acx_candles·acx_dividends)만 사용]
--  · 대상: acx_actors.kind='human' 이면서 password_hash가 있는 실제 game_profiles 계정만(AI·시장조성자·발행사·삭제 계정 제외).
--  · 기간(한국 시간 KST): 주간 = 이번 주 월요일 00:00 ~ 지금 / 월간 = 이번 달 1일 00:00 ~ 지금.
--  · 현재 평가자산(V_end) = Σ 현재 보유수량(acx_holdings.qty) × 현재가(acx_stocks.price)
--  · 기간 시작 평가자산(V_start) = Σ (현재 보유수량 − 기간 중 순매수수량) × 기간 시작 시점 가격
--      기간 시작 가격 = 기간 시작 시각 이전의 가장 최근 acx_candles(1분봉 → 5분 → 60분 → 1440분 → 10080분) 종가
--  · 기간 중 매수금액(B) = Σ(체결가×수량 + 매수수수료) (acx_trades.buyer=계정, 기간 내)
--  · 기간 중 매도대금(S) = Σ(체결가×수량 − 매도수수료) (acx_trades.seller=계정, 기간 내)
--  · 기간 중 배당(D) = Σ acx_dividends.paid (기간 내 지급분)
--  · 수익금(실버) = V_end + S + D − V_start − B
--  · 기준원금 = V_start + B (이번 기간에 주식에 넣어 둔 원금)
--  · 수익률(%) = 수익금 ÷ 기준원금 × 100 (기준원금 0 이면 순위 제외 — 기간 중 보유·매수 이력이 없는 계정)
--  · 동점: 수익률 → 수익금 → 낮은 계정 번호 → id 순.
--  · 참고: 주식분할·상장폐지처럼 거래 없이 보유수량이 바뀌는 기업행동은 acx_trades만으로 시작 수량을
--    역산하므로 반영되지 않습니다(현재 운영 DB에는 해당 기간 기업행동 없음 — 적용 전 확인).
BEGIN;
DO $check$
BEGIN
  IF to_regprocedure('public._gemu_bank_user(text)') IS NULL
     OR to_regprocedure('public.get_game_shop(uuid)') IS NULL
     OR to_regclass('public.acx_trades') IS NULL
     OR to_regclass('public.acx_holdings') IS NULL
     OR to_regclass('public.acx_stocks') IS NULL
     OR to_regclass('public.acx_candles') IS NULL
     OR to_regclass('public.acx_dividends') IS NULL
     OR to_regclass('public.acx_actors') IS NULL THEN
    RAISE EXCEPTION '선행 패치(53 은행·59/64 랭킹·75 ACX)를 확인하세요.';
  END IF;
  PERFORM id,nickname,account_number,is_developer,is_teacher,password_hash FROM public.game_profiles LIMIT 0;
  PERFORM symbol,price FROM public.acx_stocks LIMIT 0;
  PERFORM actor,symbol,qty FROM public.acx_holdings LIMIT 0;
  PERFORM symbol,buyer,seller,price,qty,buy_fee,sell_fee,created_at FROM public.acx_trades LIMIT 0;
  PERFORM symbol,period,bucket,c FROM public.acx_candles LIMIT 0;
  PERFORM actor,symbol,paid,period_at FROM public.acx_dividends LIMIT 0;
END
$check$;

-- 기간 내 체결(acx_trades.created_at 범위) 조회를 가볍게 하기 위한 인덱스. 랭킹 조회 때만 무거운 스캔을 피함.
CREATE INDEX IF NOT EXISTS acx_trades_created_idx ON public.acx_trades(created_at);

CREATE OR REPLACE FUNCTION public.get_arcade_stock_king_rank_20261230(p_token text,p_period text,p_page integer DEFAULT 1)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,public AS $fn$
DECLARE
  v_user uuid := public._gemu_bank_user(p_token);
  v_now timestamptz := statement_timestamp();
  v_start timestamptz;
  v_start_date text;
  v_count bigint; v_mine bigint; v_page integer; v_pages integer;
  v_snapshot jsonb; v_rows jsonb := '[]'::jsonb; v_shop jsonb; r record;
  v_size constant integer := 30;
BEGIN
  IF v_user IS NULL OR NOT EXISTS(SELECT 1 FROM public.game_profiles WHERE id=v_user AND password_hash IS NOT NULL) THEN
    RAISE EXCEPTION 'RANK_AUTH_REQUIRED';
  END IF;
  IF p_period IS NULL OR p_period NOT IN ('weekly','monthly') THEN RAISE EXCEPTION 'RANK_BAD_PERIOD'; END IF;
  v_start := (CASE WHEN p_period='weekly'
    THEN date_trunc('week',v_now AT TIME ZONE 'Asia/Seoul')
    ELSE date_trunc('month',v_now AT TIME ZONE 'Asia/Seoul') END) AT TIME ZONE 'Asia/Seoul';
  v_start_date := to_char(v_start AT TIME ZONE 'Asia/Seoul','YYYY-MM-DD');

  WITH humans AS (
    SELECT p.id,p.account_number,p.nickname,p.is_developer,p.is_teacher
    FROM public.game_profiles p
    JOIN public.acx_actors a ON a.id=p.id AND a.kind='human'
    WHERE p.password_hash IS NOT NULL
  ),
  pt AS (
    SELECT t.symbol,t.buyer,t.seller,t.qty,t.price,t.buy_fee,t.sell_fee
    FROM public.acx_trades t
    WHERE t.created_at >= v_start AND t.created_at < v_now
      AND (t.buyer IN (SELECT id FROM humans) OR t.seller IN (SELECT id FROM humans))
  ),
  buys AS (
    SELECT t.buyer AS actor,t.symbol,sum(t.qty)::bigint AS qty,sum(t.price::numeric*t.qty + t.buy_fee) AS amount
    FROM pt t WHERE t.buyer IN (SELECT id FROM humans) GROUP BY t.buyer,t.symbol
  ),
  sells AS (
    SELECT t.seller AS actor,t.symbol,sum(t.qty)::bigint AS qty,sum(t.price::numeric*t.qty - t.sell_fee) AS amount
    FROM pt t WHERE t.seller IN (SELECT id FROM humans) GROUP BY t.seller,t.symbol
  ),
  divs AS (
    SELECT d.actor,sum(d.paid)::numeric AS amount
    FROM public.acx_dividends d
    WHERE d.period_at >= v_start AND d.period_at < v_now AND d.actor IN (SELECT id FROM humans)
    GROUP BY d.actor
  ),
  hold_now AS (
    SELECT h.actor,h.symbol,h.qty::numeric AS qty,h.qty::numeric*s.price::numeric AS value
    FROM public.acx_holdings h JOIN public.acx_stocks s ON s.symbol=h.symbol
    WHERE h.qty > 0 AND h.actor IN (SELECT id FROM humans)
  ),
  pos AS (
    SELECT actor,symbol,sum(q_now) AS qty_now,sum(q_start) AS qty_start FROM (
      SELECT actor,symbol,qty AS q_now,qty AS q_start FROM hold_now
      UNION ALL SELECT actor,symbol,0,-qty::numeric FROM buys
      UNION ALL SELECT actor,symbol,0,qty::numeric FROM sells
    ) x GROUP BY actor,symbol
  ),
  start_px AS (
    SELECT s.symbol,s.price::numeric AS now_price,
      coalesce(
        (SELECT c.c::numeric FROM public.acx_candles c WHERE c.symbol=s.symbol AND c.period=1 AND c.bucket<=v_start ORDER BY c.bucket DESC LIMIT 1),
        (SELECT c.c::numeric FROM public.acx_candles c WHERE c.symbol=s.symbol AND c.period=5 AND c.bucket<=v_start ORDER BY c.bucket DESC LIMIT 1),
        (SELECT c.c::numeric FROM public.acx_candles c WHERE c.symbol=s.symbol AND c.period=60 AND c.bucket<=v_start ORDER BY c.bucket DESC LIMIT 1),
        (SELECT c.c::numeric FROM public.acx_candles c WHERE c.symbol=s.symbol AND c.period=1440 AND c.bucket<=v_start ORDER BY c.bucket DESC LIMIT 1),
        (SELECT c.c::numeric FROM public.acx_candles c WHERE c.symbol=s.symbol AND c.period=10080 AND c.bucket<=v_start ORDER BY c.bucket DESC LIMIT 1)
      ) AS start_price
    FROM public.acx_stocks s
  ),
  flows AS (
    SELECT h.id AS actor,
      coalesce((SELECT sum(b.amount) FROM buys b WHERE b.actor=h.id),0) AS buys,
      coalesce((SELECT sum(s.amount) FROM sells s WHERE s.actor=h.id),0) AS sells,
      coalesce((SELECT sum(d.amount) FROM divs d WHERE d.actor=h.id),0) AS dividends
    FROM humans h
  ),
  vals AS (
    SELECT h.id,h.account_number,h.nickname,h.is_developer,h.is_teacher,
      EXISTS(SELECT 1 FROM public.game_tester_roles t WHERE t.profile_id=h.id) AS is_tester,
      coalesce(f.buys,0) AS buys,coalesce(f.sells,0) AS sells,coalesce(f.dividends,0) AS dividends,
      coalesce((SELECT sum(p.qty_now*sp.now_price) FROM pos p JOIN start_px sp ON sp.symbol=p.symbol WHERE p.actor=h.id),0) AS assets,
      coalesce((SELECT sum(p.qty_start*sp.start_price) FROM pos p JOIN start_px sp ON sp.symbol=p.symbol WHERE p.actor=h.id AND p.qty_start>0),0) AS start_assets
    FROM humans h LEFT JOIN flows f ON f.actor=h.id
  ),
  scored AS (
    SELECT *,(assets + sells + dividends - start_assets - buys) AS profit,
      (start_assets + buys) AS capital
    FROM vals
  ),
  ranked AS (
    SELECT *,round(profit/nullif(capital,0)*100,2) AS return_pct,
      row_number() OVER(ORDER BY (profit/nullif(capital,0)) DESC NULLS LAST,profit DESC,account_number ASC NULLS LAST,id ASC) AS rank
    FROM scored
    WHERE capital > 0
  ),
  meta AS (
    SELECT count(*) AS n,max(rank) FILTER(WHERE id=v_user) AS mine,
      greatest(1,ceil(count(*)::numeric/v_size)::integer) AS pages FROM ranked
  ), bounds AS (
    SELECT *,least(pages,greatest(1,coalesce(p_page,1))) AS page FROM meta
  )
  SELECT b.n,b.mine,b.pages,b.page,
    coalesce((SELECT jsonb_agg(to_jsonb(q) ORDER BY q.rank) FROM ranked q
      WHERE q.rank > (b.page-1)::bigint*v_size AND q.rank <= b.page::bigint*v_size),'[]'::jsonb)
  INTO v_count,v_mine,v_pages,v_page,v_snapshot FROM bounds b;

  FOR r IN SELECT * FROM jsonb_to_recordset(v_snapshot) AS q(
    id uuid,account_number bigint,nickname text,is_developer boolean,is_teacher boolean,is_tester boolean,
    buys numeric,sells numeric,dividends numeric,assets numeric,start_assets numeric,profit numeric,capital numeric,return_pct numeric,rank bigint) ORDER BY rank
  LOOP
    v_shop := public.get_game_shop(r.id)::jsonb;
    IF v_shop IS NULL OR v_shop->>'ok' IS DISTINCT FROM 'true' THEN
      RAISE EXCEPTION 'RANK_AVATAR_UNAVAILABLE';
    END IF;
    v_rows := v_rows || jsonb_build_array(jsonb_build_object(
      'rank',r.rank,'nickname',r.nickname,'account_number',r.account_number::text,
      'is_developer',coalesce(r.is_developer,false),'is_teacher',coalesce(r.is_teacher,false),
      'is_tester',coalesce(r.is_tester,false),
      'return_pct',r.return_pct,'profit',round(r.profit)::bigint,'assets',round(r.assets)::bigint,
      'start_assets',round(r.start_assets)::bigint,'buys',round(r.buys)::bigint,'sells',round(r.sells)::bigint,
      'dividends',round(r.dividends)::bigint,'capital',round(r.capital)::bigint,
      'avatar',coalesce(v_shop->'avatar','{}'::jsonb),'me',r.id=v_user));
  END LOOP;
  RETURN jsonb_build_object('ok',true,'period',p_period,'period_start',v_start_date,'as_of',v_now,
    'page',v_page,'pages',v_pages,'count',v_count,'my_rank',v_mine,'rows',v_rows);
END;
$fn$;
REVOKE ALL ON FUNCTION public.get_arcade_stock_king_rank_20261230(text,text,integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.get_arcade_stock_king_rank_20261230(text,text,integer) TO anon,authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
