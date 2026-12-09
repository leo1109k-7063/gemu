-- 53 / 게임놀이터 은행 (기존 운영 DB에 추가, 기존 쿼리 재실행 불필요)
-- coins = 사용 가능한 현금, bank_accounts.balance = 예금. 기존 잔액은 그대로 유지.
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE TABLE IF NOT EXISTS public.game_bank_accounts (
  profile_id uuid PRIMARY KEY REFERENCES public.game_profiles(id) ON DELETE CASCADE,
  balance bigint NOT NULL DEFAULT 0 CHECK (balance >= 0),
  interest_remainder integer NOT NULL DEFAULT 0 CHECK (interest_remainder BETWEEN 0 AND 999),
  settled_on date NOT NULL DEFAULT ((clock_timestamp() AT TIME ZONE 'Asia/Seoul')::date)
);
CREATE TABLE IF NOT EXISTS public.game_bank_sessions (
  token_hash bytea PRIMARY KEY,
  profile_id uuid NOT NULL REFERENCES public.game_profiles(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL,
  password_fingerprint bytea NOT NULL
);
CREATE INDEX IF NOT EXISTS game_bank_sessions_profile_idx ON public.game_bank_sessions(profile_id);
CREATE TABLE IF NOT EXISTS public.game_bank_ledger (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  profile_id uuid NOT NULL REFERENCES public.game_profiles(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('deposit','withdraw','send','receive','interest')),
  amount bigint NOT NULL CHECK (amount <> 0),
  balance_after bigint NOT NULL CHECK (balance_after >= 0),
  counterparty text,
  request_id uuid,
  interest_days integer,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  UNIQUE(profile_id, request_id)
);
CREATE INDEX IF NOT EXISTS game_bank_ledger_profile_idx ON public.game_bank_ledger(profile_id, id DESC);
ALTER TABLE public.game_bank_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.game_bank_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.game_bank_ledger ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.game_bank_accounts, public.game_bank_sessions, public.game_bank_ledger FROM PUBLIC, anon, authenticated;
-- 기존 로그인/가입 RPC의 검증(잠금, 가입 제한, 개발자 코드)을 그대로 사용한다.
CREATE OR REPLACE FUNCTION public._gemu_bank_issue(p_id uuid)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, extensions AS $$
DECLARE v_token text := encode(gen_random_bytes(32), 'hex');
BEGIN
  DELETE FROM public.game_bank_sessions WHERE profile_id = p_id AND expires_at <= clock_timestamp();
  INSERT INTO public.game_bank_sessions(token_hash,profile_id,expires_at,password_fingerprint)
  SELECT digest(v_token,'sha256'),id,clock_timestamp()+interval '7 days',digest(password_hash,'sha256')
  FROM public.game_profiles WHERE id=p_id;
  RETURN v_token;
END; $$;
CREATE OR REPLACE FUNCTION public.gemu_bank_login(p_nickname text,p_password text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, extensions AS $$
DECLARE r jsonb;
BEGIN
  r := public.login_game_account(p_nickname,p_password);
  IF coalesce((r->>'ok')::boolean,false) AND (r#>>'{profile,id}') IS NOT NULL THEN
    r := r || jsonb_build_object('bank_token',public._gemu_bank_issue((r#>>'{profile,id}')::uuid));
  END IF;
  RETURN r;
END; $$;
CREATE OR REPLACE FUNCTION public.gemu_bank_register(p_nickname text,p_password text,p_owner_code text,p_device_id text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, extensions AS $$
DECLARE r jsonb;
BEGIN
  r := public.register_game_account(p_nickname,p_password,p_owner_code,p_device_id);
  IF coalesce((r->>'ok')::boolean,false) AND (r#>>'{profile,id}') IS NOT NULL THEN
    r := r || jsonb_build_object('bank_token',public._gemu_bank_issue((r#>>'{profile,id}')::uuid));
  END IF;
  RETURN r;
END; $$;
CREATE OR REPLACE FUNCTION public._gemu_bank_user(p_token text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, extensions AS $$
DECLARE v_id uuid;
BEGIN
  IF p_token IS NULL OR p_token !~ '^[0-9a-f]{64}$' THEN RAISE EXCEPTION 'BANK_AUTH_REQUIRED'; END IF;
  SELECT s.profile_id INTO v_id FROM public.game_bank_sessions s
    JOIN public.game_profiles p ON p.id=s.profile_id
    WHERE s.token_hash=digest(p_token,'sha256') AND s.expires_at > clock_timestamp()
      AND s.password_fingerprint=digest(p.password_hash,'sha256');
  IF v_id IS NULL THEN RAISE EXCEPTION 'BANK_AUTH_REQUIRED'; END IF;
  RETURN v_id;
END; $$;
CREATE OR REPLACE FUNCTION public.gemu_bank_logout(p_token text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, extensions AS $$
BEGIN
  IF p_token ~ '^[0-9a-f]{64}$' THEN
    DELETE FROM public.game_bank_sessions WHERE token_hash=digest(p_token,'sha256');
  END IF;
  RETURN jsonb_build_object('ok',true);
END; $$;
-- 모든 호출자가 먼저 해당 game_profiles 행을 잠근 뒤 호출한다.
-- 한국 시간 자정 기준. 정수 코인만 출금 가능, 1/1000 코인 미만이 아닌 잔여분을 이월.
-- 정산 시점 이전에 누락된 날짜를 순서대로 정산하고, 지급 코인은 다음 날 원금에 포함.
CREATE OR REPLACE FUNCTION public._gemu_bank_settle(p_id uuid,p_today date)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE a public.game_bank_accounts%ROWTYPE; v_days integer; v_i integer; v_credit bigint := 0; v_units bigint; v_paid bigint;
BEGIN
  INSERT INTO public.game_bank_accounts(profile_id,settled_on) VALUES(p_id,p_today) ON CONFLICT(profile_id) DO NOTHING;
  SELECT * INTO a FROM public.game_bank_accounts WHERE profile_id=p_id FOR UPDATE;
  v_days := p_today-a.settled_on;
  IF v_days <= 0 THEN RETURN; END IF;
  IF a.balance > 0 THEN
    FOR v_i IN 1..v_days LOOP
      v_units := a.balance + a.interest_remainder; -- 하루 이자: 잔액 / 1000
      v_paid := v_units / 1000;
      a.interest_remainder := (v_units % 1000)::integer;
      a.balance := a.balance + v_paid;
      v_credit := v_credit + v_paid;
    END LOOP;
  END IF;
  UPDATE public.game_bank_accounts SET balance=a.balance,interest_remainder=a.interest_remainder,settled_on=p_today WHERE profile_id=p_id;
  IF v_credit > 0 THEN
    INSERT INTO public.game_bank_ledger(profile_id,kind,amount,balance_after,interest_days)
      VALUES(p_id,'interest',v_credit,a.balance,v_days);
  END IF;
END; $$;
CREATE OR REPLACE FUNCTION public._gemu_bank_snapshot(p_id uuid)
RETURNS jsonb LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
 SELECT jsonb_build_object('ok',true,'nickname',p.nickname,'cash',p.coins,'balance',a.balance::text,
   'total',(p.coins::bigint+a.balance)::text,'interest_remainder',a.interest_remainder,'settled_on',a.settled_on,
   'history',coalesce((SELECT jsonb_agg(to_jsonb(h) ORDER BY h.id DESC) FROM (
     SELECT id,kind,amount::text,balance_after::text,counterparty,interest_days,created_at
     FROM public.game_bank_ledger WHERE profile_id=p_id ORDER BY id DESC LIMIT 50
   ) h),'[]'::jsonb))
 FROM public.game_profiles p JOIN public.game_bank_accounts a ON a.profile_id=p.id WHERE p.id=p_id;
$$;
CREATE OR REPLACE FUNCTION public.gemu_bank_state(p_token text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE v_id uuid := public._gemu_bank_user(p_token);
BEGIN
  PERFORM 1 FROM public.game_profiles WHERE id=v_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'BANK_AUTH_REQUIRED'; END IF;
  PERFORM public._gemu_bank_settle(v_id,(clock_timestamp() AT TIME ZONE 'Asia/Seoul')::date);
  RETURN public._gemu_bank_snapshot(v_id);
END; $$;
CREATE OR REPLACE FUNCTION public.gemu_bank_search(p_token text,p_query text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE v_id uuid := public._gemu_bank_user(p_token); v_query text := lower(btrim(coalesce(p_query,'')));
BEGIN
  IF char_length(v_query) NOT BETWEEN 1 AND 16 THEN RAISE EXCEPTION 'BANK_BAD_QUERY'; END IF;
  RETURN jsonb_build_object('ok',true,'results',coalesce((SELECT jsonb_agg(to_jsonb(s)) FROM (
    SELECT id,nickname FROM public.game_profiles WHERE id<>v_id AND password_hash IS NOT NULL
      AND strpos(lower(nickname),v_query)>0 ORDER BY (lower(nickname)=v_query) DESC,lower(nickname),id LIMIT 20
  ) s),'[]'::jsonb));
END; $$;
CREATE OR REPLACE FUNCTION public.gemu_bank_move(p_token text,p_kind text,p_amount bigint,p_request_id uuid,p_recipient uuid DEFAULT NULL,p_recipient_nickname text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE v_id uuid := public._gemu_bank_user(p_token); v_cash integer; v_balance bigint; v_other_balance bigint;
  v_name text; v_other_name text; v_today date; v_old public.game_bank_ledger%ROWTYPE;
BEGIN
  IF p_kind IS NULL OR p_kind NOT IN ('deposit','withdraw','send') OR p_amount IS NULL OR p_amount NOT BETWEEN 1 AND 2147483647 OR p_request_id IS NULL THEN
    RAISE EXCEPTION 'BANK_BAD_AMOUNT';
  END IF;
  IF p_kind='send' THEN
    IF p_recipient IS NULL OR p_recipient=v_id THEN RAISE EXCEPTION 'BANK_BAD_RECIPIENT'; END IF;
  ELSIF p_recipient IS NOT NULL THEN RAISE EXCEPTION 'BANK_BAD_RECIPIENT'; END IF;
  -- 양방향 동시 송금도 동일한 UUID 순서로 잠가 이중 차감/교착을 방지한다.
  PERFORM id FROM public.game_profiles WHERE id=v_id OR id=p_recipient ORDER BY id FOR UPDATE;
  SELECT coins,nickname INTO v_cash,v_name FROM public.game_profiles WHERE id=v_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'BANK_AUTH_REQUIRED'; END IF;
  v_today := (clock_timestamp() AT TIME ZONE 'Asia/Seoul')::date;
  PERFORM public._gemu_bank_settle(v_id,v_today);
  SELECT * INTO v_old FROM public.game_bank_ledger WHERE profile_id=v_id AND request_id=p_request_id;
  IF FOUND THEN RETURN public._gemu_bank_snapshot(v_id) || jsonb_build_object('duplicate',true); END IF;
  SELECT balance INTO v_balance FROM public.game_bank_accounts WHERE profile_id=v_id;
  IF p_kind='deposit' THEN
    IF v_cash < p_amount THEN RAISE EXCEPTION 'BANK_NO_CASH'; END IF;
    UPDATE public.game_profiles SET coins=coins-p_amount::integer,updated_at=now() WHERE id=v_id;
    UPDATE public.game_bank_accounts SET balance=balance+p_amount WHERE profile_id=v_id RETURNING balance INTO v_balance;
    INSERT INTO public.coin_transactions(profile_id,amount,reason) VALUES(v_id,-p_amount::integer,'은행 입금');
    INSERT INTO public.game_bank_ledger(profile_id,kind,amount,balance_after,request_id) VALUES(v_id,p_kind,p_amount,v_balance,p_request_id);
  ELSIF p_kind='withdraw' THEN
    IF v_balance<p_amount THEN RAISE EXCEPTION 'BANK_NO_BALANCE'; END IF;
    IF v_cash::bigint+p_amount>2147483647 THEN RAISE EXCEPTION 'BANK_CASH_LIMIT'; END IF;
    UPDATE public.game_profiles SET coins=coins+p_amount::integer,updated_at=now() WHERE id=v_id;
    UPDATE public.game_bank_accounts SET balance=balance-p_amount WHERE profile_id=v_id RETURNING balance INTO v_balance;
    INSERT INTO public.coin_transactions(profile_id,amount,reason) VALUES(v_id,p_amount::integer,'은행 출금');
    INSERT INTO public.game_bank_ledger(profile_id,kind,amount,balance_after,request_id) VALUES(v_id,p_kind,-p_amount,v_balance,p_request_id);
  ELSE
    SELECT nickname INTO v_other_name FROM public.game_profiles WHERE id=p_recipient AND password_hash IS NOT NULL;
    IF NOT FOUND OR v_other_name IS DISTINCT FROM p_recipient_nickname THEN RAISE EXCEPTION 'BANK_BAD_RECIPIENT'; END IF;
    IF v_balance<p_amount THEN RAISE EXCEPTION 'BANK_NO_BALANCE'; END IF;
    PERFORM public._gemu_bank_settle(p_recipient,v_today);
    UPDATE public.game_bank_accounts SET balance=balance-p_amount WHERE profile_id=v_id RETURNING balance INTO v_balance;
    UPDATE public.game_bank_accounts SET balance=balance+p_amount WHERE profile_id=p_recipient RETURNING balance INTO v_other_balance;
    INSERT INTO public.game_bank_ledger(profile_id,kind,amount,balance_after,counterparty,request_id)
      VALUES(v_id,'send',-p_amount,v_balance,v_other_name,p_request_id);
    INSERT INTO public.game_bank_ledger(profile_id,kind,amount,balance_after,counterparty)
      VALUES(p_recipient,'receive',p_amount,v_other_balance,v_name);
  END IF;
  RETURN public._gemu_bank_snapshot(v_id);
END; $$;
REVOKE ALL ON FUNCTION public._gemu_bank_issue(uuid), public._gemu_bank_user(text), public._gemu_bank_settle(uuid,date), public._gemu_bank_snapshot(uuid) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.gemu_bank_login(text,text),public.gemu_bank_register(text,text,text,text),public.gemu_bank_logout(text),public.gemu_bank_state(text),public.gemu_bank_search(text,text),public.gemu_bank_move(text,text,bigint,uuid,uuid,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.gemu_bank_login(text,text),public.gemu_bank_register(text,text,text,text),public.gemu_bank_logout(text),public.gemu_bank_state(text),public.gemu_bank_search(text,text),public.gemu_bank_move(text,text,bigint,uuid,uuid,text) TO anon,authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
