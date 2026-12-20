-- 게임놀이터 80 / 카지노 베팅 상한 100칩 → 1,500칩 상향
-- 선행: 69_casino_center_I.sql, 73_casino_real_games_I.sql
--  · game_casino_tickets.stake CHECK(1~100)와 gemu_casino_start의 p_stake 검증만 1~1,500으로 넓힙니다.
--  · 지갑·원장·설정·칩 환전 상한(1~100000칩, 잔액 10억)과 0칩 일반 플레이는 그대로 둡니다. 재실행 안전.
BEGIN;

/* ---------- 1. 티켓 테이블 베팅 상한 제약 확장 ---------- */
ALTER TABLE public.game_casino_tickets DROP CONSTRAINT IF EXISTS game_casino_tickets_stake_check;
ALTER TABLE public.game_casino_tickets
  ADD CONSTRAINT game_casino_tickets_stake_check CHECK (stake BETWEEN 1 AND 1500);

/* ---------- 2. 베팅 시작: 1~1,500칩 허용 (나머지는 73번과 동일) ---------- */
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

/* ---------- 3. 권한 (73번과 동일하게 유지) ---------- */
REVOKE ALL ON FUNCTION public.gemu_casino_start(text,text,integer,integer,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.gemu_casino_start(text,text,integer,integer,uuid) TO anon,authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
