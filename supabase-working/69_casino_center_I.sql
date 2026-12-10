-- 게임놀이터 69 / 카지노 센터 (가상 코인 전용)
-- 선행: 53 은행 인증, game_profiles, coin_transactions. 기존 데이터/함수 수정 없음.
BEGIN;
CREATE TABLE IF NOT EXISTS public.game_casino_settings (
 id integer PRIMARY KEY CHECK(id=1), revision integer NOT NULL DEFAULT 1,
 buy_rate integer NOT NULL DEFAULT 100 CHECK(buy_rate BETWEEN 1 AND 10000),
 sell_rate integer NOT NULL DEFAULT 90 CHECK(sell_rate BETWEEN 1 AND 10000 AND sell_rate<=buy_rate),
 odds jsonb NOT NULL DEFAULT '{"blackjack":[40,20,40],"onecard":[40,20,40],"solitaire":[40,20,40],"freecell":[40,20,40]}'::jsonb,
 changed_by uuid REFERENCES public.game_profiles(id) ON DELETE SET NULL, changed_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO public.game_casino_settings(id) VALUES(1) ON CONFLICT DO NOTHING;
CREATE TABLE IF NOT EXISTS public.game_casino_wallets (
 profile_id uuid PRIMARY KEY REFERENCES public.game_profiles(id) ON DELETE CASCADE,
 chips bigint NOT NULL DEFAULT 0 CHECK(chips BETWEEN 0 AND 1000000000)
);
CREATE TABLE IF NOT EXISTS public.game_casino_tickets (
 id uuid PRIMARY KEY, profile_id uuid NOT NULL REFERENCES public.game_profiles(id) ON DELETE CASCADE,
 game text NOT NULL CHECK(game IN ('blackjack','onecard','solitaire','freecell')),
 stake integer NOT NULL CHECK(stake BETWEEN 1 AND 100),
 odds jsonb NOT NULL, revision integer NOT NULL,
 outcome text CHECK(outcome IN ('win','push','lose')), payout integer,
 created_at timestamptz NOT NULL DEFAULT now(), settled_at timestamptz
);
CREATE UNIQUE INDEX IF NOT EXISTS game_casino_one_pending ON public.game_casino_tickets(profile_id) WHERE settled_at IS NULL;
CREATE TABLE IF NOT EXISTS public.game_casino_ledger (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 profile_id uuid NOT NULL REFERENCES public.game_profiles(id) ON DELETE CASCADE,
 request_id uuid NOT NULL, kind text NOT NULL CHECK(kind IN ('buy','sell','stake','settle')),
 chips_delta bigint NOT NULL, coins_delta integer NOT NULL DEFAULT 0,
 ticket_id uuid, created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(profile_id,kind,request_id)
);
CREATE TABLE IF NOT EXISTS public.game_casino_settings_log (
 revision integer PRIMARY KEY, buy_rate integer NOT NULL, sell_rate integer NOT NULL, odds jsonb NOT NULL,
 changed_by uuid REFERENCES public.game_profiles(id) ON DELETE SET NULL, changed_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO public.game_casino_settings_log(revision,buy_rate,sell_rate,odds,changed_by,changed_at)
SELECT revision,buy_rate,sell_rate,odds,changed_by,changed_at FROM public.game_casino_settings ON CONFLICT DO NOTHING;
ALTER TABLE public.game_casino_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.game_casino_wallets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.game_casino_tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.game_casino_ledger ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.game_casino_settings_log ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.game_casino_settings,public.game_casino_wallets,public.game_casino_tickets,public.game_casino_ledger,public.game_casino_settings_log FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE FUNCTION public._gemu_casino_config() RETURNS jsonb LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
 SELECT jsonb_build_object('revision',revision,'buy_rate',buy_rate,'sell_rate',sell_rate,'odds',odds,'changed_at',changed_at) FROM public.game_casino_settings WHERE id=1;
$$;
CREATE OR REPLACE FUNCTION public._gemu_casino_state(p_id uuid) RETURNS jsonb LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
 SELECT jsonb_build_object('ok',true,'config',public._gemu_casino_config(),'coins',p.coins,'chips',coalesce(w.chips,0),
 'pending',(SELECT to_jsonb(t)-'profile_id' FROM public.game_casino_tickets t WHERE t.profile_id=p_id AND t.settled_at IS NULL),
 'history',coalesce((SELECT jsonb_agg(to_jsonb(l)-'profile_id' ORDER BY l.id DESC) FROM (SELECT * FROM public.game_casino_ledger WHERE profile_id=p_id ORDER BY id DESC LIMIT 15) l),'[]'::jsonb))
 FROM public.game_profiles p LEFT JOIN public.game_casino_wallets w ON w.profile_id=p.id WHERE p.id=p_id;
$$;
CREATE OR REPLACE FUNCTION public.gemu_casino_config() RETURNS jsonb LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog,public AS $$ SELECT public._gemu_casino_config(); $$;
CREATE OR REPLACE FUNCTION public.gemu_casino_state(p_token text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE u uuid:=public._gemu_bank_user(p_token);
BEGIN RETURN public._gemu_casino_state(u); END $$;
CREATE OR REPLACE FUNCTION public.gemu_casino_exchange(p_token text,p_kind text,p_amount integer,p_revision integer,p_request_id uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE u uuid:=public._gemu_bank_user(p_token); c public.game_casino_settings%ROWTYPE; cash integer; chips bigint; cost integer; dc integer; dh integer;
BEGIN
 IF p_kind IS NULL OR p_kind NOT IN ('buy','sell') OR p_amount IS NULL OR p_amount NOT BETWEEN 1 AND 100000 OR p_request_id IS NULL THEN RAISE EXCEPTION 'CASINO_BAD_AMOUNT'; END IF;
 SELECT coins INTO cash FROM public.game_profiles WHERE id=u FOR UPDATE;
 IF EXISTS(SELECT 1 FROM public.game_casino_ledger WHERE profile_id=u AND kind=p_kind AND request_id=p_request_id) THEN RETURN public._gemu_casino_state(u); END IF;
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
CREATE OR REPLACE FUNCTION public.gemu_casino_start(p_token text,p_game text,p_stake integer,p_revision integer,p_request_id uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE u uuid:=public._gemu_bank_user(p_token); c public.game_casino_settings%ROWTYPE; t public.game_casino_tickets%ROWTYPE; bal bigint;
BEGIN
 IF p_game IS NULL OR p_game NOT IN ('blackjack','onecard','solitaire','freecell') OR p_stake IS NULL OR p_stake NOT BETWEEN 1 AND 100 OR p_request_id IS NULL THEN RAISE EXCEPTION 'CASINO_BAD_AMOUNT'; END IF;
 PERFORM 1 FROM public.game_profiles WHERE id=u FOR UPDATE;
 SELECT * INTO t FROM public.game_casino_tickets WHERE id=p_request_id;
 IF FOUND THEN IF t.profile_id<>u OR t.game<>p_game OR t.stake<>p_stake THEN RAISE EXCEPTION 'CASINO_BAD_TICKET'; END IF; RETURN public._gemu_casino_state(u)||jsonb_build_object('ticket',to_jsonb(t)-'profile_id'); END IF;
 IF EXISTS(SELECT 1 FROM public.game_casino_tickets WHERE profile_id=u AND settled_at IS NULL) THEN RAISE EXCEPTION 'CASINO_PENDING'; END IF;
 SELECT * INTO c FROM public.game_casino_settings WHERE id=1 FOR SHARE;
 IF p_revision IS DISTINCT FROM c.revision THEN RAISE EXCEPTION 'CASINO_CONFIG_CHANGED'; END IF;
 INSERT INTO public.game_casino_wallets(profile_id) VALUES(u) ON CONFLICT DO NOTHING;
 SELECT chips INTO bal FROM public.game_casino_wallets WHERE profile_id=u FOR UPDATE;
 IF bal<p_stake THEN RAISE EXCEPTION 'CASINO_NO_CHIPS'; END IF;
 IF bal+p_stake>1000000000 THEN RAISE EXCEPTION 'CASINO_LIMIT'; END IF;
 UPDATE public.game_casino_wallets SET chips=chips-p_stake WHERE profile_id=u;
 INSERT INTO public.game_casino_tickets(id,profile_id,game,stake,odds,revision) VALUES(p_request_id,u,p_game,p_stake,c.odds->p_game,c.revision) RETURNING * INTO t;
 INSERT INTO public.game_casino_ledger(profile_id,request_id,kind,chips_delta,ticket_id) VALUES(u,p_request_id,'stake',-p_stake,p_request_id);
 RETURN public._gemu_casino_state(u)||jsonb_build_object('ticket',to_jsonb(t)-'profile_id');
END $$;
CREATE OR REPLACE FUNCTION public.gemu_casino_ticket(p_token text,p_ticket uuid,p_game text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE u uuid:=public._gemu_bank_user(p_token); t public.game_casino_tickets%ROWTYPE;
BEGIN
 SELECT * INTO t FROM public.game_casino_tickets WHERE id=p_ticket AND profile_id=u AND game=p_game;
 IF NOT FOUND THEN RAISE EXCEPTION 'CASINO_BAD_TICKET'; END IF;
 RETURN to_jsonb(t)-'profile_id';
END $$;
CREATE OR REPLACE FUNCTION public.gemu_casino_settle(p_token text,p_ticket uuid,p_game text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,extensions AS $$
DECLARE u uuid:=public._gemu_bank_user(p_token); t public.game_casino_tickets%ROWTYPE; b bytea; r integer; result text; pay integer;
BEGIN
 PERFORM 1 FROM public.game_profiles WHERE id=u FOR UPDATE;
 SELECT * INTO t FROM public.game_casino_tickets WHERE id=p_ticket AND profile_id=u AND game=p_game FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'CASINO_BAD_TICKET'; END IF;
 IF t.settled_at IS NOT NULL THEN RETURN public._gemu_casino_state(u)||jsonb_build_object('ticket',to_jsonb(t)-'profile_id'); END IF;
 -- 0~99 균등 추첨: 나머지 편향 제거, 클라이언트가 승패/배당을 지정하지 못함.
 LOOP b:=gen_random_bytes(1); r:=get_byte(b,0); EXIT WHEN r<200; END LOOP;
 r:=r%100;
 IF r<(t.odds->>0)::integer THEN result:='win'; pay:=t.stake*2;
 ELSIF r<(t.odds->>0)::integer+(t.odds->>1)::integer THEN result:='push'; pay:=t.stake;
 ELSE result:='lose'; pay:=0; END IF;
 IF EXISTS(SELECT 1 FROM public.game_casino_wallets WHERE profile_id=u AND chips+pay>1000000000) THEN RAISE EXCEPTION 'CASINO_LIMIT'; END IF;
 UPDATE public.game_casino_wallets SET chips=chips+pay WHERE profile_id=u;
 UPDATE public.game_casino_tickets SET outcome=result,payout=pay,settled_at=now() WHERE id=p_ticket RETURNING * INTO t;
 INSERT INTO public.game_casino_ledger(profile_id,request_id,kind,chips_delta,ticket_id) VALUES(u,p_ticket,'settle',pay,p_ticket);
 RETURN public._gemu_casino_state(u)||jsonb_build_object('ticket',to_jsonb(t)-'profile_id');
END $$;
CREATE OR REPLACE FUNCTION public.gemu_casino_admin_get(p_token text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE u uuid:=public._gemu_bank_user(p_token);
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.game_profiles WHERE id=u AND is_developer IS TRUE) THEN RAISE EXCEPTION 'CASINO_DEV_ONLY'; END IF;
 RETURN public._gemu_casino_config()||jsonb_build_object('history',coalesce((SELECT jsonb_agg(to_jsonb(l) ORDER BY revision DESC) FROM (SELECT * FROM public.game_casino_settings_log ORDER BY revision DESC LIMIT 20) l),'[]'::jsonb));
END $$;
CREATE OR REPLACE FUNCTION public.gemu_casino_admin_set(p_token text,p_revision integer,p_buy integer,p_sell integer,p_odds jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE u uuid:=public._gemu_bank_user(p_token); g text; v jsonb; n integer; s integer; a jsonb; c public.game_casino_settings%ROWTYPE;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.game_profiles WHERE id=u AND is_developer IS TRUE) THEN RAISE EXCEPTION 'CASINO_DEV_ONLY'; END IF;
 IF p_buy IS NULL OR p_sell IS NULL OR p_buy NOT BETWEEN 1 AND 10000 OR p_sell NOT BETWEEN 1 AND p_buy THEN RAISE EXCEPTION 'CASINO_BAD_RATE'; END IF;
 IF p_odds IS NULL OR jsonb_typeof(p_odds)<>'object' THEN RAISE EXCEPTION 'CASINO_BAD_ODDS'; END IF;
 IF (SELECT count(*) FROM jsonb_object_keys(p_odds))<>4 THEN RAISE EXCEPTION 'CASINO_BAD_ODDS'; END IF;
 FOREACH g IN ARRAY ARRAY['blackjack','onecard','solitaire','freecell'] LOOP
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
REVOKE ALL ON FUNCTION public._gemu_casino_config(),public._gemu_casino_state(uuid) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.gemu_casino_config(),public.gemu_casino_state(text),public.gemu_casino_exchange(text,text,integer,integer,uuid),public.gemu_casino_start(text,text,integer,integer,uuid),public.gemu_casino_ticket(text,uuid,text),public.gemu_casino_settle(text,uuid,text),public.gemu_casino_admin_get(text),public.gemu_casino_admin_set(text,integer,integer,integer,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.gemu_casino_config(),public.gemu_casino_state(text),public.gemu_casino_exchange(text,text,integer,integer,uuid),public.gemu_casino_start(text,text,integer,integer,uuid),public.gemu_casino_ticket(text,uuid,text),public.gemu_casino_settle(text,uuid,text),public.gemu_casino_admin_get(text),public.gemu_casino_admin_set(text,integer,integer,integer,jsonb) TO anon,authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
