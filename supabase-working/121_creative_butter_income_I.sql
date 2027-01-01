-- 제1 운영 DB 전용. 선행 53,74,119. 기존 잔액·원장·게임 보상 함수 유지.
BEGIN;
SET LOCAL lock_timeout='10s';
DO $$ BEGIN
 IF to_regprocedure('public._acx_cash_delta(uuid,bigint,text)') IS NULL OR to_regprocedure('public._acx_cash(uuid)') IS NULL OR to_regprocedure('public._gemu_bank_user(text)') IS NULL OR to_regprocedure('public.gemu_creative_identity(text)') IS NULL THEN
  RAISE EXCEPTION 'Creative 120 requires SQL 53,74,119';
 END IF;
END $$;
CREATE TABLE IF NOT EXISTS public.creative_economy_config(
 singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton), start_date date NOT NULL
);
INSERT INTO public.creative_economy_config(singleton,start_date) VALUES(true,(now() AT TIME ZONE 'Asia/Seoul')::date) ON CONFLICT DO NOTHING;
CREATE TABLE IF NOT EXISTS public.creative_butter_wallet(
 profile_id uuid PRIMARY KEY REFERENCES public.game_profiles(id) ON DELETE CASCADE,
 units bigint NOT NULL DEFAULT 0 CHECK(units>=0), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.creative_butter_events(
 profile_id uuid NOT NULL, request_id uuid NOT NULL, kind text NOT NULL CHECK(kind IN ('buy','donate')),
 recipient_id uuid, units bigint NOT NULL CHECK(units>0 AND units%1000=0),
 cost_silver bigint NOT NULL CHECK(cost_silver>=0),
 event_date date NOT NULL DEFAULT ((now() AT TIME ZONE 'Asia/Seoul')::date),
 created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(profile_id,request_id),
 CHECK((kind='buy' AND recipient_id IS NULL AND cost_silver=units/1000*1100) OR (kind='donate' AND recipient_id IS NOT NULL AND recipient_id<>profile_id AND cost_silver=0))
);
CREATE INDEX IF NOT EXISTS creative_butter_recipient_day_idx ON public.creative_butter_events(recipient_id,event_date) WHERE kind='donate';
CREATE TABLE IF NOT EXISTS public.creative_income_runs(
 income_date date PRIMARY KEY, cursor_uid uuid, completed_at timestamptz, updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.creative_income_payments(
 income_date date NOT NULL, creator_id uuid NOT NULL,
 peak_sum bigint NOT NULL CHECK(peak_sum>=0), cumulative_players bigint NOT NULL CHECK(cumulative_players>=0),
 new_reward_players bigint NOT NULL CHECK(new_reward_players>=0), daily_players bigint NOT NULL CHECK(daily_players>=0),
 active_seconds bigint NOT NULL CHECK(active_seconds>=0), returning_players bigint NOT NULL CHECK(returning_players>=0),
 donation_butter bigint NOT NULL CHECK(donation_butter>=0),
 donation_silver bigint NOT NULL CHECK(donation_silver>=0), peak_silver bigint NOT NULL CHECK(peak_silver>=0),
 new_player_coins bigint NOT NULL CHECK(new_player_coins>=0), playtime_coins bigint NOT NULL CHECK(playtime_coins>=0),
 returning_coins bigint NOT NULL CHECK(returning_coins>=0), total_silver bigint NOT NULL CHECK(total_silver>=0),
 paid_at timestamptz, state text NOT NULL CHECK(state IN ('paid','zero','account_missing')),
 PRIMARY KEY(income_date,creator_id)
);
CREATE INDEX IF NOT EXISTS creative_income_payments_creator_idx ON public.creative_income_payments(creator_id,income_date DESC);
DO $$ DECLARE n text; BEGIN
 FOREACH n IN ARRAY ARRAY['creative_economy_config','creative_butter_wallet','creative_butter_events','creative_income_runs','creative_income_payments'] LOOP
  EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',n);
  EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY',n);
  EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC,anon,authenticated',n);
  EXECUTE format('GRANT SELECT,INSERT,UPDATE,DELETE ON public.%I TO service_role',n);
 END LOOP;
END $$;
CREATE OR REPLACE FUNCTION public.gemu_creative_wallet(p_uid uuid)
RETURNS jsonb LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path=pg_catalog,public AS $$
 SELECT jsonb_build_object('ok',true,'butter',coalesce((SELECT units FROM public.creative_butter_wallet WHERE profile_id=p_uid),0),
 'cash_silver',public._acx_cash(p_uid),'start_date',(SELECT start_date FROM public.creative_economy_config WHERE singleton))
$$;
-- All balance modifications are serialized on the donor/purchaser's existing profile row.
-- A retry of the same request_id returns without charging or donating twice.
CREATE OR REPLACE FUNCTION public.gemu_creative_butter_buy(p_uid uuid,p_token text,p_lots integer,p_request uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE prev public.creative_butter_events; amount bigint; cost bigint;
BEGIN
 IF public._gemu_bank_user(p_token) IS DISTINCT FROM p_uid THEN RAISE EXCEPTION 'BANK_AUTH_REQUIRED'; END IF;
 IF p_lots IS NULL OR p_lots NOT BETWEEN 1 AND 1000 OR p_request IS NULL THEN RAISE EXCEPTION 'BAD_BUTTER_AMOUNT'; END IF;
 amount:=p_lots::bigint*1000; cost:=p_lots::bigint*1100;
 PERFORM 1 FROM public.game_profiles WHERE id=p_uid FOR UPDATE;
 SELECT * INTO prev FROM public.creative_butter_events WHERE profile_id=p_uid AND request_id=p_request;
 IF FOUND THEN
  IF prev.kind<>'buy' OR prev.units<>amount THEN RAISE EXCEPTION 'REQUEST_CONFLICT'; END IF;
  RETURN public.gemu_creative_wallet(p_uid)||jsonb_build_object('reused',true);
 END IF;
 PERFORM public._acx_cash_delta(p_uid,-cost,'크리에이티브 버터 구매');
 INSERT INTO public.creative_butter_wallet(profile_id,units) VALUES(p_uid,amount) ON CONFLICT(profile_id) DO UPDATE SET units=creative_butter_wallet.units+EXCLUDED.units,updated_at=now();
 INSERT INTO public.creative_butter_events(profile_id,request_id,kind,units,cost_silver) VALUES(p_uid,p_request,'buy',amount,cost);
 RETURN public.gemu_creative_wallet(p_uid);
END $$;
-- Recipient is resolved from the second database by the trusted Worker (not accepted from a public RPC).
CREATE OR REPLACE FUNCTION public.gemu_creative_butter_donate(p_uid uuid,p_token text,p_recipient uuid,p_lots integer,p_request uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE prev public.creative_butter_events; amount bigint;
BEGIN
 IF public._gemu_bank_user(p_token) IS DISTINCT FROM p_uid THEN RAISE EXCEPTION 'BANK_AUTH_REQUIRED'; END IF;
 IF p_lots IS NULL OR p_lots NOT BETWEEN 1 AND 1000 OR p_request IS NULL THEN RAISE EXCEPTION 'BAD_BUTTER_AMOUNT'; END IF;
 IF p_uid=p_recipient OR p_recipient IS NULL THEN RAISE EXCEPTION 'SELF_DONATION'; END IF;
 amount:=p_lots::bigint*1000;
 PERFORM 1 FROM public.game_profiles WHERE id=p_uid FOR UPDATE;
 SELECT * INTO prev FROM public.creative_butter_events WHERE profile_id=p_uid AND request_id=p_request;
 IF FOUND THEN
  IF prev.kind<>'donate' OR prev.units<>amount OR prev.recipient_id IS DISTINCT FROM p_recipient THEN RAISE EXCEPTION 'REQUEST_CONFLICT'; END IF;
  RETURN public.gemu_creative_wallet(p_uid)||jsonb_build_object('reused',true);
 END IF;
 IF NOT EXISTS(SELECT 1 FROM public.game_profiles WHERE id=p_recipient) THEN RAISE EXCEPTION 'CREATOR_NOT_FOUND'; END IF;
 UPDATE public.creative_butter_wallet SET units=units-amount,updated_at=now() WHERE profile_id=p_uid AND units>=amount;
 IF NOT FOUND THEN RAISE EXCEPTION 'NOT_ENOUGH_BUTTER'; END IF;
 INSERT INTO public.creative_butter_events(profile_id,request_id,kind,recipient_id,units,cost_silver) VALUES(p_uid,p_request,'donate',p_recipient,amount,0);
 RETURN public.gemu_creative_wallet(p_uid);
END $$;
-- Read from main authoritative ledger; no mutation by dashboard.
CREATE OR REPLACE FUNCTION public.gemu_creative_income_main(p_uid uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public AS $$
 SELECT jsonb_build_object('ok',true,'today_butter',coalesce((SELECT sum(units) FROM public.creative_butter_events WHERE recipient_id=p_uid AND kind='donate' AND event_date=(now() AT TIME ZONE 'Asia/Seoul')::date),0),
 'yesterday_butter',coalesce((SELECT sum(units) FROM public.creative_butter_events WHERE recipient_id=p_uid AND kind='donate' AND event_date=(now() AT TIME ZONE 'Asia/Seoul')::date-1),0),
 'total_butter',coalesce((SELECT sum(units) FROM public.creative_butter_events WHERE recipient_id=p_uid AND kind='donate'),0),
 'total_paid_silver',coalesce((SELECT sum(total_silver) FROM public.creative_income_payments WHERE creator_id=p_uid AND state='paid'),0),
 'history',coalesce((SELECT jsonb_agg(to_jsonb(x) - 'creator_id' ORDER BY income_date DESC) FROM (SELECT * FROM public.creative_income_payments WHERE creator_id=p_uid ORDER BY income_date DESC LIMIT 31)x),'[]'::jsonb),
 'start_date',(SELECT start_date FROM public.creative_economy_config WHERE singleton))
$$;
CREATE OR REPLACE FUNCTION public.gemu_creative_next_settlement()
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public AS $$
 WITH bounds AS(SELECT start_date, (now() AT TIME ZONE 'Asia/Seoul')::date - CASE WHEN (now() AT TIME ZONE 'Asia/Seoul')::time >= time '08:30' THEN 1 ELSE 2 END AS due FROM public.creative_economy_config WHERE singleton),
 due_dates AS(SELECT d::date AS income_date FROM bounds b CROSS JOIN LATERAL generate_series(b.start_date::timestamp,b.due::timestamp,interval '1 day')d)
 SELECT coalesce((SELECT jsonb_build_object('day',d.income_date,'cursor',r.cursor_uid) FROM due_dates d LEFT JOIN public.creative_income_runs r USING(income_date) WHERE r.completed_at IS NULL ORDER BY d.income_date LIMIT 1),'{}'::jsonb)
$$;
-- Only a trusted Worker can submit second-DB statistics; main independently computes currency.
-- No past day before the 08:30 KST gate and no duplicate day/creator payment.
CREATE OR REPLACE FUNCTION public.gemu_creative_settle_batch(p_day date,p_after uuid,p_rows jsonb,p_done boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE r public.creative_income_runs; j jsonb; v uuid; last_uid uuid; n bigint; cum bigint; fresh bigint; daily bigint; sec bigint; ret bigint; b bigint; ds bigint; ps bigint; tc bigint; rc bigint; total bigint; state text; start_day date; due date;
BEGIN
 SELECT start_date INTO start_day FROM public.creative_economy_config WHERE singleton;
 due:=(now() AT TIME ZONE 'Asia/Seoul')::date-CASE WHEN (now() AT TIME ZONE 'Asia/Seoul')::time>=time '08:30' THEN 1 ELSE 2 END;
 IF p_day IS NULL OR p_day<start_day OR p_day>due OR p_done IS NULL OR jsonb_typeof(p_rows) IS DISTINCT FROM 'array' OR jsonb_array_length(p_rows)>50 OR (jsonb_array_length(p_rows)=0 AND NOT p_done) THEN RAISE EXCEPTION 'BAD_SETTLEMENT'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('creative-settle:'||p_day::text,0));
 INSERT INTO public.creative_income_runs(income_date) VALUES(p_day) ON CONFLICT DO NOTHING;
 SELECT * INTO r FROM public.creative_income_runs WHERE income_date=p_day FOR UPDATE;
 IF r.completed_at IS NOT NULL OR r.cursor_uid IS DISTINCT FROM p_after THEN RETURN jsonb_build_object('ok',true,'stale',true,'done',r.completed_at IS NOT NULL,'cursor',r.cursor_uid); END IF;
 last_uid:=p_after;
 FOR j IN SELECT value FROM jsonb_array_elements(p_rows) LOOP
  v:=(j->>'creator_id')::uuid; n:=(j->>'peak_sum')::bigint; cum:=(j->>'cumulative_players')::bigint; fresh:=(j->>'new_reward_players')::bigint;
  daily:=(j->>'daily_players')::bigint; sec:=(j->>'active_seconds')::bigint; ret:=(j->>'returning_players')::bigint;
  IF v IS NULL OR (last_uid IS NOT NULL AND v<=last_uid) OR n IS NULL OR cum IS NULL OR fresh IS NULL OR daily IS NULL OR sec IS NULL OR ret IS NULL OR least(n,cum,fresh,daily,sec,ret)<0 OR fresh>cum OR daily>cum OR ret>daily OR (cum<3 AND fresh<>0) THEN RAISE EXCEPTION 'BAD_SETTLEMENT_ROW'; END IF;
  last_uid:=v;
  -- On the first eligible date, include previously recorded qualified players once.
  IF p_day=start_day THEN fresh:=CASE WHEN cum>=3 THEN cum ELSE 0 END; END IF;
  SELECT coalesce(sum(units),0) INTO b FROM public.creative_butter_events WHERE recipient_id=v AND event_date=p_day AND kind='donate';
  ds:=(b/1000)*800; ps:=CASE WHEN n>=120 THEN floor(n::numeric*500/24)::bigint ELSE 0 END;
  tc:=sec/600; rc:=CASE WHEN ret>=3 THEN ret ELSE 0 END;
  total:=ds+ps+(fresh+tc+rc)*1000;
  IF EXISTS(SELECT 1 FROM public.creative_income_payments WHERE income_date=p_day AND creator_id=v) THEN CONTINUE; END IF;
  state:='zero';
  IF total>0 THEN
   PERFORM 1 FROM public.game_profiles WHERE id=v FOR UPDATE;
   IF FOUND THEN PERFORM public._acx_cash_delta(v,total,'크리에이티브 일일 수익 '||p_day::text); state:='paid';
   ELSE state:='account_missing'; END IF;
  END IF;
  INSERT INTO public.creative_income_payments(income_date,creator_id,peak_sum,cumulative_players,new_reward_players,daily_players,active_seconds,returning_players,donation_butter,donation_silver,peak_silver,new_player_coins,playtime_coins,returning_coins,total_silver,paid_at,state)
  VALUES(p_day,v,n,cum,fresh,daily,sec,ret,b,ds,ps,fresh,tc,rc,total,CASE WHEN state='paid' THEN now() END,state);
 END LOOP;
 UPDATE public.creative_income_runs SET cursor_uid=last_uid,completed_at=CASE WHEN p_done THEN now() END,updated_at=now() WHERE income_date=p_day;
 RETURN jsonb_build_object('ok',true,'done',p_done,'cursor',last_uid);
END $$;
DO $$ DECLARE f record; BEGIN
 FOR f IN SELECT p.oid::regprocedure AS sig FROM pg_proc p WHERE p.pronamespace='public'::regnamespace AND p.proname IN ('gemu_creative_wallet','gemu_creative_butter_buy','gemu_creative_butter_donate','gemu_creative_income_main','gemu_creative_next_settlement','gemu_creative_settle_batch') LOOP
  EXECUTE 'REVOKE ALL ON FUNCTION '||f.sig||' FROM PUBLIC,anon,authenticated';
  EXECUTE 'GRANT EXECUTE ON FUNCTION '||f.sig||' TO service_role';
 END LOOP;
END $$;
NOTIFY pgrst,'reload schema';
COMMIT;
