-- 게임놀이터 84 / 교사 페널티(코인·XP 환수, 계좌 정지, 카지노 배팅 금지) + 사용자별 기록 조회 + 홈 페널티 안내 + 건의사항 '페널티 정정'
-- 선행: 18·52(교사 지급) · 53·54·74(은행·실버) · 69·70·73·80·82(카지노) · 75·79·83(ACX) · 25·66(건의사항)
--  · game_user_penalties : 계정 정지(은행 입금·출금·송금·대출·상환 + ACX 주식 매수·매도 차단) / 카지노 배팅 금지 상태
--  · game_penalty_logs   : 모든 페널티 조치(환수·정지·해제)를 사유·수량·시각과 함께 영구 기록
--  · 교사 RPC           : teacher_reclaim_coins / teacher_reclaim_xp / teacher_set_account_freeze / teacher_set_casino_ban / teacher_get_logs
--  · 본인 안내 RPC      : gemu_my_penalty_status(p_token) — 홈 화면 페널티 안내 팝업용
--  · teacher_get_accounts 에 페널티 상태·실버·은행 잔고 필드 추가(기존 반환 필드는 그대로)
--  · 차단
--      은행 : gemu_silver_move(입금·출금·송금·대출·상환) → 'ACCOUNT_FROZEN: 사유'
--      주식 : acx_order(시장가·지정가 매수/매도)           → 'ACCOUNT_FROZEN: 사유' (계좌 정지 시 미체결 주문 취소)
--      카지노: gemu_casino_exchange(kind='buy')·gemu_casino_start·gemu_casino_horse_bet → 'CASINO_BANNED: 사유'
--  · 건의사항 카테고리에 '페널티 정정' 추가
--  · 재실행 안전(CREATE OR REPLACE + IF NOT EXISTS). 기존 함수 로직은 차단 검사만 추가하고 그대로 유지.
BEGIN;
SELECT pg_advisory_xact_lock(691210,1);

/* ---------- 0. 선행 확인 ---------- */
DO $$ BEGIN
 IF to_regclass('public.game_profiles') IS NULL OR to_regclass('public.game_bank_ledger') IS NULL THEN RAISE EXCEPTION '기본 게임 테이블이 없습니다'; END IF;
 IF to_regprocedure('public.gemu_silver_move(text,text,bigint,uuid,uuid,text)') IS NULL THEN RAISE EXCEPTION '74번 실버 SQL 먼저 실행'; END IF;
 IF to_regclass('public.game_casino_wallets') IS NULL THEN RAISE EXCEPTION '69번 카지노 SQL 먼저 실행'; END IF;
 IF to_regclass('public.acx_orders') IS NULL THEN RAISE EXCEPTION '75번 ACX SQL 먼저 실행'; END IF;
END $$;

/* ---------- 1. 페널티 상태 · 이력 표 ---------- */
CREATE TABLE IF NOT EXISTS public.game_user_penalties (
  profile_id uuid PRIMARY KEY REFERENCES public.game_profiles(id) ON DELETE CASCADE,
  account_frozen boolean NOT NULL DEFAULT false,
  account_frozen_reason text,
  account_frozen_at timestamptz,
  casino_banned boolean NOT NULL DEFAULT false,
  casino_banned_reason text,
  casino_banned_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.game_penalty_logs (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  profile_id uuid NOT NULL REFERENCES public.game_profiles(id) ON DELETE CASCADE,
  action text NOT NULL CHECK (action IN ('coin_reclaim','xp_reclaim','account_freeze','account_unfreeze','casino_ban','casino_unban')),
  amount_silver bigint CHECK (amount_silver IS NULL OR amount_silver >= 0),
  amount_xp integer CHECK (amount_xp IS NULL OR amount_xp >= 0),
  reason text NOT NULL,
  detail jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS game_penalty_logs_profile_idx ON public.game_penalty_logs(profile_id, created_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS game_penalty_logs_created_idx ON public.game_penalty_logs(created_at DESC, id DESC);

ALTER TABLE public.game_user_penalties ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.game_penalty_logs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.game_user_penalties, public.game_penalty_logs FROM PUBLIC, anon, authenticated;

/* ---------- 2. 은행 원장에 페널티 환수 종류 추가 ---------- */
ALTER TABLE public.game_bank_ledger DROP CONSTRAINT IF EXISTS acx_bank_kind_check;
ALTER TABLE public.game_bank_ledger ADD CONSTRAINT acx_bank_kind_check
  CHECK (kind IN ('deposit','withdraw','send','receive','interest','stock_reserve','stock_refund','stock_sale','stock_dividend','stock_liquidation','penalty'));

/* ---------- 3. 건의사항 카테고리에 '페널티 정정' 추가 ---------- */
ALTER TABLE public.game_suggestions DROP CONSTRAINT IF EXISTS game_suggestions_category_check;
ALTER TABLE public.game_suggestions ADD CONSTRAINT game_suggestions_category_check
  CHECK (category IN ('버그 발생','기능 추가','게임 추가','페널티 정정','기타'));

CREATE OR REPLACE FUNCTION public.submit_game_suggestion(p_nickname text, p_category text, p_message text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
declare
  v_nickname text := btrim(coalesce(p_nickname, ''));
  v_category text := btrim(coalesce(p_category, ''));
  v_message text := btrim(coalesce(p_message, ''));
begin
  if char_length(v_nickname) < 1 or char_length(v_nickname) > 16 then
    return jsonb_build_object('ok', false, 'message', '닉네임 정보가 올바르지 않습니다. 다시 로그인해 주세요.');
  end if;
  if v_category not in ('버그 발생','기능 추가','게임 추가','페널티 정정','기타') then
    return jsonb_build_object('ok', false, 'message', '카테고리를 선택해 주세요.');
  end if;
  if char_length(v_message) < 1 or char_length(v_message) > 1000 then
    return jsonb_build_object('ok', false, 'message', '건의 내용은 1~1000자로 입력해 주세요.');
  end if;
  insert into public.game_suggestions (nickname, category, message) values (v_nickname, v_category, v_message);
  return jsonb_build_object('ok', true, 'message', '건의사항을 접수했습니다.');
end;
$$;
REVOKE ALL ON FUNCTION public.submit_game_suggestion(text, text, text) FROM public;
GRANT EXECUTE ON FUNCTION public.submit_game_suggestion(text, text, text) TO anon, authenticated;

/* ---------- 4. 페널티 차단 도우미 ---------- */
CREATE OR REPLACE FUNCTION public._penalty_account_frozen_reason(p_id uuid) RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public AS $$
 SELECT coalesce(nullif(btrim(account_frozen_reason),''),'부적절한 코인·XP 획득') FROM public.game_user_penalties WHERE profile_id=p_id AND account_frozen;
$$;
CREATE OR REPLACE FUNCTION public._penalty_casino_banned_reason(p_id uuid) RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public AS $$
 SELECT coalesce(nullif(btrim(casino_banned_reason),''),'부적절한 코인·XP 획득') FROM public.game_user_penalties WHERE profile_id=p_id AND casino_banned;
$$;
CREATE OR REPLACE FUNCTION public._penalty_assert_account_active(p_id uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE r text := public._penalty_account_frozen_reason(p_id);
BEGIN
 IF r IS NOT NULL THEN RAISE EXCEPTION 'ACCOUNT_FROZEN: %', r; END IF;
END $$;
CREATE OR REPLACE FUNCTION public._penalty_assert_casino_allowed(p_id uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE r text := public._penalty_casino_banned_reason(p_id);
BEGIN
 IF r IS NOT NULL THEN RAISE EXCEPTION 'CASINO_BANNED: %', r; END IF;
END $$;
REVOKE ALL ON FUNCTION public._penalty_account_frozen_reason(uuid), public._penalty_casino_banned_reason(uuid),
  public._penalty_assert_account_active(uuid), public._penalty_assert_casino_allowed(uuid) FROM PUBLIC, anon, authenticated;

/* ---------- 5. 교사 계정 목록: 페널티 상태 · 실버 · 은행 잔고 포함(기존 필드 유지) ---------- */
CREATE OR REPLACE FUNCTION public.teacher_get_accounts(p_code text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $fn$
declare v_accounts jsonb;
begin
  if not public.teacher_code_valid(p_code) then
    return jsonb_build_object('ok', false, 'message', '교사 코드가 맞지 않습니다.');
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', gp.id,
    'nickname', gp.nickname,
    'coins', gp.coins,
    'silver', coalesce(f.silver, 0),
    'bank_balance', coalesce(a.balance, 0)::numeric(24,3)::text,
    'xp', coalesce(gp.xp, 0),
    'level', public.game_level_from_xp(coalesce(gp.xp, 0)),
    'created_at', gp.created_at,
    'account_number', gp.account_number,
    'is_developer', gp.is_developer,
    'is_teacher', gp.is_teacher,
    'force_nickname_change', gp.force_nickname_change,
    'account_frozen', coalesce(pn.account_frozen, false),
    'account_frozen_reason', pn.account_frozen_reason,
    'account_frozen_at', pn.account_frozen_at,
    'casino_banned', coalesce(pn.casino_banned, false),
    'casino_banned_reason', pn.casino_banned_reason,
    'casino_banned_at', pn.casino_banned_at
  ) order by gp.account_number), '[]'::jsonb)
  into v_accounts
  from public.game_profiles gp
  left join public.acx_cash_fraction f on f.profile_id = gp.id
  left join public.game_bank_accounts a on a.profile_id = gp.id
  left join public.game_user_penalties pn on pn.profile_id = gp.id;

  return jsonb_build_object('ok', true, 'accounts', v_accounts);
end;
$fn$;
REVOKE ALL ON FUNCTION public.teacher_get_accounts(text) FROM public;
GRANT EXECUTE ON FUNCTION public.teacher_get_accounts(text) TO anon, authenticated;

/* ---------- 6. 교사: 코인 환수 (현금 지갑[코인+실버] → 은행 예금 순서로 차감, 보유분 초과 시 전액 클램프) ---------- */
CREATE OR REPLACE FUNCTION public.teacher_reclaim_coins(p_code text, p_nickname text, p_amount integer, p_reason text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
declare
  target public.game_profiles%rowtype;
  reason_value text := left(btrim(coalesce(p_reason, '')), 200);
  request_silver bigint;
  wallet_silver bigint;
  bank_silver bigint;
  available_silver bigint;
  actual_silver bigint;
  take_wallet bigint;
  take_bank bigint;
  new_wallet bigint;
  new_coins integer;
  new_silver integer;
  old_coins integer;
  new_bank numeric(24,3);
  log_id bigint;
begin
  if public.teacher_code_valid(p_code) is not true then
    return jsonb_build_object('ok', false, 'message', '교사 코드가 맞지 않습니다.');
  end if;
  if p_amount is null or p_amount < 1 or p_amount > 100000 then
    return jsonb_build_object('ok', false, 'message', '환수할 코인 수는 1~100000 사이 정수로 입력해 주세요.');
  end if;
  if reason_value = '' then
    return jsonb_build_object('ok', false, 'message', '환수 사유를 입력해 주세요.');
  end if;
  select * into target from public.game_profiles
   where lower(nickname) = lower(btrim(coalesce(p_nickname, ''))) for update;
  if not found then
    return jsonb_build_object('ok', false, 'message', '해당 닉네임의 계정을 찾지 못했어요.');
  end if;

  perform public._gemu_bank_settle(target.id, (clock_timestamp() AT TIME ZONE 'Asia/Seoul')::date);

  request_silver := p_amount::bigint * 1000;
  wallet_silver := public._acx_cash(target.id);
  select coalesce((balance * 1000)::bigint, 0) into bank_silver from public.game_bank_accounts where profile_id = target.id;
  bank_silver := coalesce(bank_silver, 0);
  available_silver := wallet_silver + bank_silver;
  actual_silver := least(request_silver, available_silver);

  if actual_silver <= 0 then
    return jsonb_build_object('ok', false, 'message', '환수할 보유 코인(현금·은행 예금)이 없습니다.');
  end if;

  take_wallet := least(wallet_silver, actual_silver);
  take_bank := actual_silver - take_wallet;
  old_coins := target.coins;
  new_wallet := wallet_silver - take_wallet;
  new_coins := (new_wallet / 1000)::integer;
  new_silver := (new_wallet % 1000)::integer;

  update public.game_profiles set coins = new_coins, updated_at = now() where id = target.id;
  insert into public.acx_cash_fraction(profile_id, silver) values (target.id, new_silver)
    on conflict (profile_id) do update set silver = excluded.silver;

  if new_coins <> old_coins then
    insert into public.coin_transactions(profile_id, amount, reason)
      values (target.id, new_coins - old_coins, '페널티 환수: ' || reason_value);
  end if;

  if take_bank > 0 then
    update public.game_bank_accounts set balance = balance - (take_bank / 1000.0)
      where profile_id = target.id returning balance into new_bank;
    insert into public.game_bank_ledger(profile_id, kind, amount, balance_after, counterparty)
      values (target.id, 'penalty', -(take_bank / 1000.0), new_bank, '교사 페널티 환수');
  else
    select balance into new_bank from public.game_bank_accounts where profile_id = target.id;
  end if;

  insert into public.game_penalty_logs(profile_id, action, amount_silver, reason, detail)
  values (target.id, 'coin_reclaim', actual_silver, reason_value, jsonb_build_object(
    'requested_silver', request_silver,
    'wallet_silver_taken', take_wallet,
    'bank_silver_taken', take_bank,
    'clamped', actual_silver < request_silver,
    'coins_before', old_coins,
    'coins_after', new_coins,
    'silver_after', new_silver,
    'wallet_silver_before', wallet_silver,
    'bank_silver_before', bank_silver,
    'bank_silver_after', bank_silver - take_bank
  )) returning id into log_id;

  return jsonb_build_object(
    'ok', true,
    'nickname', target.nickname,
    'reclaimed_silver', actual_silver,
    'requested_silver', request_silver,
    'clamped', actual_silver < request_silver,
    'reclaimed_coins', (actual_silver / 1000.0)::numeric(24,3)::text,
    'wallet_taken_silver', take_wallet,
    'bank_taken_silver', take_bank,
    'coins', new_coins,
    'silver', new_silver,
    'bank_balance', coalesce(new_bank, 0)::numeric(24,3)::text,
    'reason', reason_value,
    'log_id', log_id
  );
end;
$$;
REVOKE ALL ON FUNCTION public.teacher_reclaim_coins(text, text, integer, text) FROM public;
GRANT EXECUTE ON FUNCTION public.teacher_reclaim_coins(text, text, integer, text) TO anon, authenticated;

/* ---------- 7. 교사: XP 환수 (보유 XP 초과 시 전액 클램프) ---------- */
CREATE OR REPLACE FUNCTION public.teacher_reclaim_xp(p_code text, p_nickname text, p_amount integer, p_reason text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
declare
  target public.game_profiles%rowtype;
  reason_value text := left(btrim(coalesce(p_reason, '')), 200);
  current_xp integer;
  actual_xp integer;
  log_id bigint;
begin
  if public.teacher_code_valid(p_code) is not true then
    return jsonb_build_object('ok', false, 'message', '교사 코드가 맞지 않습니다.');
  end if;
  if p_amount is null or p_amount < 1 or p_amount > 100000 then
    return jsonb_build_object('ok', false, 'message', '환수할 XP는 1~100000 사이 정수로 입력해 주세요.');
  end if;
  if reason_value = '' then
    return jsonb_build_object('ok', false, 'message', '환수 사유를 입력해 주세요.');
  end if;
  select * into target from public.game_profiles
   where lower(nickname) = lower(btrim(coalesce(p_nickname, ''))) for update;
  if not found then
    return jsonb_build_object('ok', false, 'message', '해당 닉네임의 계정을 찾지 못했어요.');
  end if;

  current_xp := coalesce(target.xp, 0);
  actual_xp := least(p_amount, current_xp);
  if actual_xp <= 0 then
    return jsonb_build_object('ok', false, 'message', '환수할 XP가 없습니다.');
  end if;

  update public.game_profiles set xp = greatest(0, coalesce(xp, 0) - actual_xp), updated_at = now()
    where id = target.id returning * into target;

  insert into public.game_xp_grants(profile_id, amount, reason)
    values (target.id, -actual_xp, '페널티 환수: ' || reason_value);

  insert into public.game_penalty_logs(profile_id, action, amount_xp, reason, detail)
  values (target.id, 'xp_reclaim', actual_xp, reason_value, jsonb_build_object(
    'requested_xp', p_amount,
    'xp_before', current_xp,
    'xp_after', coalesce(target.xp, 0),
    'clamped', actual_xp < p_amount
  )) returning id into log_id;

  return jsonb_build_object(
    'ok', true,
    'nickname', target.nickname,
    'reclaimed_xp', actual_xp,
    'requested_xp', p_amount,
    'clamped', actual_xp < p_amount,
    'xp', coalesce(target.xp, 0),
    'level', public.game_level_from_xp(coalesce(target.xp, 0)),
    'reason', reason_value,
    'log_id', log_id
  );
end;
$$;
REVOKE ALL ON FUNCTION public.teacher_reclaim_xp(text, text, integer, text) FROM public;
GRANT EXECUTE ON FUNCTION public.teacher_reclaim_xp(text, text, integer, text) TO anon, authenticated;

/* ---------- 8. 교사: 계좌 정지 / 해제 (정지 시 미체결 ACX 주문 취소) ---------- */
CREATE OR REPLACE FUNCTION public.teacher_set_account_freeze(p_code text, p_nickname text, p_frozen boolean, p_reason text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
declare
  target public.game_profiles%rowtype;
  reason_value text := left(btrim(coalesce(p_reason, '')), 200);
  log_id bigint;
  cancelled_orders integer := 0;
  r record;
begin
  if public.teacher_code_valid(p_code) is not true then
    return jsonb_build_object('ok', false, 'message', '교사 코드가 맞지 않습니다.');
  end if;
  if p_frozen is null then
    return jsonb_build_object('ok', false, 'message', '정지 또는 해제 여부가 필요합니다.');
  end if;
  if reason_value = '' then
    return jsonb_build_object('ok', false, 'message', '사유를 입력해 주세요.');
  end if;
  select * into target from public.game_profiles
   where lower(nickname) = lower(btrim(coalesce(p_nickname, ''))) for update;
  if not found then
    return jsonb_build_object('ok', false, 'message', '해당 닉네임의 계정을 찾지 못했어요.');
  end if;

  insert into public.game_user_penalties(profile_id) values (target.id) on conflict (profile_id) do nothing;

  if p_frozen then
    update public.game_user_penalties
       set account_frozen = true, account_frozen_reason = reason_value, account_frozen_at = now(), updated_at = now()
     where profile_id = target.id;
    -- 계좌 정지 중에도 미체결 주문이 체결되어 우회 매매되지 않도록 대기 주문을 취소(예약금·주식 반환).
    if to_regclass('public.acx_orders') is not null then
      perform pg_advisory_xact_lock(691210,1);
      for r in select id from public.acx_orders where actor = target.id and state in ('open','queued') loop
        perform public._acx_cancel(r.id);
        cancelled_orders := cancelled_orders + 1;
      end loop;
    end if;
  else
    update public.game_user_penalties
       set account_frozen = false, account_frozen_reason = null, account_frozen_at = null, updated_at = now()
     where profile_id = target.id;
  end if;

  insert into public.game_penalty_logs(profile_id, action, reason, detail)
  values (target.id, case when p_frozen then 'account_freeze' else 'account_unfreeze' end, reason_value,
          jsonb_build_object('cancelled_open_orders', cancelled_orders))
  returning id into log_id;

  return jsonb_build_object('ok', true, 'nickname', target.nickname, 'account_frozen', p_frozen,
    'cancelled_orders', cancelled_orders, 'reason', reason_value, 'log_id', log_id);
end;
$$;
REVOKE ALL ON FUNCTION public.teacher_set_account_freeze(text, text, boolean, text) FROM public;
GRANT EXECUTE ON FUNCTION public.teacher_set_account_freeze(text, text, boolean, text) TO anon, authenticated;

/* ---------- 9. 교사: 카지노 배팅 금지 / 해제 ---------- */
CREATE OR REPLACE FUNCTION public.teacher_set_casino_ban(p_code text, p_nickname text, p_banned boolean, p_reason text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
declare
  target public.game_profiles%rowtype;
  reason_value text := left(btrim(coalesce(p_reason, '')), 200);
  log_id bigint;
begin
  if public.teacher_code_valid(p_code) is not true then
    return jsonb_build_object('ok', false, 'message', '교사 코드가 맞지 않습니다.');
  end if;
  if p_banned is null then
    return jsonb_build_object('ok', false, 'message', '금지 또는 해제 여부가 필요합니다.');
  end if;
  if reason_value = '' then
    return jsonb_build_object('ok', false, 'message', '사유를 입력해 주세요.');
  end if;
  select * into target from public.game_profiles
   where lower(nickname) = lower(btrim(coalesce(p_nickname, ''))) for update;
  if not found then
    return jsonb_build_object('ok', false, 'message', '해당 닉네임의 계정을 찾지 못했어요.');
  end if;

  insert into public.game_user_penalties(profile_id) values (target.id) on conflict (profile_id) do nothing;

  if p_banned then
    update public.game_user_penalties
       set casino_banned = true, casino_banned_reason = reason_value, casino_banned_at = now(), updated_at = now()
     where profile_id = target.id;
  else
    update public.game_user_penalties
       set casino_banned = false, casino_banned_reason = null, casino_banned_at = null, updated_at = now()
     where profile_id = target.id;
  end if;

  insert into public.game_penalty_logs(profile_id, action, reason)
  values (target.id, case when p_banned then 'casino_ban' else 'casino_unban' end, reason_value)
  returning id into log_id;

  return jsonb_build_object('ok', true, 'nickname', target.nickname, 'casino_banned', p_banned,
    'reason', reason_value, 'log_id', log_id);
end;
$$;
REVOKE ALL ON FUNCTION public.teacher_set_casino_ban(text, text, boolean, text) FROM public;
GRANT EXECUTE ON FUNCTION public.teacher_set_casino_ban(text, text, boolean, text) TO anon, authenticated;

/* ---------- 10. 교사: 기록 조회 (코인·XP·송금·페널티, 최신순·닉네임 부분 검색·페이지네이션) ---------- */
CREATE OR REPLACE FUNCTION public.teacher_get_logs(
  p_code text, p_kind text, p_nickname text DEFAULT NULL, p_limit integer DEFAULT 50, p_offset integer DEFAULT 0
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
declare
  q text := lower(btrim(coalesce(p_nickname, '')));
  lim integer := greatest(1, least(coalesce(p_limit, 50), 200));
  off integer := greatest(0, coalesce(p_offset, 0));
  v_entries jsonb := '[]'::jsonb;
  v_total bigint := 0;
begin
  if public.teacher_code_valid(p_code) is not true then
    return jsonb_build_object('ok', false, 'message', '교사 코드가 맞지 않습니다.');
  end if;
  if p_kind is null or p_kind not in ('coin','xp','transfer','penalty') then
    return jsonb_build_object('ok', false, 'message', '조회 종류가 올바르지 않습니다.');
  end if;

  if p_kind = 'coin' then
    select count(*) into v_total from public.coin_transactions ct join public.game_profiles gp on gp.id = ct.profile_id
     where q = '' or strpos(lower(gp.nickname), q) > 0;
    select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at desc, x.id desc), '[]'::jsonb) into v_entries from (
      select ct.id, gp.nickname, ct.amount, ct.reason, ct.created_at
      from public.coin_transactions ct join public.game_profiles gp on gp.id = ct.profile_id
      where q = '' or strpos(lower(gp.nickname), q) > 0
      order by ct.created_at desc, ct.id desc limit lim offset off) x;
  elsif p_kind = 'xp' then
    select count(*) into v_total from public.game_xp_grants gx join public.game_profiles gp on gp.id = gx.profile_id
     where q = '' or strpos(lower(gp.nickname), q) > 0;
    select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at desc, x.id desc), '[]'::jsonb) into v_entries from (
      select gx.id, gp.nickname, gx.amount, gx.reason, gx.created_at
      from public.game_xp_grants gx join public.game_profiles gp on gp.id = gx.profile_id
      where q = '' or strpos(lower(gp.nickname), q) > 0
      order by gx.created_at desc, gx.id desc limit lim offset off) x;
  elsif p_kind = 'transfer' then
    select count(*) into v_total from public.game_bank_ledger h join public.game_profiles gp on gp.id = h.profile_id
     where h.kind = 'send'
       and (q = '' or strpos(lower(gp.nickname), q) > 0 or strpos(lower(coalesce(h.counterparty, '')), q) > 0);
    select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at desc, x.id desc), '[]'::jsonb) into v_entries from (
      select h.id, gp.nickname as from_nickname, coalesce(h.counterparty, '알 수 없음') as to_nickname,
             abs(h.amount)::numeric(24,3)::text as amount,
             (abs(h.amount) * 1000)::bigint::text as amount_silver,
             null::text as memo, h.created_at
      from public.game_bank_ledger h join public.game_profiles gp on gp.id = h.profile_id
      where h.kind = 'send'
        and (q = '' or strpos(lower(gp.nickname), q) > 0 or strpos(lower(coalesce(h.counterparty, '')), q) > 0)
      order by h.created_at desc, h.id desc limit lim offset off) x;
  elsif p_kind = 'penalty' then
    select count(*) into v_total from public.game_penalty_logs l join public.game_profiles gp on gp.id = l.profile_id
     where q = '' or strpos(lower(gp.nickname), q) > 0;
    select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at desc, x.id desc), '[]'::jsonb) into v_entries from (
      select l.id, gp.nickname, l.action, l.amount_silver, l.amount_xp, l.reason, l.detail, l.created_at
      from public.game_penalty_logs l join public.game_profiles gp on gp.id = l.profile_id
      where q = '' or strpos(lower(gp.nickname), q) > 0
      order by l.created_at desc, l.id desc limit lim offset off) x;
  end if;

  return jsonb_build_object('ok', true, 'kind', p_kind, 'filter', q, 'entries', v_entries,
    'total', v_total, 'limit', lim, 'offset', off,
    'has_more', off + jsonb_array_length(v_entries) < v_total);
end;
$$;
REVOKE ALL ON FUNCTION public.teacher_get_logs(text, text, text, integer, integer) FROM public;
GRANT EXECUTE ON FUNCTION public.teacher_get_logs(text, text, text, integer, integer) TO anon, authenticated;

/* ---------- 11. 본인 페널티 상태 조회 (홈 안내 팝업용, 은행 토큰 인증) ---------- */
CREATE OR REPLACE FUNCTION public.gemu_my_penalty_status(p_token text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
declare u uuid := public._gemu_bank_user(p_token); pn public.game_user_penalties%rowtype;
begin
  select * into pn from public.game_user_penalties where profile_id = u;
  return jsonb_build_object(
    'ok', true,
    'account_frozen', coalesce(pn.account_frozen, false),
    'account_frozen_reason', pn.account_frozen_reason,
    'account_frozen_at', pn.account_frozen_at,
    'casino_banned', coalesce(pn.casino_banned, false),
    'casino_banned_reason', pn.casino_banned_reason,
    'casino_banned_at', pn.casino_banned_at,
    'logs', coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at desc, x.id desc) from (
      select id, action, amount_silver, amount_xp, reason, detail, created_at
      from public.game_penalty_logs where profile_id = u
      order by created_at desc, id desc limit 20) x), '[]'::jsonb)
  );
end;
$$;
REVOKE ALL ON FUNCTION public.gemu_my_penalty_status(text) FROM public;
GRANT EXECUTE ON FUNCTION public.gemu_my_penalty_status(text) TO anon, authenticated;

/* ---------- 12. 은행 차단: gemu_silver_move (74번 원문 + 계좌 정지 검사) ---------- */
CREATE OR REPLACE FUNCTION public.gemu_silver_move(p_token text,p_kind text,p_silver bigint,p_request_id uuid,p_recipient uuid DEFAULT NULL,p_recipient_nickname text DEFAULT NULL) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE v uuid:=public._gemu_bank_user(p_token); a public.game_bank_accounts%ROWTYPE; amt numeric; othername text; myname text; bal numeric; day date; old public.game_bank_ledger%ROWTYPE; oldloan public.game_bank_loan_ledger%ROWTYPE; payoff numeric;
BEGIN
 PERFORM public._penalty_assert_account_active(v);
 IF p_kind IS NULL OR p_kind NOT IN ('deposit','withdraw','send','loan','repay') OR p_silver IS NULL OR p_silver NOT BETWEEN 1 AND 2147483647999 OR p_request_id IS NULL THEN RAISE EXCEPTION 'BANK_BAD_AMOUNT'; END IF;
 IF (p_kind='send' AND (p_recipient IS NULL OR p_recipient=v)) OR (p_kind<>'send' AND p_recipient IS NOT NULL) THEN RAISE EXCEPTION 'BANK_BAD_RECIPIENT'; END IF;
 PERFORM pg_advisory_xact_lock(691210,1);
 PERFORM id FROM public.game_profiles WHERE id IN (v,p_recipient) ORDER BY id FOR UPDATE;
 day:=(clock_timestamp() AT TIME ZONE 'Asia/Seoul')::date; amt:=p_silver/1000.0;
 PERFORM public._gemu_bank_settle(v,day); SELECT * INTO a FROM public.game_bank_accounts WHERE profile_id=v;
 SELECT * INTO old FROM public.game_bank_ledger WHERE profile_id=v AND request_id=p_request_id;
 IF FOUND THEN IF old.kind<>p_kind OR abs(old.amount)<>amt THEN RAISE EXCEPTION 'BANK_REQUEST_MISMATCH'; END IF; RETURN public._gemu_bank_snapshot(v)||'{"duplicate":true}'::jsonb; END IF;
 SELECT * INTO oldloan FROM public.game_bank_loan_ledger WHERE profile_id=v AND request_id=p_request_id;
 IF FOUND THEN IF oldloan.kind<>p_kind OR abs(oldloan.amount)<>amt THEN RAISE EXCEPTION 'BANK_REQUEST_MISMATCH'; END IF; RETURN public._gemu_bank_snapshot(v)||'{"duplicate":true}'::jsonb; END IF;
 IF p_kind IN ('loan','repay') THEN
  payoff:=a.loan_debt+CASE WHEN a.loan_fraction_ppm>0 THEN .001 ELSE 0 END;
  IF p_kind='loan' THEN IF payoff+amt>1000 THEN RAISE EXCEPTION 'BANK_LOAN_LIMIT'; END IF; PERFORM public._acx_cash_delta(v,p_silver,'은행 대출'); a.loan_debt:=a.loan_debt+amt;
  ELSE IF amt>payoff THEN RAISE EXCEPTION 'BANK_REPAY_LIMIT'; END IF; PERFORM public._acx_cash_delta(v,-p_silver,'은행 대출 상환'); IF amt=payoff THEN a.loan_debt:=0; a.loan_fraction_ppm:=0; ELSE a.loan_debt:=a.loan_debt-amt; END IF; END IF;
  UPDATE public.game_bank_accounts SET loan_debt=a.loan_debt,loan_fraction_ppm=a.loan_fraction_ppm WHERE profile_id=v;
  INSERT INTO public.game_bank_loan_ledger(profile_id,kind,amount,debt_after,request_id) VALUES(v,p_kind,CASE WHEN p_kind='loan' THEN amt ELSE -amt END,a.loan_debt,p_request_id);
 ELSE
  IF p_kind='deposit' THEN PERFORM public._acx_cash_delta(v,-p_silver,'은행 입금'); a.balance:=a.balance+amt;
  ELSE IF a.balance<amt THEN RAISE EXCEPTION 'BANK_NO_BALANCE'; END IF; a.balance:=a.balance-amt;
   IF p_kind='withdraw' THEN PERFORM public._acx_cash_delta(v,p_silver,'은행 출금');
   ELSE SELECT nickname INTO othername FROM public.game_profiles WHERE id=p_recipient AND password_hash IS NOT NULL; IF NOT FOUND OR othername IS DISTINCT FROM p_recipient_nickname THEN RAISE EXCEPTION 'BANK_BAD_RECIPIENT'; END IF;
    SELECT nickname INTO myname FROM public.game_profiles WHERE id=v; PERFORM public._gemu_bank_settle(p_recipient,day);
    UPDATE public.game_bank_accounts SET balance=balance+amt WHERE profile_id=p_recipient RETURNING balance INTO bal;
    INSERT INTO public.game_bank_ledger(profile_id,kind,amount,balance_after,counterparty) VALUES(p_recipient,'receive',amt,bal,myname);
   END IF;
  END IF;
  UPDATE public.game_bank_accounts SET balance=a.balance WHERE profile_id=v;
  INSERT INTO public.game_bank_ledger(profile_id,kind,amount,balance_after,counterparty,request_id) VALUES(v,p_kind,CASE WHEN p_kind='deposit' THEN amt ELSE -amt END,a.balance,othername,p_request_id);
 END IF;
 RETURN public._gemu_bank_snapshot(v);
END $$;
REVOKE ALL ON FUNCTION public.gemu_silver_move(text,text,bigint,uuid,uuid,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.gemu_silver_move(text,text,bigint,uuid,uuid,text) TO anon,authenticated;

/* ---------- 13. ACX 주식 차단: acx_order (79번 원문 + 계좌 정지 검사) ---------- */
CREATE OR REPLACE FUNCTION public.acx_order(p_token text,p_symbol text,p_side text,p_kind text,p_price bigint,p_qty bigint,p_request uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$ DECLARE v uuid:=public._gemu_bank_user(p_token); n bigint; queued boolean; o public.acx_orders%ROWTYPE; m public.acx_market%ROWTYPE; BEGIN
 PERFORM public._acx_stock_access(v);
 PERFORM public._penalty_assert_account_active(v);
 PERFORM pg_advisory_xact_lock(691210,1); PERFORM public._acx_roll(); PERFORM public._acx_register(v);
 SELECT * INTO m FROM public.acx_market WHERE id=1;
 IF m.trade_mode='basic' THEN
  IF p_kind IS NULL OR p_kind NOT IN ('market','limit') THEN RAISE EXCEPTION 'ACX_BAD_ORDER'; END IF;
  n:=public._acx_basic_order(v,p_symbol,p_side,p_qty,p_request);
 ELSE
  queued:=NOT public._acx_open(); n:=public._acx_place(v,p_symbol,p_side,p_kind,p_price,p_qty,p_request,queued);
  IF NOT queued THEN PERFORM public._acx_match(p_symbol); IF p_kind='market' THEN PERFORM public._acx_cancel(n); END IF; END IF;
 END IF;
 SELECT * INTO o FROM public.acx_orders WHERE id=n; RETURN to_jsonb(o);
END $$;
REVOKE ALL ON FUNCTION public.acx_order(text,text,text,text,bigint,bigint,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.acx_order(text,text,text,text,bigint,bigint,uuid) TO anon,authenticated;

/* ---------- 14. 카지노 차단 ①: gemu_casino_exchange (70번 원문 + 칩 구매 시 배팅 금지 검사) ---------- */
CREATE OR REPLACE FUNCTION public.gemu_casino_exchange(p_token text,p_kind text,p_amount integer,p_revision integer,p_request_id uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE u uuid:=public._gemu_bank_user(p_token); c public.game_casino_settings%ROWTYPE; cash integer; chips bigint; cost integer; dc integer; dh integer; lg public.game_casino_ledger%ROWTYPE;
BEGIN
 IF p_kind IS NULL OR p_kind NOT IN ('buy','sell') OR p_amount IS NULL OR p_amount NOT BETWEEN 1 AND 100000 OR p_request_id IS NULL THEN RAISE EXCEPTION 'CASINO_BAD_AMOUNT'; END IF;
 SELECT coins INTO cash FROM public.game_profiles WHERE id=u FOR UPDATE;
 IF EXISTS(SELECT 1 FROM public.game_casino_ledger WHERE profile_id=u AND kind=p_kind AND request_id=p_request_id) THEN
  SELECT * INTO lg FROM public.game_casino_ledger WHERE profile_id=u AND kind=p_kind AND request_id=p_request_id;
  IF lg.chips_delta <> (CASE WHEN p_kind='buy' THEN p_amount::bigint ELSE -(p_amount::bigint) END) THEN
   RAISE EXCEPTION 'CASINO_BAD_REQUEST';
  END IF;
  RETURN public._gemu_casino_state(u);
 END IF;
 IF p_kind='buy' THEN PERFORM public._penalty_assert_casino_allowed(u); END IF;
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
REVOKE ALL ON FUNCTION public.gemu_casino_exchange(text,text,integer,integer,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.gemu_casino_exchange(text,text,integer,integer,uuid) TO anon,authenticated;

/* ---------- 15. 카지노 차단 ②: gemu_casino_start (80번 원문 + 배팅 금지 검사) ---------- */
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

/* ---------- 16. 카지노 차단 ③: gemu_casino_horse_bet (82번 원문 + 배팅 금지 검사) ---------- */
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
COMMIT;
