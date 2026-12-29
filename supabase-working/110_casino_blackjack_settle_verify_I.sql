-- 게임놀이터 110 / 카지노 정산 검증 — 클라이언트가 보낸 p_result 를 서버 target 과 대조
-- 선행: 69·70·73·80·94·104 (운영 DB의 pg_get_functiondef('public.gemu_casino_settle(text,uuid,text,text)') 73번 원문 기준)
--
--  · 서버는 gemu_casino_start 에서 슬롯 확률(odds)로 target('win'|'push'|'lose')을 추첨해 티켓에 저장합니다.
--    지금까지 gemu_casino_settle 은 클라이언트가 보낸 p_result 를 검증 없이 그대로 지급해,
--    RPC 를 직접 호출해 p_result='win' 을 보내면 언제든 2배 지급을 받는 어뷰징 구멍이 있었습니다.
--  · 110 부터는 target 보다 유리한 결과를 클라이언트가 보내면 그대로 지급하지 않고
--    "서버 target 기준으로 강제 정산" 합니다 (win > push > lose 순위 비교). 불일치는 감사 표에 기록.
--  · target 보다 불리한 결과(예: target=win 인데 실제 게임이 패배)는 클라이언트 결과(p_result)대로 지급합니다.
--    화면에 보이는 실제 게임 결과와 정산이 어긋나지 않게 하기 위해서입니다(플레이어에게 유리한 방향으로만 차단).
--  · 검증 대상은 110 적용 이후에 발급되는 티켓 = 설정 revision 20 이상. 적용 전에 이미 발급된 티켓
--    (진행 중이던 rev14 티켓 포함)과 target 이 NULL 인 옛 티켓은 73번 원문 그대로 동작합니다.
--  · p_result 가 NULL 인 옛 화면(서버 확률 추첨)도 73번 원문 그대로입니다.
--  · 지갑·원장·티켓 기존 값은 건드리지 않습니다. 새 표 game_casino_settle_audit 만 추가합니다. 재실행 안전.
BEGIN;

/* ---------- 1. 정산 검증 감사 표 ---------- */
CREATE TABLE IF NOT EXISTS public.game_casino_settle_audit (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  ticket_id uuid NOT NULL REFERENCES public.game_casino_tickets(id) ON DELETE CASCADE,
  profile_id uuid NOT NULL REFERENCES public.game_profiles(id) ON DELETE CASCADE,
  game text NOT NULL,
  target text,
  client_result text,
  settled_result text NOT NULL,
  payout integer NOT NULL,
  reason text NOT NULL CHECK (reason IN ('clamped_to_target','below_target')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS game_casino_settle_audit_ticket_idx ON public.game_casino_settle_audit(ticket_id);
ALTER TABLE public.game_casino_settle_audit ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.game_casino_settle_audit FROM PUBLIC, anon, authenticated;

/* ---------- 2. 정산 RPC: 서버 target 검증 추가 (73번 원문 유지 + 검증 블록) ---------- */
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

/* ---------- 3. 권한 (73번과 동일 유지) ---------- */
REVOKE ALL ON FUNCTION public.gemu_casino_settle(text,uuid,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.gemu_casino_settle(text,uuid,text,text) TO anon,authenticated;

NOTIFY pgrst,'reload schema';
COMMIT;
