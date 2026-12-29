-- 게임놀이터 112 / 테스터 디버그 모드 카지노 베팅·칩 지급 차단
-- 선행: 65(테스터 센터 game_test_debug) · 69·70·73·80·82·84·90·93·94·110
--
--  · 테스터(비개발자 계정)가 테스터 센터의 "개발자 디버그(상대 패·배치 공개)"를 하나라도 켜 둔 상태
--    (public.game_test_debug 에 행이 있음)이면, 그린 센터(카지노)에서 칩 베팅과 당첨금 지급을 서버가 차단합니다.
--    (개발자 계정 is_developer=true 는 디버그를 켜도 기존 보상·베팅 유지 — 65번과 같은 규칙)
--  · 차단 범위
--      1) gemu_casino_start      : 새 티켓 발급(칩 베팅) 거부 — 예외 CASINO_TEST_DEBUG_BLOCKED
--      2) gemu_casino_horse_bet  : 경마 카지노 칩 마권 구매 거부 — 예외 CASINO_TEST_DEBUG_BLOCKED
--      3) gemu_casino_settle     : 이미 발급된 티켓도 디버그 중이면 패배·지급 0 으로 정산(칩 미지급)
--      4) gemu_casino_horse_settle: 이미 구매한 마권도 디버그 중이면 payout 0 으로 정산(칩 미지급)
--      5) game_test_debug AFTER INSERT 트리거: 테스터가 디버그를 켜는 순간 진행 중인(미정산) 카지노 티켓을
--         즉시 패배·지급 0 으로 정산합니다. (디버그로 홀카드를 본 뒤 디버그를 꺼서 정산을 받는 우회 차단)
--  · 일반 플레이(0칩·무료)와 디버그를 끈 테스터·개발자는 기존과 완전히 동일합니다.
--  · 칩 구매·판매(gemu_casino_exchange)는 베팅이 아니므로 변경하지 않습니다. (기존 보유 칩 판매는 그대로 허용)
--  · 기존 함수는 최신 원문(94·110·82) 그대로 두고 가드만 추가합니다. 재실행 안전.
BEGIN;

/* ---------- 0. 선행 확인 ---------- */
DO $$ BEGIN
  IF to_regclass('public.game_test_debug') IS NULL
     OR to_regclass('public.game_casino_tickets') IS NULL
     OR to_regclass('public.game_casino_wallets') IS NULL
     OR to_regclass('public.game_casino_ledger') IS NULL THEN
    RAISE EXCEPTION '112 선행 표(game_test_debug·game_casino_*)가 없습니다.';
  END IF;
  IF to_regprocedure('public.gemu_casino_start(text,text,integer,integer,uuid)') IS NULL
     OR to_regprocedure('public.gemu_casino_settle(text,uuid,text,text)') IS NULL
     OR to_regprocedure('public.gemu_casino_horse_bet(text,integer,uuid)') IS NULL
     OR to_regprocedure('public.gemu_casino_horse_settle(text,uuid,bigint)') IS NULL THEN
    RAISE EXCEPTION '112 선행 카지노 함수가 없습니다 (69·73·82·94·110).';
  END IF;
END $$;

/* ---------- 1. 차단 판정 도우미 ---------- */
-- 비개발자 테스터가 game_test_debug 에 한 행이라도 있으면 true.
CREATE OR REPLACE FUNCTION public._gemu_casino_test_debug_blocked(p_id uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public AS $$
  SELECT NOT coalesce((SELECT is_developer FROM public.game_profiles WHERE id=p_id), false)
     AND EXISTS (SELECT 1 FROM public.game_test_debug d WHERE d.profile_id=p_id);
$$;
REVOKE ALL ON FUNCTION public._gemu_casino_test_debug_blocked(uuid) FROM PUBLIC, anon, authenticated;

/* ---------- 2. gemu_casino_start — 94번 원문 + 디버그 차단 가드 ---------- */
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
 -- 112: 테스터 디버그 모드에서는 칩 베팅(티켓 발급)을 차단합니다.
 IF public._gemu_casino_test_debug_blocked(u) THEN RAISE EXCEPTION 'CASINO_TEST_DEBUG_BLOCKED'; END IF;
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

/* ---------- 3. gemu_casino_settle — 110번 원문 + 디버그 시 지급 0 가드 ---------- */
CREATE OR REPLACE FUNCTION public.gemu_casino_settle(p_token text, p_ticket uuid, p_game text, p_result text DEFAULT NULL::text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'pg_catalog', 'public', 'extensions' AS $function$
DECLARE
  u uuid:=public._gemu_bank_user(p_token);
  t public.game_casino_tickets%ROWTYPE;
  b bytea; r integer; res text; pay integer;
  v_cli text; v_rank_cli integer; v_rank_tgt integer; v_reason text;
BEGIN
  PERFORM 1 FROM public.game_profiles WHERE id=u FOR UPDATE;
  SELECT * INTO t FROM public.game_casino_tickets WHERE id=p_ticket AND profile_id=u AND game=p_game FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'CASINO_BAD_TICKET'; END IF;
  IF t.settled_at IS NOT NULL THEN RETURN public._gemu_casino_state(u)||jsonb_build_object('ticket',to_jsonb(t)-'profile_id'); END IF;
  -- 112: 테스터 디버그 모드에서 정산하면 결과와 무관하게 패배·지급 0칩으로 정산합니다.
  IF public._gemu_casino_test_debug_blocked(u) THEN
    UPDATE public.game_casino_tickets SET outcome='lose',payout=0,settled_at=now() WHERE id=p_ticket RETURNING * INTO t;
    INSERT INTO public.game_casino_ledger(profile_id,request_id,kind,chips_delta,ticket_id) VALUES(u,p_ticket,'settle',0,p_ticket);
    RETURN public._gemu_casino_state(u)||jsonb_build_object('ticket',to_jsonb(t)-'profile_id');
  END IF;
  IF p_result IS NULL THEN
    -- 예전 화면 호환: 결과를 보내지 않으면 시작 시 확률로 서버가 추첨합니다 (73번 원문).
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
    v_cli:=p_result;
    -- 110: 서버가 발급한 target 과 대조. target 보다 유리하면 서버 target 으로 강제 정산, 그 외 불일치는 기록만.
    IF t.target IS NOT NULL AND t.target IN ('win','push','lose')
       AND t.revision >= 20
       AND (t.target <> 'push' OR public._gemu_casino_has_push(p_game)) THEN
      v_rank_cli := CASE v_cli WHEN 'win' THEN 2 WHEN 'push' THEN 1 ELSE 0 END;
      v_rank_tgt := CASE t.target WHEN 'win' THEN 2 WHEN 'push' THEN 1 ELSE 0 END;
      IF v_rank_cli > v_rank_tgt THEN
        res := t.target;
        v_reason := 'clamped_to_target';
      ELSIF v_cli <> t.target THEN
        v_reason := 'below_target';
      END IF;
      IF v_reason IS NOT NULL THEN
        pay := CASE res WHEN 'win' THEN t.stake*2 WHEN 'push' THEN t.stake ELSE 0 END;
        INSERT INTO public.game_casino_settle_audit(ticket_id,profile_id,game,target,client_result,settled_result,payout,reason)
        VALUES (p_ticket,u,p_game,t.target,v_cli,res,pay,v_reason);
      END IF;
    END IF;
  END IF;
  pay := CASE res WHEN 'win' THEN t.stake*2 WHEN 'push' THEN t.stake ELSE 0 END;
  IF pay>0 AND EXISTS(SELECT 1 FROM public.game_casino_wallets WHERE profile_id=u AND chips+pay>1000000000) THEN RAISE EXCEPTION 'CASINO_LIMIT'; END IF;
  UPDATE public.game_casino_wallets SET chips=chips+pay WHERE profile_id=u;
  UPDATE public.game_casino_tickets SET outcome=res,payout=pay,settled_at=now() WHERE id=p_ticket RETURNING * INTO t;
  INSERT INTO public.game_casino_ledger(profile_id,request_id,kind,chips_delta,ticket_id) VALUES(u,p_ticket,'settle',pay,p_ticket);
  RETURN public._gemu_casino_state(u)||jsonb_build_object('ticket',to_jsonb(t)-'profile_id');
END
$function$;
REVOKE ALL ON FUNCTION public.gemu_casino_settle(text,uuid,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.gemu_casino_settle(text,uuid,text,text) TO anon,authenticated;

/* ---------- 4. gemu_casino_horse_bet — 94번 원문 + 디버그 차단 가드 ---------- */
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
 -- 112: 테스터 디버그 모드에서는 경마 카지노 칩 마권 구매를 차단합니다.
 IF public._gemu_casino_test_debug_blocked(u) THEN RAISE EXCEPTION 'CASINO_TEST_DEBUG_BLOCKED'; END IF;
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

/* ---------- 5. gemu_casino_horse_settle — 82번 원문 + 디버그 시 지급 0 가드 ---------- */
CREATE OR REPLACE FUNCTION public.gemu_casino_horse_settle(p_token text, p_request_id uuid, p_payout bigint) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE u uuid:=public._gemu_bank_user(p_token); l public.game_casino_ledger%ROWTYPE; s public.game_casino_ledger%ROWTYPE; bal bigint; stake bigint; pay bigint; cap bigint;
BEGIN
 IF p_request_id IS NULL OR p_payout IS NULL OR p_payout<0 THEN RAISE EXCEPTION 'CASINO_BAD_AMOUNT'; END IF;
 PERFORM 1 FROM public.game_profiles WHERE id=u FOR UPDATE;
 SELECT * INTO l FROM public.game_casino_ledger WHERE profile_id=u AND request_id=p_request_id AND kind='stake';
 IF NOT FOUND THEN RAISE EXCEPTION 'CASINO_BAD_REQUEST'; END IF;
 -- 같은 구매의 정산 재시도: 이미 정산됐으면 추가 지급 없이 그때 지급액을 그대로 반환
 SELECT * INTO s FROM public.game_casino_ledger WHERE profile_id=u AND request_id=p_request_id AND kind='settle';
 IF FOUND THEN RETURN public._gemu_casino_state(u)||jsonb_build_object('payout',s.chips_delta); END IF;
 -- 112: 테스터 디버그 모드에서 정산하면 상금을 지급하지 않고 0칩으로 정산합니다.
 IF public._gemu_casino_test_debug_blocked(u) THEN
  INSERT INTO public.game_casino_ledger(profile_id,request_id,kind,chips_delta) VALUES(u,p_request_id,'settle',0);
  RETURN public._gemu_casino_state(u)||jsonb_build_object('payout',0);
 END IF;
 stake:=-l.chips_delta;
 cap:=stake*50;
 pay:=LEAST(p_payout,cap);
 IF pay>0 THEN
  INSERT INTO public.game_casino_wallets(profile_id) VALUES(u) ON CONFLICT (profile_id) DO NOTHING;
  SELECT chips INTO bal FROM public.game_casino_wallets WHERE profile_id=u FOR UPDATE;
  IF bal+pay>1000000000 THEN RAISE EXCEPTION 'CASINO_LIMIT'; END IF;
  UPDATE public.game_casino_wallets SET chips=chips+pay WHERE profile_id=u;
 END IF;
 INSERT INTO public.game_casino_ledger(profile_id,request_id,kind,chips_delta) VALUES(u,p_request_id,'settle',pay);
 RETURN public._gemu_casino_state(u)||jsonb_build_object('payout',pay);
END $$;
REVOKE ALL ON FUNCTION public.gemu_casino_horse_settle(text,uuid,bigint) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.gemu_casino_horse_settle(text,uuid,bigint) TO anon,authenticated;

/* ---------- 6. 디버그를 켜는 순간 진행 중인 티켓 즉시 무효화(패배·0칩) ---------- */
CREATE OR REPLACE FUNCTION public._gemu_test_debug_void_pending_casino() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE v_dev boolean; r record;
BEGIN
  SELECT coalesce(is_developer,false) INTO v_dev FROM public.game_profiles WHERE id=NEW.profile_id;
  IF coalesce(v_dev,false) THEN RETURN NEW; END IF;
  FOR r IN SELECT id FROM public.game_casino_tickets WHERE profile_id=NEW.profile_id AND settled_at IS NULL FOR UPDATE LOOP
    UPDATE public.game_casino_tickets SET outcome='lose', payout=0, settled_at=now() WHERE id=r.id;
    INSERT INTO public.game_casino_ledger(profile_id,request_id,kind,chips_delta,ticket_id)
    VALUES(NEW.profile_id, r.id, 'settle', 0, r.id)
    ON CONFLICT (profile_id,kind,request_id) DO NOTHING;
  END LOOP;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public._gemu_test_debug_void_pending_casino() FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS trg_gemu_test_debug_void_pending ON public.game_test_debug;
CREATE TRIGGER trg_gemu_test_debug_void_pending AFTER INSERT ON public.game_test_debug
FOR EACH ROW EXECUTE FUNCTION public._gemu_test_debug_void_pending_casino();

/* ---------- 7. 적용 시점에 디버그 중인 테스터의 미정산 티켓이 있으면 동일하게 무효화 ---------- */
DO $$
DECLARE r record;
BEGIN
  FOR r IN
    SELECT t.id, t.profile_id FROM public.game_casino_tickets t
      JOIN public.game_test_debug d ON d.profile_id=t.profile_id
      JOIN public.game_profiles p ON p.id=t.profile_id
     WHERE t.settled_at IS NULL AND coalesce(p.is_developer,false)=false
     FOR UPDATE OF t
  LOOP
    UPDATE public.game_casino_tickets SET outcome='lose', payout=0, settled_at=now() WHERE id=r.id;
    INSERT INTO public.game_casino_ledger(profile_id,request_id,kind,chips_delta,ticket_id)
    VALUES(r.profile_id, r.id, 'settle', 0, r.id)
    ON CONFLICT (profile_id,kind,request_id) DO NOTHING;
  END LOOP;
END $$;

NOTIFY pgrst,'reload schema';
COMMIT;
