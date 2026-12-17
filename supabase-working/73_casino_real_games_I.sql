-- 게임놀이터 73 / 카지노: 실제 카지노 테이블 5종(블랙잭·바카라·포커·슬롯·룰렛)으로 재편
-- 선행: 69_casino_center_I.sql, 70_casino_dealer_odds_I.sql
--  · 원카드·솔리테어·프리셀은 클래식 게임 센터로 돌아갔습니다. 이미 발급된 티켓은 그대로 두고 새 베팅만 막습니다.
--  · 지갑·원장·설정 표의 기존 값(코인·칩·거래 기록)은 건드리지 않습니다.
--  · 확률 설정(odds)은 블랙잭의 지금 값을 유지하고, 새 게임 4종은 기본 40/20/40으로 채웁니다.
BEGIN;

/* ---------- 1. 티켓 게임 목록 확장 (지난 티켓 호환 유지) ---------- */
ALTER TABLE public.game_casino_tickets DROP CONSTRAINT IF EXISTS game_casino_tickets_game_check;
ALTER TABLE public.game_casino_tickets
  ADD CONSTRAINT game_casino_tickets_game_check
  CHECK (game IN ('blackjack','baccarat','poker','slots','roulette','onecard','solitaire','freecell'));

/* ---------- 2. 설정 확률을 새 5종으로 재구성 (기존 블랙잭 값 유지) ---------- */
ALTER TABLE public.game_casino_settings ALTER COLUMN odds SET DEFAULT
  '{"blackjack":[40,20,40],"baccarat":[40,20,40],"poker":[40,20,40],"slots":[40,20,40],"roulette":[40,20,40]}'::jsonb;

DO $$
BEGIN
  PERFORM 1 FROM public.game_casino_settings WHERE id=1 FOR UPDATE;
  UPDATE public.game_casino_settings
     SET odds = jsonb_build_object(
       'blackjack', coalesce(odds->'blackjack','[40,20,40]'::jsonb),
       'baccarat',  coalesce(odds->'baccarat', '[40,20,40]'::jsonb),
       'poker',     coalesce(odds->'poker',    '[40,20,40]'::jsonb),
       'slots',     coalesce(odds->'slots',    '[40,20,40]'::jsonb),
       'roulette',  coalesce(odds->'roulette', '[40,20,40]'::jsonb)),
         revision = revision + 1,
         changed_at = now()
   WHERE id=1;
  INSERT INTO public.game_casino_settings_log(revision,buy_rate,sell_rate,odds,changed_by,changed_at)
  SELECT revision,buy_rate,sell_rate,odds,changed_by,changed_at FROM public.game_casino_settings WHERE id=1
  ON CONFLICT DO NOTHING;
END $$;

/* ---------- 3. 무승부(원금 회수)가 있는 게임 표시 ---------- */
CREATE OR REPLACE FUNCTION public._gemu_casino_has_push(p_game text) RETURNS boolean LANGUAGE sql IMMUTABLE AS $$
 SELECT p_game IN ('blackjack','baccarat','poker');
$$;

/* ---------- 4. 베팅 시작: 새 5종만 허용 ---------- */
CREATE OR REPLACE FUNCTION public.gemu_casino_start(p_token text,p_game text,p_stake integer,p_revision integer,p_request_id uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,extensions AS $$
DECLARE u uuid:=public._gemu_bank_user(p_token); c public.game_casino_settings%ROWTYPE; t public.game_casino_tickets%ROWTYPE; bal bigint; tg text; sd bigint;
BEGIN
 IF p_game IS NULL OR p_game NOT IN ('blackjack','baccarat','poker','slots','roulette') OR p_stake IS NULL OR p_stake NOT BETWEEN 1 AND 100 OR p_request_id IS NULL THEN RAISE EXCEPTION 'CASINO_BAD_AMOUNT'; END IF;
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
 IF bal - p_stake > 1000000000 THEN RAISE EXCEPTION 'CASINO_LIMIT'; END IF;
 tg := public._gemu_casino_target(c.odds->p_game, public._gemu_casino_has_push(p_game));
 sd := floor(random() * 2147483647)::bigint;
 UPDATE public.game_casino_wallets SET chips=chips-p_stake WHERE profile_id=u;
 INSERT INTO public.game_casino_tickets(id,profile_id,game,stake,odds,revision,target,seed) VALUES(p_request_id,u,p_game,p_stake,c.odds->p_game,c.revision,tg,sd) RETURNING * INTO t;
 INSERT INTO public.game_casino_ledger(profile_id,request_id,kind,chips_delta,ticket_id) VALUES(u,p_request_id,'stake',-p_stake,p_request_id);
 RETURN public._gemu_casino_state(u)||jsonb_build_object('ticket',to_jsonb(t)-'profile_id');
END $$;

/* ---------- 5. 정산: 무승부가 있는 게임만 push 허용 ---------- */
CREATE OR REPLACE FUNCTION public.gemu_casino_settle(p_token text,p_ticket uuid,p_game text,p_result text DEFAULT NULL) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,extensions AS $$
DECLARE u uuid:=public._gemu_bank_user(p_token); t public.game_casino_tickets%ROWTYPE; b bytea; r integer; res text; pay integer;
BEGIN
 PERFORM 1 FROM public.game_profiles WHERE id=u FOR UPDATE;
 SELECT * INTO t FROM public.game_casino_tickets WHERE id=p_ticket AND profile_id=u AND game=p_game FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'CASINO_BAD_TICKET'; END IF;
 IF t.settled_at IS NOT NULL THEN RETURN public._gemu_casino_state(u)||jsonb_build_object('ticket',to_jsonb(t)-'profile_id'); END IF;
 IF p_result IS NULL THEN
  LOOP b:=gen_random_bytes(1); r:=get_byte(b,0); EXIT WHEN r<200; END LOOP;
  r:=r%100;
  IF r<(t.odds->>0)::integer THEN res:='win';
  ELSIF r<(t.odds->>0)::integer+(t.odds->>1)::integer THEN res:='push';
  ELSE res:='lose'; END IF;
  IF res='push' AND NOT public._gemu_casino_has_push(p_game) THEN res:='lose'; END IF;
 ELSE
  IF p_result NOT IN ('win','push','lose') THEN RAISE EXCEPTION 'CASINO_BAD_RESULT'; END IF;
  IF p_result='push' AND NOT public._gemu_casino_has_push(p_game) THEN RAISE EXCEPTION 'CASINO_BAD_RESULT'; END IF;
  res:=p_result;
 END IF;
 pay := CASE res WHEN 'win' THEN t.stake*2 WHEN 'push' THEN t.stake ELSE 0 END;
 IF pay>0 AND EXISTS(SELECT 1 FROM public.game_casino_wallets WHERE profile_id=u AND chips+pay>1000000000) THEN RAISE EXCEPTION 'CASINO_LIMIT'; END IF;
 UPDATE public.game_casino_wallets SET chips=chips+pay WHERE profile_id=u;
 UPDATE public.game_casino_tickets SET outcome=res,payout=pay,settled_at=now() WHERE id=p_ticket RETURNING * INTO t;
 INSERT INTO public.game_casino_ledger(profile_id,request_id,kind,chips_delta,ticket_id) VALUES(u,p_ticket,'settle',pay,p_ticket);
 RETURN public._gemu_casino_state(u)||jsonb_build_object('ticket',to_jsonb(t)-'profile_id');
END $$;

/* ---------- 6. 개발자 설정: 새 5종 확률만 저장 ---------- */
CREATE OR REPLACE FUNCTION public.gemu_casino_admin_set(p_token text,p_revision integer,p_buy integer,p_sell integer,p_odds jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE u uuid:=public._gemu_bank_user(p_token); g text; v jsonb; n integer; s integer; a jsonb; c public.game_casino_settings%ROWTYPE;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.game_profiles WHERE id=u AND is_developer IS TRUE) THEN RAISE EXCEPTION 'CASINO_DEV_ONLY'; END IF;
 IF p_buy IS NULL OR p_sell IS NULL OR p_buy NOT BETWEEN 1 AND 10000 OR p_sell NOT BETWEEN 1 AND p_buy THEN RAISE EXCEPTION 'CASINO_BAD_RATE'; END IF;
 IF p_odds IS NULL OR jsonb_typeof(p_odds)<>'object' THEN RAISE EXCEPTION 'CASINO_BAD_ODDS'; END IF;
 IF (SELECT count(*) FROM jsonb_object_keys(p_odds))<>5 THEN RAISE EXCEPTION 'CASINO_BAD_ODDS'; END IF;
 FOREACH g IN ARRAY ARRAY['blackjack','baccarat','poker','slots','roulette'] LOOP
  a:=p_odds->g; s:=0;
  IF a IS NULL OR jsonb_typeof(a)<>'array' THEN RAISE EXCEPTION 'CASINO_BAD_ODDS'; END IF;
  IF jsonb_array_length(a)<>3 THEN RAISE EXCEPTION 'CASINO_BAD_ODDS'; END IF;
  FOR v IN SELECT value FROM jsonb_array_elements(a) LOOP
   IF jsonb_typeof(v)<>'number' OR v::text !~ '^(0|[1-9][0-9]?|100)$' THEN RAISE EXCEPTION 'CASINO_BAD_ODDS'; END IF;
   n:=v::text::integer; s:=s+n;
  END LOOP;
  IF s<>100 THEN RAISE EXCEPTION 'CASINO_BAD_ODDS'; END IF;
 END LOOP;
 SELECT * INTO c FROM public.game_casino_settings WHERE id=1 FOR UPDATE;
 IF p_revision IS DISTINCT FROM c.revision THEN RAISE EXCEPTION 'CASINO_CONFIG_CHANGED'; END IF;
 UPDATE public.game_casino_settings SET revision=revision+1,buy_rate=p_buy,sell_rate=p_sell,odds=p_odds,changed_by=u,changed_at=now() WHERE id=1 RETURNING * INTO c;
 INSERT INTO public.game_casino_settings_log(revision,buy_rate,sell_rate,odds,changed_by,changed_at) VALUES(c.revision,c.buy_rate,c.sell_rate,c.odds,u,c.changed_at);
 RETURN public.gemu_casino_admin_get(p_token);
END $$;

/* ---------- 7. 권한 ---------- */
REVOKE ALL ON FUNCTION public._gemu_casino_has_push(text) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.gemu_casino_start(text,text,integer,integer,uuid),public.gemu_casino_settle(text,uuid,text,text),public.gemu_casino_admin_set(text,integer,integer,integer,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.gemu_casino_start(text,text,integer,integer,uuid),public.gemu_casino_settle(text,uuid,text,text),public.gemu_casino_admin_set(text,integer,integer,integer,jsonb) TO anon,authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
