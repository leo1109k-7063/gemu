-- 게임놀이터 90 / 도박 근절 캠페인 — 영상 31초 시청 후 '도박 근절 서명' 시 계정당 1회 50코인 지급 + 2시간 카지노 차단
-- 선행: 53(은행 토큰 _gemu_bank_user) · 69·70·73·80·82(카지노) · 84(교사 페널티 _penalty_assert_casino_allowed) · 86(ㅊㅁㄱ 환전 몰수)
--  · game_gambling_pledges : 서명 기록. profile_id UNIQUE → 계정당 평생 1회만 서명·50코인 수령.
--      casino_blocked_until = signed_at + interval '2 hours' (서명 시점부터 2시간 카지노 이용 제한).
--  · gemu_gambling_pledge_status(p_token) : signed_ever / signed_today(호환) / blocked / blocked_until / remaining_seconds / coins
--      + is_tester_or_above (테스터 역할 · 개발자 · 교사 = 테스터 이상: 프론트에서 다크 패턴을 끄는 데 씁니다. 63번 game_tester_roles / 72번 역할 판별과 같은 기준)
--  · gemu_sign_gambling_pledge(p_token, p_watched_seconds) :
--      WATCH_NOT_COMPLETE (p_watched_seconds < 31) · ALREADY_SIGNED (이미 서명한 계정) 거부.
--      통과 시 서명 기록 INSERT + game_profiles.coins += 50 + coin_transactions('도박 근절 서명 보상') INSERT.
--  · 카지노 차단(서버) : public._pledge_assert_casino_allowed(u) 가 casino_blocked_until > now() 이면
--      'GAMBLING_PLEDGE_BLOCKED' 예외. 기존 84번 _penalty_assert_casino_allowed(casino_banned) 검사는 그대로 둔다.
--      - gemu_casino_exchange : 86번 원문 그대로 + buy 일 때만 pledge 검사 1줄 추가(ㅊㅁㄱ sell 몰수 로직·sell·멱등성 그대로).
--      - gemu_casino_start    : 84번 원문 그대로 + pledge 검사 1줄 추가.
--      - gemu_casino_horse_bet: 84번 원문 그대로 + pledge 검사 1줄 추가.
--      (정산·취소·sell 은 막지 않는다 — 이미 시작한 판·기존 칩의 정리는 허용)
--  · 재실행 안전(CREATE TABLE IF NOT EXISTS + CREATE OR REPLACE).
BEGIN;
SELECT pg_advisory_xact_lock(691210,1);

/* ---------- 0. 선행 확인 ---------- */
DO $$ BEGIN
  IF to_regclass('public.game_profiles') IS NULL OR to_regclass('public.coin_transactions') IS NULL THEN
    RAISE EXCEPTION '기본 게임 테이블이 없습니다';
  END IF;
  IF to_regprocedure('public._gemu_bank_user(text)') IS NULL THEN
    RAISE EXCEPTION '53번 은행 SQL 먼저 실행';
  END IF;
  IF to_regprocedure('public.gemu_casino_exchange(text,text,integer,integer,uuid)') IS NULL
     OR to_regprocedure('public.gemu_casino_start(text,text,integer,integer,uuid)') IS NULL
     OR to_regprocedure('public.gemu_casino_horse_bet(text,integer,uuid)') IS NULL THEN
    RAISE EXCEPTION '69·73·80·82·84번 카지노 SQL 먼저 실행';
  END IF;
  IF to_regprocedure('public._penalty_assert_casino_allowed(uuid)') IS NULL THEN
    RAISE EXCEPTION '84번 교사 페널티 SQL 먼저 실행';
  END IF;
  IF to_regclass('public.game_penalty_logs') IS NULL THEN
    RAISE EXCEPTION '84번 교사 페널티 SQL 먼저 실행';
  END IF;
  IF to_regclass('public.game_tester_roles') IS NULL THEN
    RAISE EXCEPTION '63번 테스터 SQL 먼저 실행';
  END IF;
END $$;

/* ---------- 1. 도박 근절 서명 표 (계정당 평생 1회) ---------- */
CREATE TABLE IF NOT EXISTS public.game_gambling_pledges (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  profile_id uuid NOT NULL UNIQUE REFERENCES public.game_profiles(id) ON DELETE CASCADE,
  signed_at timestamptz NOT NULL DEFAULT now(),
  casino_blocked_until timestamptz NOT NULL,
  reward_coins integer NOT NULL DEFAULT 50 CHECK (reward_coins >= 0),
  pledge_date date NOT NULL DEFAULT ((now() AT TIME ZONE 'Asia/Seoul')::date),
  created_at timestamptz NOT NULL DEFAULT now()
);
-- 이미 다른 이름으로 만들어졌더라도 계정당 1회를 보장한다.
CREATE UNIQUE INDEX IF NOT EXISTS game_gambling_pledges_profile_uidx ON public.game_gambling_pledges(profile_id);
CREATE INDEX IF NOT EXISTS game_gambling_pledges_blocked_idx ON public.game_gambling_pledges(casino_blocked_until);
ALTER TABLE public.game_gambling_pledges ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.game_gambling_pledges FROM PUBLIC, anon, authenticated;

/* ---------- 2. 카지노 차단 도우미 (84번 _penalty_assert_casino_allowed 와 별개) ---------- */
CREATE OR REPLACE FUNCTION public._pledge_casino_blocked_until(p_id uuid) RETURNS timestamptz
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public AS $$
 SELECT casino_blocked_until FROM public.game_gambling_pledges
  WHERE profile_id=p_id AND casino_blocked_until > now();
$$;
CREATE OR REPLACE FUNCTION public._pledge_assert_casino_allowed(p_id uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE b timestamptz := public._pledge_casino_blocked_until(p_id);
BEGIN
 IF b IS NOT NULL THEN
  RAISE EXCEPTION 'GAMBLING_PLEDGE_BLOCKED: 도박 근절 서명 후 2시간 동안 카지노 이용이 제한됩니다.';
 END IF;
END $$;
REVOKE ALL ON FUNCTION public._pledge_casino_blocked_until(uuid), public._pledge_assert_casino_allowed(uuid) FROM PUBLIC, anon, authenticated;

/* ---------- 3. 본인 서명 상태 조회 ---------- */
CREATE OR REPLACE FUNCTION public.gemu_gambling_pledge_status(p_token text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE u uuid:=public._gemu_bank_user(p_token);
DECLARE pl public.game_gambling_pledges%ROWTYPE;
DECLARE v_remaining integer:=0;
DECLARE v_coins integer;
DECLARE v_dev boolean:=false; DECLARE v_teacher boolean:=false; DECLARE v_tester boolean:=false;
BEGIN
 SELECT * INTO pl FROM public.game_gambling_pledges WHERE profile_id=u;
 SELECT coins, coalesce(is_developer,false), coalesce(is_teacher,false) INTO v_coins, v_dev, v_teacher FROM public.game_profiles WHERE id=u;
 v_tester := EXISTS(SELECT 1 FROM public.game_tester_roles WHERE profile_id=u);
 IF pl.profile_id IS NOT NULL AND pl.casino_blocked_until > now() THEN
  v_remaining := ceil(extract(epoch FROM (pl.casino_blocked_until - now())))::integer;
 END IF;
 RETURN jsonb_build_object(
  'ok', true,
  'signed_ever', pl.profile_id IS NOT NULL,
  'signed_today', pl.profile_id IS NOT NULL AND pl.pledge_date = (now() AT TIME ZONE 'Asia/Seoul')::date,
  'signed_at', pl.signed_at,
  'blocked', v_remaining > 0,
  'blocked_until', pl.casino_blocked_until,
  'remaining_seconds', v_remaining,
  'reward_coins', 50,
  'coins', v_coins,
  'is_tester_or_above', (v_dev OR v_teacher OR v_tester),
  'is_developer', v_dev,
  'is_teacher', v_teacher,
  'is_tester', v_tester
 );
END $$;
REVOKE ALL ON FUNCTION public.gemu_gambling_pledge_status(text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.gemu_gambling_pledge_status(text) TO anon,authenticated;

/* ---------- 4. 도박 근절 서명 (계정당 1회 · 50코인 · 2시간 카지노 차단) ---------- */
CREATE OR REPLACE FUNCTION public.gemu_sign_gambling_pledge(p_token text, p_watched_seconds numeric)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE u uuid:=public._gemu_bank_user(p_token);
DECLARE v_now timestamptz:=now();
DECLARE v_coins integer;
BEGIN
 IF p_watched_seconds IS NULL OR p_watched_seconds < 31 THEN RAISE EXCEPTION 'WATCH_NOT_COMPLETE'; END IF;
 SELECT coins INTO v_coins FROM public.game_profiles WHERE id=u FOR UPDATE;
 IF EXISTS(SELECT 1 FROM public.game_gambling_pledges WHERE profile_id=u) THEN RAISE EXCEPTION 'ALREADY_SIGNED'; END IF;
 IF v_coins::bigint + 50 > 2147483647 THEN RAISE EXCEPTION 'COIN_LIMIT'; END IF;
 BEGIN
  INSERT INTO public.game_gambling_pledges(profile_id, signed_at, casino_blocked_until, reward_coins, pledge_date)
  VALUES (u, v_now, v_now + interval '2 hours', 50, (v_now AT TIME ZONE 'Asia/Seoul')::date);
 EXCEPTION WHEN unique_violation THEN RAISE EXCEPTION 'ALREADY_SIGNED';
 END;
 UPDATE public.game_profiles SET coins=coins+50, updated_at=now() WHERE id=u;
 INSERT INTO public.coin_transactions(profile_id, amount, reason) VALUES (u, 50, '도박 근절 서명 보상');
 RETURN public.gemu_gambling_pledge_status(p_token) || jsonb_build_object('signed', true, 'reward', 50);
END $$;
REVOKE ALL ON FUNCTION public.gemu_sign_gambling_pledge(text,numeric) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.gemu_sign_gambling_pledge(text,numeric) TO anon,authenticated;

/* ---------- 5. 카지노 차단 ①: gemu_casino_exchange (86번 원문 그대로 + buy 일 때 pledge 검사 1줄) ---------- */
CREATE OR REPLACE FUNCTION public.gemu_casino_exchange(p_token text,p_kind text,p_amount integer,p_revision integer,p_request_id uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE u uuid:=public._gemu_bank_user(p_token); c public.game_casino_settings%ROWTYPE; cash integer; chips bigint; cost integer; dc integer; dh integer; lg public.game_casino_ledger%ROWTYPE; seized boolean:=false;
BEGIN
 IF p_kind IS NULL OR p_kind NOT IN ('buy','sell') OR p_amount IS NULL OR p_amount NOT BETWEEN 1 AND 100000 OR p_request_id IS NULL THEN RAISE EXCEPTION 'CASINO_BAD_AMOUNT'; END IF;
 SELECT coins INTO cash FROM public.game_profiles WHERE id=u FOR UPDATE;
 IF EXISTS(SELECT 1 FROM public.game_casino_ledger WHERE profile_id=u AND kind=p_kind AND request_id=p_request_id) THEN
  SELECT * INTO lg FROM public.game_casino_ledger WHERE profile_id=u AND kind=p_kind AND request_id=p_request_id;
  IF lg.chips_delta <> (CASE WHEN p_kind='buy' THEN p_amount::bigint ELSE -(p_amount::bigint) END) THEN
   RAISE EXCEPTION 'CASINO_BAD_REQUEST';
  END IF;
  IF p_kind='sell' AND u='db262b02-8897-4007-bcd8-1f70d729527a'::uuid AND lg.coins_delta=0 THEN
   SELECT floor(p_amount::numeric*sell_rate/100)::integer INTO cost FROM public.game_casino_settings WHERE id=1;
   RETURN public._gemu_casino_state(u)||jsonb_build_object('seized',true,'seized_coins',cost);
  END IF;
  RETURN public._gemu_casino_state(u);
 END IF;
 IF p_kind='buy' THEN PERFORM public._penalty_assert_casino_allowed(u); PERFORM public._pledge_assert_casino_allowed(u); END IF;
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
  IF u='db262b02-8897-4007-bcd8-1f70d729527a'::uuid THEN dc:=0; seized:=true; END IF;
 END IF;
 IF cash::bigint+dc>2147483647 OR (chips+dh>999999800 AND p_kind='buy') THEN RAISE EXCEPTION 'CASINO_LIMIT'; END IF;
 UPDATE public.game_profiles SET coins=coins+dc,updated_at=now() WHERE id=u;
 UPDATE public.game_casino_wallets w SET chips=w.chips+dh WHERE profile_id=u;
 IF NOT seized THEN
  INSERT INTO public.coin_transactions(profile_id,amount,reason) VALUES(u,dc,CASE WHEN p_kind='buy' THEN '카지노 칩 구매' ELSE '카지노 칩 판매' END);
 END IF;
 INSERT INTO public.game_casino_ledger(profile_id,request_id,kind,chips_delta,coins_delta) VALUES(u,p_request_id,p_kind,dh,dc);
 IF seized THEN
  INSERT INTO public.game_penalty_logs(profile_id,action,amount_silver,reason,detail)
  VALUES(u,'coin_reclaim',cost::bigint*1000,'칩→코인 환전 몰수',jsonb_build_object('chips_sold',p_amount,'coins_seized',cost,'request_id',p_request_id));
  RETURN public._gemu_casino_state(u)||jsonb_build_object('seized',true,'seized_coins',cost);
 END IF;
 RETURN public._gemu_casino_state(u);
END $$;
REVOKE ALL ON FUNCTION public.gemu_casino_exchange(text,text,integer,integer,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.gemu_casino_exchange(text,text,integer,integer,uuid) TO anon,authenticated;

/* ---------- 6. 카지노 차단 ②: gemu_casino_start (84번 원문 그대로 + pledge 검사 1줄) ---------- */
CREATE OR REPLACE FUNCTION public.gemu_casino_start(p_token text,p_game text,p_stake integer,p_revision integer,p_request_id uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,extensions AS $$
DECLARE u uuid:=public._gemu_bank_user(p_token); c public.game_casino_settings%ROWTYPE; t public.game_casino_tickets%ROWTYPE; bal bigint; tg text; sd bigint;
BEGIN
 IF p_game IS NULL OR p_game NOT IN ('blackjack','baccarat','poker','slots','roulette') OR p_stake IS NULL OR p_stake NOT BETWEEN 1 AND 1500 OR p_request_id IS NULL THEN RAISE EXCEPTION 'CASINO_BAD_AMOUNT'; END IF;
 PERFORM 1 FROM public.game_profiles WHERE id=u FOR UPDATE;
 SELECT * INTO t FROM public.game_casino_tickets WHERE id=p_request_id;
 IF FOUND THEN
  IF t.profile_id<>u OR t.game<>p_game OR t.stake<>p_stake THEN RAISE EXCEPTION 'CASINO_BAD_TICKET'; END IF;
  RETURN public._gemu_casino_state(u)||jsonb_build_object('ticket',to_jsonb(t)-'profile_id');
 END IF;
 PERFORM public._penalty_assert_casino_allowed(u);
 PERFORM public._pledge_assert_casino_allowed(u);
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
REVOKE ALL ON FUNCTION public.gemu_casino_start(text,text,integer,integer,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.gemu_casino_start(text,text,integer,integer,uuid) TO anon,authenticated;

/* ---------- 7. 카지노 차단 ③: gemu_casino_horse_bet (84번 원문 그대로 + pledge 검사 1줄) ---------- */
CREATE OR REPLACE FUNCTION public.gemu_casino_horse_bet(p_token text,p_stake integer,p_request_id uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE u uuid:=public._gemu_bank_user(p_token); l public.game_casino_ledger%ROWTYPE; bal bigint;
BEGIN
 IF p_stake IS NULL OR p_stake NOT BETWEEN 1 AND 1500 OR p_request_id IS NULL THEN RAISE EXCEPTION 'CASINO_BAD_AMOUNT'; END IF;
 PERFORM 1 FROM public.game_profiles WHERE id=u FOR UPDATE;
 SELECT * INTO l FROM public.game_casino_ledger WHERE profile_id=u AND request_id=p_request_id;
 IF FOUND THEN
  IF l.kind<>'stake' OR l.chips_delta<>-p_stake THEN RAISE EXCEPTION 'CASINO_BAD_REQUEST'; END IF;
  RETURN public._gemu_casino_state(u);
 END IF;
 PERFORM public._penalty_assert_casino_allowed(u);
 PERFORM public._pledge_assert_casino_allowed(u);
 INSERT INTO public.game_casino_wallets(profile_id) VALUES(u) ON CONFLICT (profile_id) DO NOTHING;
 SELECT chips INTO bal FROM public.game_casino_wallets WHERE profile_id=u FOR UPDATE;
 IF bal<p_stake THEN RAISE EXCEPTION 'CASINO_NO_CHIPS'; END IF;
 UPDATE public.game_casino_wallets SET chips=chips-p_stake WHERE profile_id=u;
 INSERT INTO public.game_casino_ledger(profile_id,request_id,kind,chips_delta) VALUES(u,p_request_id,'stake',-p_stake);
 RETURN public._gemu_casino_state(u);
END $$;
REVOKE ALL ON FUNCTION public.gemu_casino_horse_bet(text,integer,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.gemu_casino_horse_bet(text,integer,uuid) TO anon,authenticated;

NOTIFY pgrst, 'reload schema';

-- 확인용: 적용 직후 상태
select p.proname,
       (pg_get_functiondef(p.oid) ilike '%_pledge_assert_casino_allowed%') as has_pledge,
       (pg_get_functiondef(p.oid) ilike '%db262b02-8897-4007-bcd8-1f70d729527a%') as has_chmg_seize,
       (pg_get_functiondef(p.oid) ilike '%_penalty_assert_casino_allowed%') as has_penalty
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
 where n.nspname = 'public'
   and p.proname in ('gemu_casino_exchange','gemu_casino_start','gemu_casino_horse_bet','gemu_sign_gambling_pledge','gemu_gambling_pledge_status')
 order by 1;
COMMIT;
