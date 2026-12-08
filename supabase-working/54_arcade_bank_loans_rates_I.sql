-- 54 / 아케이드 은행 v2. 53번 적용 후 실행. 기존 SQL 파일 수정/재실행 불필요.
BEGIN;
DO $$ BEGIN
 IF to_regprocedure('public._gemu_bank_settle(uuid,date)') IS NULL THEN RAISE EXCEPTION '53_game_bank_I.sql 먼저 적용 필요'; END IF;
END $$;
CREATE TABLE IF NOT EXISTS public.game_bank_rate_history (
 effective_on date PRIMARY KEY,
 deposit_ppm integer NOT NULL CHECK(deposit_ppm BETWEEN 0 AND 100000),
 loan_ppm integer NOT NULL CHECK(loan_ppm BETWEEN 0 AND 100000),
 changed_by uuid REFERENCES public.game_profiles(id) ON DELETE SET NULL,
 changed_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
INSERT INTO public.game_bank_rate_history(effective_on,deposit_ppm,loan_ppm) VALUES ('0001-01-01',1000,5000) ON CONFLICT DO NOTHING;
ALTER TABLE public.game_bank_accounts ADD COLUMN IF NOT EXISTS deposit_fraction_ppm integer CHECK(deposit_fraction_ppm BETWEEN 0 AND 999999);
UPDATE public.game_bank_accounts SET deposit_fraction_ppm=interest_remainder*1000 WHERE deposit_fraction_ppm IS NULL;
ALTER TABLE public.game_bank_accounts ALTER COLUMN deposit_fraction_ppm SET DEFAULT 0, ALTER COLUMN deposit_fraction_ppm SET NOT NULL;
ALTER TABLE public.game_bank_accounts ADD COLUMN IF NOT EXISTS loan_debt numeric NOT NULL DEFAULT 0 CHECK(loan_debt>=0 AND loan_debt=trunc(loan_debt));
ALTER TABLE public.game_bank_accounts ADD COLUMN IF NOT EXISTS loan_fraction_ppm integer NOT NULL DEFAULT 0 CHECK(loan_fraction_ppm BETWEEN 0 AND 999999);
CREATE TABLE IF NOT EXISTS public.game_bank_loan_ledger (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 profile_id uuid NOT NULL REFERENCES public.game_profiles(id) ON DELETE CASCADE,
 kind text NOT NULL CHECK(kind IN ('loan','repay','loan_interest')),
 amount numeric NOT NULL CHECK(amount<>0 AND amount=trunc(amount)),
 debt_after numeric NOT NULL CHECK(debt_after>=0),
 request_id uuid,
 interest_days integer,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 UNIQUE(profile_id,request_id)
);
CREATE INDEX IF NOT EXISTS game_bank_loan_ledger_profile_idx ON public.game_bank_loan_ledger(profile_id,id DESC);
ALTER TABLE public.game_bank_rate_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.game_bank_loan_ledger ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.game_bank_rate_history,public.game_bank_loan_ledger FROM PUBLIC,anon,authenticated;
-- 새 이율은 다음 한국 날짜부터 적용(그날 자정~다음 자정의 이자).
CREATE OR REPLACE FUNCTION public._gemu_bank_rates(p_day date)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public AS $$
 SELECT jsonb_build_object('deposit_ppm',r.deposit_ppm,'loan_ppm',r.loan_ppm,'effective_on',r.effective_on,
 'next', (SELECT jsonb_build_object('deposit_ppm',n.deposit_ppm,'loan_ppm',n.loan_ppm,'effective_on',n.effective_on) FROM public.game_bank_rate_history n WHERE n.effective_on>p_day ORDER BY n.effective_on LIMIT 1))
 FROM public.game_bank_rate_history r WHERE r.effective_on<=p_day ORDER BY r.effective_on DESC LIMIT 1;
$$;
CREATE OR REPLACE FUNCTION public._gemu_bank_settle(p_id uuid,p_today date)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE a public.game_bank_accounts%ROWTYPE; v_day date; r public.game_bank_rate_history%ROWTYPE;
 units numeric; paid numeric; deposit_paid bigint:=0; loan_paid numeric:=0; v_days integer;
BEGIN
 -- 기존 53번과 동일하게 호출자가 프로필 행을 먼저 잠근다.
 PERFORM pg_advisory_xact_lock_shared(541208,1);
 INSERT INTO public.game_bank_accounts(profile_id,settled_on) VALUES(p_id,p_today) ON CONFLICT(profile_id) DO NOTHING;
 SELECT * INTO a FROM public.game_bank_accounts WHERE profile_id=p_id FOR UPDATE;
 v_days:=p_today-a.settled_on;
 IF v_days<=0 THEN RETURN; END IF;
 v_day:=a.settled_on;
 WHILE v_day<p_today LOOP
  SELECT * INTO r FROM public.game_bank_rate_history WHERE effective_on<=v_day ORDER BY effective_on DESC LIMIT 1;
  IF a.balance>0 THEN
   units:=a.balance::numeric*r.deposit_ppm+a.deposit_fraction_ppm;
   paid:=trunc(units/1000000); a.deposit_fraction_ppm:=mod(units,1000000)::integer;
   a.balance:=a.balance+paid::bigint; deposit_paid:=deposit_paid+paid::bigint;
  END IF;
  IF a.loan_debt>0 OR a.loan_fraction_ppm>0 THEN
   units:=a.loan_debt*r.loan_ppm+a.loan_fraction_ppm;
   paid:=trunc(units/1000000); a.loan_fraction_ppm:=mod(units,1000000)::integer;
   a.loan_debt:=a.loan_debt+paid; loan_paid:=loan_paid+paid;
  END IF;
  v_day:=v_day+1;
 END LOOP;
 UPDATE public.game_bank_accounts SET balance=a.balance,deposit_fraction_ppm=a.deposit_fraction_ppm,
 interest_remainder=a.deposit_fraction_ppm/1000,loan_debt=a.loan_debt,loan_fraction_ppm=a.loan_fraction_ppm,settled_on=p_today WHERE profile_id=p_id;
 IF deposit_paid>0 THEN INSERT INTO public.game_bank_ledger(profile_id,kind,amount,balance_after,interest_days) VALUES(p_id,'interest',deposit_paid,a.balance,v_days); END IF;
 IF loan_paid>0 THEN INSERT INTO public.game_bank_loan_ledger(profile_id,kind,amount,debt_after,interest_days) VALUES(p_id,'loan_interest',loan_paid,a.loan_debt,v_days); END IF;
END $$;
CREATE OR REPLACE FUNCTION public._gemu_bank_snapshot(p_id uuid)
RETURNS jsonb LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
 SELECT jsonb_build_object('ok',true,'nickname',p.nickname,'cash',p.coins,'balance',a.balance::text,
 'total',(p.coins::numeric+a.balance)::text,'interest_remainder',a.interest_remainder,'deposit_fraction_ppm',a.deposit_fraction_ppm,'settled_on',a.settled_on,
 'loan_debt',a.loan_debt::text,'loan_fraction_ppm',a.loan_fraction_ppm,
 'loan_payoff',(a.loan_debt+CASE WHEN a.loan_fraction_ppm>0 THEN 1 ELSE 0 END)::text,
 'loan_available',greatest(0,1000-a.loan_debt-CASE WHEN a.loan_fraction_ppm>0 THEN 1 ELSE 0 END)::text,
 'loan_limit',1000,'rates',public._gemu_bank_rates((clock_timestamp() AT TIME ZONE 'Asia/Seoul')::date),
 'history',coalesce((SELECT jsonb_agg(to_jsonb(h) ORDER BY h.created_at DESC,h.kind,h.id DESC) FROM (
 SELECT * FROM (
 (SELECT id,kind,amount::text,balance_after::text,NULL::text AS debt_after,counterparty,interest_days,created_at FROM public.game_bank_ledger WHERE profile_id=p_id ORDER BY id DESC LIMIT 50)
 UNION ALL
 (SELECT id,kind,amount::text,NULL::text,debt_after::text,NULL::text,interest_days,created_at FROM public.game_bank_loan_ledger WHERE profile_id=p_id ORDER BY id DESC LIMIT 50)
 ) combined ORDER BY created_at DESC,kind,id DESC LIMIT 50
 ) h),'[]'::jsonb))
 FROM public.game_profiles p JOIN public.game_bank_accounts a ON a.profile_id=p.id WHERE p.id=p_id;
$$;
-- 닉네임 검색/전체 목록: 키셋 페이지네이션. 인증된 회원의 닉네임과 ID만 반환.
CREATE OR REPLACE FUNCTION public.gemu_bank_directory(p_token text,p_query text DEFAULT '',p_after_name text DEFAULT NULL,p_after_id uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE v_id uuid:=public._gemu_bank_user(p_token); q text:=lower(btrim(coalesce(p_query,''))); v_rows jsonb;
BEGIN
 IF char_length(q)>16 OR (p_after_name IS NULL)<>(p_after_id IS NULL) THEN RAISE EXCEPTION 'BANK_BAD_QUERY'; END IF;
 SELECT coalesce(jsonb_agg(to_jsonb(s) ORDER BY lower(s.nickname),s.id),'[]'::jsonb) INTO v_rows FROM (
 SELECT id,nickname FROM public.game_profiles WHERE id<>v_id AND password_hash IS NOT NULL
 AND (q='' OR strpos(lower(nickname),q)>0)
 AND (p_after_id IS NULL OR (lower(nickname),id)>(lower(p_after_name),p_after_id))
 ORDER BY lower(nickname),id LIMIT 41) s;
 RETURN jsonb_build_object('ok',true,'results',CASE WHEN jsonb_array_length(v_rows)>40 THEN v_rows-40 ELSE v_rows END,'has_more',jsonb_array_length(v_rows)>40);
END $$;
-- 계정당 대출 원리금 한도 1,000코인(이자로 한도 초과 가능). 현금으로 지급/상환.
CREATE OR REPLACE FUNCTION public.gemu_bank_loan_move(p_token text,p_kind text,p_amount bigint,p_request_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE v_id uuid:=public._gemu_bank_user(p_token); a public.game_bank_accounts%ROWTYPE; v_cash integer; payoff numeric; old public.game_bank_loan_ledger%ROWTYPE;
BEGIN
 IF p_kind IS NULL OR p_kind NOT IN ('loan','repay') OR p_amount IS NULL OR p_amount NOT BETWEEN 1 AND 2147483647 OR p_request_id IS NULL THEN RAISE EXCEPTION 'BANK_BAD_AMOUNT'; END IF;
 SELECT coins INTO v_cash FROM public.game_profiles WHERE id=v_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'BANK_AUTH_REQUIRED'; END IF;
 PERFORM public._gemu_bank_settle(v_id,(clock_timestamp() AT TIME ZONE 'Asia/Seoul')::date);
 SELECT * INTO old FROM public.game_bank_loan_ledger WHERE profile_id=v_id AND request_id=p_request_id;
 IF FOUND THEN
  IF old.kind<>p_kind OR abs(old.amount)<>p_amount THEN RAISE EXCEPTION 'BANK_REQUEST_MISMATCH'; END IF;
  RETURN public._gemu_bank_snapshot(v_id)||jsonb_build_object('duplicate',true);
 END IF;
 SELECT * INTO a FROM public.game_bank_accounts WHERE profile_id=v_id;
 payoff:=a.loan_debt+CASE WHEN a.loan_fraction_ppm>0 THEN 1 ELSE 0 END;
 IF p_kind='loan' THEN
  IF payoff+p_amount>1000 THEN RAISE EXCEPTION 'BANK_LOAN_LIMIT'; END IF;
  IF v_cash::bigint+p_amount>2147483647 THEN RAISE EXCEPTION 'BANK_CASH_LIMIT'; END IF;
  a.loan_debt:=a.loan_debt+p_amount;
 ELSE
  IF p_amount>payoff THEN RAISE EXCEPTION 'BANK_REPAY_LIMIT'; END IF;
  IF v_cash<p_amount THEN RAISE EXCEPTION 'BANK_NO_CASH'; END IF;
  IF p_amount=payoff THEN a.loan_debt:=0; a.loan_fraction_ppm:=0; ELSE a.loan_debt:=a.loan_debt-p_amount; END IF;
 END IF;
 UPDATE public.game_bank_accounts SET loan_debt=a.loan_debt,loan_fraction_ppm=a.loan_fraction_ppm WHERE profile_id=v_id;
 UPDATE public.game_profiles SET coins=coins+(CASE WHEN p_kind='loan' THEN p_amount ELSE -p_amount END)::integer,updated_at=now() WHERE id=v_id;
 INSERT INTO public.coin_transactions(profile_id,amount,reason) VALUES(v_id,(CASE WHEN p_kind='loan' THEN p_amount ELSE -p_amount END)::integer,CASE WHEN p_kind='loan' THEN '은행 대출' ELSE '은행 대출 상환' END);
 INSERT INTO public.game_bank_loan_ledger(profile_id,kind,amount,debt_after,request_id) VALUES(v_id,p_kind,CASE WHEN p_kind='loan' THEN p_amount ELSE -p_amount END,a.loan_debt,p_request_id);
 RETURN public._gemu_bank_snapshot(v_id);
END $$;
CREATE OR REPLACE FUNCTION public.gemu_bank_admin_rates(p_token text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE v_id uuid:=public._gemu_bank_user(p_token);
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.game_profiles WHERE id=v_id AND is_developer IS TRUE) THEN RAISE EXCEPTION 'BANK_DEV_ONLY'; END IF;
 RETURN public._gemu_bank_rates((clock_timestamp() AT TIME ZONE 'Asia/Seoul')::date);
END $$;
CREATE OR REPLACE FUNCTION public.gemu_bank_admin_set_rates(p_token text,p_deposit_ppm integer,p_loan_ppm integer)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE v_id uuid:=public._gemu_bank_user(p_token); today date;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.game_profiles WHERE id=v_id AND is_developer IS TRUE) THEN RAISE EXCEPTION 'BANK_DEV_ONLY'; END IF;
 IF p_deposit_ppm IS NULL OR p_loan_ppm IS NULL OR p_deposit_ppm NOT BETWEEN 0 AND 100000 OR p_loan_ppm NOT BETWEEN 0 AND 100000 THEN RAISE EXCEPTION 'BANK_BAD_RATE'; END IF;
 PERFORM pg_advisory_xact_lock(541208,1);
 today:=(clock_timestamp() AT TIME ZONE 'Asia/Seoul')::date;
 INSERT INTO public.game_bank_rate_history(effective_on,deposit_ppm,loan_ppm,changed_by) VALUES(today+1,p_deposit_ppm,p_loan_ppm,v_id)
 ON CONFLICT(effective_on) DO UPDATE SET deposit_ppm=excluded.deposit_ppm,loan_ppm=excluded.loan_ppm,changed_by=excluded.changed_by,changed_at=clock_timestamp();
 RETURN public._gemu_bank_rates(today);
END $$;
REVOKE ALL ON FUNCTION public._gemu_bank_rates(date),public._gemu_bank_settle(uuid,date),public._gemu_bank_snapshot(uuid) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.gemu_bank_directory(text,text,text,uuid),public.gemu_bank_loan_move(text,text,bigint,uuid),public.gemu_bank_admin_rates(text),public.gemu_bank_admin_set_rates(text,integer,integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.gemu_bank_directory(text,text,text,uuid),public.gemu_bank_loan_move(text,text,bigint,uuid),public.gemu_bank_admin_rates(text),public.gemu_bank_admin_set_rates(text,integer,integer) TO anon,authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
