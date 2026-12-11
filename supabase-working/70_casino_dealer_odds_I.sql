-- 게임놀이터 70 / 카지노: 설정 확률을 실제 딜러·패 구성에 반영하고, 실제 게임 승패로 칩을 정산
-- 선행: 69_casino_center_I.sql
--  - 기존 회원의 코인·칩·원장 값은 건드리지 않습니다(티켓 테이블에 열만 추가).
--  - gemu_casino_start : 이번 판의 성향(target)과 덱 seed를 뽑아 티켓에 함께 돌려줍니다.
--                       (B2 수정) 베팅 상한 검사는 "차감 후" 잔액 기준으로 바꿔 10억 근처에서도 베팅되게 합니다.
--  - gemu_casino_settle: 클라이언트가 보낸 실제 결과(win/push/lose)대로 2배/1배/0배 지급합니다.
--                       결과를 보내지 않는 예전 화면은 기존 서버 추첨으로 동작합니다(하위 호환).
--  - gemu_casino_exchange (B3 수정) 같은 요청 번호로 다른 금액을 보내면 조용히 성공시키지 않고 거부합니다.
--  - 원카드·솔리테어·프리셀은 무승부가 없는 게임이라 승/패 비율(승÷(승+패))로 환산해 성향을 뽑습니다.
BEGIN;

/* ---------- 1. 티켓 열 추가 ---------- */
ALTER TABLE public.game_casino_tickets ADD COLUMN IF NOT EXISTS target text;
ALTER TABLE public.game_casino_tickets ADD COLUMN IF NOT EXISTS seed bigint;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'game_casino_tickets_target_check') THEN
    ALTER TABLE public.game_casino_tickets
      ADD CONSTRAINT game_casino_tickets_target_check CHECK (target IS NULL OR target IN ('win','push','lose'));
  END IF;
END $$;

/* ---------- 2. 성향 추첨 (0~99 균등, 나머지 편향 제거) ---------- */
CREATE OR REPLACE FUNCTION public._gemu_casino_target(p_odds jsonb, p_push boolean)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,extensions AS $$
DECLARE w int; u int; l int; span int; r int; b bytea;
BEGIN
  w := coalesce((p_odds->>0)::int, 0);
  u := coalesce((p_odds->>1)::int, 0);
  l := coalesce((p_odds->>2)::int, 0);
  IF NOT p_push THEN
    -- 무승부가 없는 게임: 승/패 비율로 환산
    IF w + l = 0 THEN w := 50; l := 50; END IF;
    span := w + l;
    LOOP
      b := gen_random_bytes(1); r := get_byte(b, 0);
      EXIT WHEN r < (255 / span) * span;
    END LOOP;
    RETURN CASE WHEN (r % span) < w THEN 'win' ELSE 'lose' END;
  END IF;
  span := w + u + l;
  IF span <= 0 THEN span := 100; w := 40; u := 20; END IF;
  LOOP
    b := gen_random_bytes(1); r := get_byte(b, 0);
    EXIT WHEN r < (255 / span) * span;
  END LOOP;
  r := r % span;
  IF r < w THEN RETURN 'win'; ELSIF r < w + u THEN RETURN 'push'; ELSE RETURN 'lose'; END IF;
END $$;

/* ---------- 3. 환전 (B3: 멱등 재요청 금액 검증) ---------- */
CREATE OR REPLACE FUNCTION public.gemu_casino_exchange(p_token text,p_kind text,p_amount integer,p_revision integer,p_request_id uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE u uuid:=public._gemu_bank_user(p_token); c public.game_casino_settings%ROWTYPE; cash integer; chips bigint; cost integer; dc integer; dh integer; lg public.game_casino_ledger%ROWTYPE;
BEGIN
 IF p_kind IS NULL OR p_kind NOT IN ('buy','sell') OR p_amount IS NULL OR p_amount NOT BETWEEN 1 AND 100000 OR p_request_id IS NULL THEN RAISE EXCEPTION 'CASINO_BAD_AMOUNT'; END IF;
 SELECT coins INTO cash FROM public.game_profiles WHERE id=u FOR UPDATE;
 IF EXISTS(SELECT 1 FROM public.game_casino_ledger WHERE profile_id=u AND kind=p_kind AND request_id=p_request_id) THEN
  SELECT * INTO lg FROM public.game_casino_ledger WHERE profile_id=u AND kind=p_kind AND request_id=p_request_id;
  -- 같은 요청 번호로 다른 금액을 보내면 화면 표시와 실제가 어긋나므로 거부합니다.
  IF lg.chips_delta <> (CASE WHEN p_kind='buy' THEN p_amount::bigint ELSE -(p_amount::bigint) END) THEN
   RAISE EXCEPTION 'CASINO_BAD_REQUEST';
  END IF;
  RETURN public._gemu_casino_state(u);
 END IF;
 SELECT * INTO c FROM public.game_casino_settings WHERE id=1 FOR SHARE;
 IF p_revision IS DISTINCT FROM c.revision THEN RAISE EXCEPTION 'CASINO_CONFIG_CHANGED'; END IF;
 INSERT INTO public.game_casino_wallets(profile_id) VALUES(u) ON CONFLICT DO NOTHING;
 SELECT w.chips INTO chips FROM public.game_casino_wallets w WHERE profile_id=u FOR UPDATE;
 IF p_kind='buy' THEN
  cost:=ceil(p_amount::numeric*c.buy_rate/100)::integer; dc:=-cost; dh:=p_amount;
  IF cash<cost THEN RAISE EXCEPTION 'CASINO_NO_COINS'; END IF;
 ELSE
  cost:=floor(p_amount::numeric*c.sell_rate/100)::integer; dc:=cost; dh:=-p_amount;
  IF cost<1 THEN RAISE EXCEPTION 'CASINO_ZERO_EXCHANGE'; END IF;
  IF chips<p_amount THEN RAISE EXCEPTION 'CASINO_NO_CHIPS'; END IF;
 END IF;
 IF cash::bigint+dc>2147483647 OR (chips+dh>999999800 AND p_kind='buy') THEN RAISE EXCEPTION 'CASINO_LIMIT'; END IF;
 UPDATE public.game_profiles SET coins=coins+dc,updated_at=now() WHERE id=u;
 UPDATE public.game_casino_wallets w SET chips=w.chips+dh WHERE profile_id=u;
 INSERT INTO public.coin_transactions(profile_id,amount,reason) VALUES(u,dc,CASE WHEN p_kind='buy' THEN '카지노 칩 구매' ELSE '카지노 칩 판매' END);
 INSERT INTO public.game_casino_ledger(profile_id,request_id,kind,chips_delta,coins_delta) VALUES(u,p_request_id,p_kind,dh,dc);
 RETURN public._gemu_casino_state(u);
END $$;

/* ---------- 4. 베팅 시작 (B2 수정 + 성향·seed 발급) ---------- */
CREATE OR REPLACE FUNCTION public.gemu_casino_start(p_token text,p_game text,p_stake integer,p_revision integer,p_request_id uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,extensions AS $$
DECLARE u uuid:=public._gemu_bank_user(p_token); c public.game_casino_settings%ROWTYPE; t public.game_casino_tickets%ROWTYPE; bal bigint; tg text; sd bigint;
BEGIN
 IF p_game IS NULL OR p_game NOT IN ('blackjack','onecard','solitaire','freecell') OR p_stake IS NULL OR p_stake NOT BETWEEN 1 AND 100 OR p_request_id IS NULL THEN RAISE EXCEPTION 'CASINO_BAD_AMOUNT'; END IF;
 PERFORM 1 FROM public.game_profiles WHERE id=u FOR UPDATE;
 SELECT * INTO t FROM public.game_casino_tickets WHERE id=p_request_id;
 IF FOUND THEN
  IF t.profile_id<>u OR t.game<>p_game OR t.stake<>p_stake THEN RAISE EXCEPTION 'CASINO_BAD_TICKET'; END IF;
  RETURN public._gemu_casino_state(u)||jsonb_build_object('ticket',to_jsonb(t)-'profile_id');
 END IF;
 IF EXISTS(SELECT 1 FROM public.game_casino_tickets WHERE profile_id=u AND settled_at IS NULL) THEN RAISE EXCEPTION 'CASINO_PENDING'; END IF;
 SELECT * INTO c FROM public.game_casino_settings WHERE id=1 FOR SHARE;
 IF p_revision IS DISTINCT FROM c.revision THEN RAISE EXCEPTION 'CASINO_CONFIG_CHANGED'; END IF;
 INSERT INTO public.game_casino_wallets(profile_id) VALUES(u) ON CONFLICT DO NOTHING;
 SELECT chips INTO bal FROM public.game_casino_wallets WHERE profile_id=u FOR UPDATE;
 IF bal<p_stake THEN RAISE EXCEPTION 'CASINO_NO_CHIPS'; END IF;
 -- 베팅은 칩을 빼는 동작입니다. 차감 후 잔액이 상한을 넘는지로 검사합니다(기존 부호 오류 수정).
 IF bal - p_stake > 1000000000 THEN RAISE EXCEPTION 'CASINO_LIMIT'; END IF;
 tg := public._gemu_casino_target(c.odds->p_game, p_game = 'blackjack');
 sd := floor(random() * 2147483647)::bigint;
 UPDATE public.game_casino_wallets SET chips=chips-p_stake WHERE profile_id=u;
 INSERT INTO public.game_casino_tickets(id,profile_id,game,stake,odds,revision,target,seed) VALUES(p_request_id,u,p_game,p_stake,c.odds->p_game,c.revision,tg,sd) RETURNING * INTO t;
 INSERT INTO public.game_casino_ledger(profile_id,request_id,kind,chips_delta,ticket_id) VALUES(u,p_request_id,'stake',-p_stake,p_request_id);
 RETURN public._gemu_casino_state(u)||jsonb_build_object('ticket',to_jsonb(t)-'profile_id');
END $$;

/* ---------- 5. 정산: 실제 게임 결과대로 지급 ---------- */
DROP FUNCTION IF EXISTS public.gemu_casino_settle(text,uuid,text);
CREATE OR REPLACE FUNCTION public.gemu_casino_settle(p_token text,p_ticket uuid,p_game text,p_result text DEFAULT NULL) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,extensions AS $$
DECLARE u uuid:=public._gemu_bank_user(p_token); t public.game_casino_tickets%ROWTYPE; b bytea; r integer; res text; pay integer;
BEGIN
 PERFORM 1 FROM public.game_profiles WHERE id=u FOR UPDATE;
 SELECT * INTO t FROM public.game_casino_tickets WHERE id=p_ticket AND profile_id=u AND game=p_game FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'CASINO_BAD_TICKET'; END IF;
 -- 이미 정산한 티켓은 다시 지급하지 않습니다(멱등). 화면에는 저장된 결과를 그대로 돌려줍니다.
 IF t.settled_at IS NOT NULL THEN RETURN public._gemu_casino_state(u)||jsonb_build_object('ticket',to_jsonb(t)-'profile_id'); END IF;
 IF p_result IS NULL THEN
  -- 예전 화면 호환: 결과를 보내지 않으면 시작 시 확률로 서버가 추첨합니다.
  LOOP b:=gen_random_bytes(1); r:=get_byte(b,0); EXIT WHEN r<200; END LOOP;
  r:=r%100;
  IF r<(t.odds->>0)::integer THEN res:='win';
  ELSIF r<(t.odds->>0)::integer+(t.odds->>1)::integer THEN res:='push';
  ELSE res:='lose'; END IF;
 ELSE
  IF p_result NOT IN ('win','push','lose') THEN RAISE EXCEPTION 'CASINO_BAD_RESULT'; END IF;
  -- 무승부가 없는 게임에는 무승부 정산을 받지 않습니다.
  IF p_result='push' AND p_game<>'blackjack' THEN RAISE EXCEPTION 'CASINO_BAD_RESULT'; END IF;
  res:=p_result;
 END IF;
 pay := CASE res WHEN 'win' THEN t.stake*2 WHEN 'push' THEN t.stake ELSE 0 END;
 IF pay>0 AND EXISTS(SELECT 1 FROM public.game_casino_wallets WHERE profile_id=u AND chips+pay>1000000000) THEN RAISE EXCEPTION 'CASINO_LIMIT'; END IF;
 UPDATE public.game_casino_wallets SET chips=chips+pay WHERE profile_id=u;
 UPDATE public.game_casino_tickets SET outcome=res,payout=pay,settled_at=now() WHERE id=p_ticket RETURNING * INTO t;
 INSERT INTO public.game_casino_ledger(profile_id,request_id,kind,chips_delta,ticket_id) VALUES(u,p_ticket,'settle',pay,p_ticket);
 RETURN public._gemu_casino_state(u)||jsonb_build_object('ticket',to_jsonb(t)-'profile_id');
END $$;

/* ---------- 6. 권한(새 시그니처 반영) ---------- */
REVOKE ALL ON FUNCTION public._gemu_casino_target(jsonb,boolean) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.gemu_casino_exchange(text,text,integer,integer,uuid),public.gemu_casino_start(text,text,integer,integer,uuid),public.gemu_casino_settle(text,uuid,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.gemu_casino_exchange(text,text,integer,integer,uuid),public.gemu_casino_start(text,text,integer,integer,uuid),public.gemu_casino_settle(text,uuid,text,text) TO anon,authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
