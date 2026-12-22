-- 게임놀이터 94 / 카지노 최대 베팅 상한을 개발자 탭에서 조절 (기본 1,500칩 → 1~100,000칩)
-- 선행: 69·70·73·80·82·84·90번 (운영 DB의 pg_get_functiondef 기준 최신 본문을 그대로 유지)
-- · game_casino_settings.max_stake (기본 1500, CHECK 1~100000) 추가
-- · game_casino_settings_log.max_stake 추가 (기존 행 1500으로 유지, 변경 이력에 기록)
-- · game_casino_tickets.stake CHECK를 1~100000으로 확장. 실제 상한은 gemu_casino_start가 c.max_stake로 동적 검사.
-- · _gemu_casino_config()에 max_stake 포함 → gemu_casino_config / gemu_casino_state / gemu_casino_admin_get 응답에 자동 반영
-- · gemu_casino_admin_set(..., p_max_stake integer DEFAULT NULL) — NULL이면 기존 max_stake 유지, 범위 밖은 CASINO_BAD_AMOUNT
-- · gemu_casino_start / gemu_casino_horse_bet — 84번 CASINO_BANNED · 90번 GAMBLING_PLEDGE_BLOCKED 검사는 그대로 두고 상한만 c.max_stake 동적 검사
-- 재실행 안전(CREATE OR REPLACE / ADD COLUMN IF NOT EXISTS / DROP CONSTRAINT IF EXISTS).
BEGIN;

/* ---------- 1. 설정·이력·티켓 테이블 ---------- */
ALTER TABLE public.game_casino_settings
  ADD COLUMN IF NOT EXISTS max_stake integer NOT NULL DEFAULT 1500;
ALTER TABLE public.game_casino_settings DROP CONSTRAINT IF EXISTS game_casino_settings_max_stake_check;
ALTER TABLE public.game_casino_settings
  ADD CONSTRAINT game_casino_settings_max_stake_check CHECK (max_stake BETWEEN 1 AND 100000);

ALTER TABLE public.game_casino_settings_log
  ADD COLUMN IF NOT EXISTS max_stake integer DEFAULT 1500;
UPDATE public.game_casino_settings_log SET max_stake=1500 WHERE max_stake IS NULL;

ALTER TABLE public.game_casino_tickets DROP CONSTRAINT IF EXISTS game_casino_tickets_stake_check;
ALTER TABLE public.game_casino_tickets
  ADD CONSTRAINT game_casino_tickets_stake_check CHECK (stake BETWEEN 1 AND 100000);

/* ---------- 2. 공개 설정 JSON에 max_stake 포함 ---------- */
CREATE OR REPLACE FUNCTION public._gemu_casino_config() RETURNS jsonb LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
 SELECT jsonb_build_object('revision',revision,'buy_rate',buy_rate,'sell_rate',sell_rate,'odds',odds,'max_stake',max_stake,'changed_at',changed_at) FROM public.game_casino_settings WHERE id=1;
$$;
REVOKE ALL ON FUNCTION public._gemu_casino_config() FROM PUBLIC,anon,authenticated;

/* ---------- 3. 개발자 설정 저장: p_max_stake 추가 (단일 6인자 함수, 기본값 NULL) ---------- */
DROP FUNCTION IF EXISTS public.gemu_casino_admin_set(text,integer,integer,integer,jsonb);
CREATE OR REPLACE FUNCTION public.gemu_casino_admin_set(p_token text, p_revision integer, p_buy integer, p_sell integer, p_odds jsonb, p_max_stake integer DEFAULT NULL) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE u uuid:=public._gemu_bank_user(p_token); g text; v jsonb; n integer; s integer; a jsonb; c public.game_casino_settings%ROWTYPE;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.game_profiles WHERE id=u AND is_developer IS TRUE) THEN RAISE EXCEPTION 'CASINO_DEV_ONLY'; END IF;
 IF p_buy IS NULL OR p_sell IS NULL OR p_buy NOT BETWEEN 1 AND 10000 OR p_sell NOT BETWEEN 1 AND p_buy THEN RAISE EXCEPTION 'CASINO_BAD_RATE'; END IF;
 IF p_max_stake IS NOT NULL AND p_max_stake NOT BETWEEN 1 AND 100000 THEN RAISE EXCEPTION 'CASINO_BAD_AMOUNT'; END IF;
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
 UPDATE public.game_casino_settings SET revision=revision+1,buy_rate=p_buy,sell_rate=p_sell,odds=p_odds,max_stake=coalesce(p_max_stake,max_stake),changed_by=u,changed_at=now() WHERE id=1 RETURNING * INTO c;
 INSERT INTO public.game_casino_settings_log(revision,buy_rate,sell_rate,odds,max_stake,changed_by,changed_at) VALUES(c.revision,c.buy_rate,c.sell_rate,c.odds,c.max_stake,u,c.changed_at);
 RETURN public.gemu_casino_admin_get(p_token);
END $$;
REVOKE ALL ON FUNCTION public.gemu_casino_admin_set(text,integer,integer,integer,jsonb,integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.gemu_casino_admin_set(text,integer,integer,integer,jsonb,integer) TO anon,authenticated;

/* ---------- 4. 베팅 시작: 90번 원문 그대로 + p_stake 상한을 c.max_stake 로 동적 검사 ---------- */
CREATE OR REPLACE FUNCTION public.gemu_casino_start(p_token text, p_game text, p_stake integer, p_revision integer, p_request_id uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,extensions AS $$
DECLARE u uuid:=public._gemu_bank_user(p_token); c public.game_casino_settings%ROWTYPE; t public.game_casino_tickets%ROWTYPE; bal bigint; tg text; sd bigint;
BEGIN
 IF p_game IS NULL OR p_game NOT IN ('blackjack','baccarat','poker','slots','roulette') OR p_stake IS NULL OR p_stake < 1 OR p_request_id IS NULL THEN RAISE EXCEPTION 'CASINO_BAD_AMOUNT'; END IF;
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
 IF p_stake NOT BETWEEN 1 AND c.max_stake THEN RAISE EXCEPTION 'CASINO_BAD_AMOUNT'; END IF;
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

/* ---------- 5. 경마 마권 구매: 90번 원문 그대로 + 상한을 game_casino_settings.max_stake 로 동적 검사 ---------- */
CREATE OR REPLACE FUNCTION public.gemu_casino_horse_bet(p_token text, p_stake integer, p_request_id uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE u uuid:=public._gemu_bank_user(p_token); l public.game_casino_ledger%ROWTYPE; bal bigint; v_max_stake integer;
BEGIN
 IF p_stake IS NULL OR p_stake < 1 OR p_request_id IS NULL THEN RAISE EXCEPTION 'CASINO_BAD_AMOUNT'; END IF;
 PERFORM 1 FROM public.game_profiles WHERE id=u FOR UPDATE;
 SELECT * INTO l FROM public.game_casino_ledger WHERE profile_id=u AND request_id=p_request_id;
 IF FOUND THEN
  IF l.kind<>'stake' OR l.chips_delta<>-p_stake THEN RAISE EXCEPTION 'CASINO_BAD_REQUEST'; END IF;
  RETURN public._gemu_casino_state(u);
 END IF;
 PERFORM public._penalty_assert_casino_allowed(u);
 PERFORM public._pledge_assert_casino_allowed(u);
 SELECT max_stake INTO v_max_stake FROM public.game_casino_settings WHERE id=1;
 IF p_stake NOT BETWEEN 1 AND v_max_stake THEN RAISE EXCEPTION 'CASINO_BAD_AMOUNT'; END IF;
 INSERT INTO public.game_casino_wallets(profile_id) VALUES(u) ON CONFLICT (profile_id) DO NOTHING;
 SELECT chips INTO bal FROM public.game_casino_wallets WHERE profile_id=u FOR UPDATE;
 IF bal<p_stake THEN RAISE EXCEPTION 'CASINO_NO_CHIPS'; END IF;
 UPDATE public.game_casino_wallets SET chips=chips-p_stake WHERE profile_id=u;
 INSERT INTO public.game_casino_ledger(profile_id,request_id,kind,chips_delta) VALUES(u,p_request_id,'stake',-p_stake);
 RETURN public._gemu_casino_state(u);
END $$;
REVOKE ALL ON FUNCTION public.gemu_casino_horse_bet(text,integer,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.gemu_casino_horse_bet(text,integer,uuid) TO anon,authenticated;

NOTIFY pgrst,'reload schema';
COMMIT;
