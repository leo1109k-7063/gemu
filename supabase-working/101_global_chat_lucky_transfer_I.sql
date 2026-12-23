-- 게임놀이터 101 / 💸 전체 채팅방 선착순 1명 송금 봉투 (먼저 클릭한 1명이 수령)
-- 선행: 96(1:1 편지·송금 gemu_letter_transfer · _gemu_assert_letters_enabled · game_bank_accounts/ledger)
--       · 100(game_global_messages · _gemu_global_message_json · gemu_global_chat_messages/send · gemu_teacher_global_chat_messages)
--       · 74(_gemu_bank_settle · _gemu_bank_snapshot · _acx_cash_delta) · 84(_penalty_assert_account_active · ACCOUNT_FROZEN)
--       · 53(game_bank_sessions · _gemu_bank_user)
--  · 화폐 단위: 1코인 = 1000실버. 96번 gemu_letter_transfer 와 똑같이 p_amount numeric(코인)을 받아
--    v_silver := round(p_amount * 1000)::bigint 로 변환하고, 은행 통장(game_bank_accounts.balance numeric(24,3))에서
--    즉시 차감(에스크로)한다. 수령 시 수령자 통장에 즉시 입금한다.
--  · game_global_messages.kind CHECK 확장: 'message','emoticon','system' + 'transfer' (기존 데이터 무손실)
--  · public.game_global_transfers : 전체 채팅 선착순 송금 봉투 1건 = 메시지 1건
--  · RPC (SECURITY DEFINER · 은행 세션 토큰 p_token)
--      gemu_global_chat_send_transfer(p_token, p_amount numeric, p_memo text, p_idem_key text)
--         → _gemu_assert_letters_enabled · 계정 정지(ACCOUNT_FROZEN) · 금액(0 초과·소수 3자리) · 잔액(BANK_NO_BALANCE)
--           · idem_key 중복(같은 키는 duplicate=true 로 기존 봉투 반환) 검사 후
--           발신자 통장 즉시 차감 + game_bank_ledger('send') 기록 + kind='transfer' 메시지 + game_global_transfers 생성
--      gemu_global_chat_claim_transfer(p_token, p_message_id)
--         → _gemu_assert_letters_enabled · 계정 정지 · SELECT ... FOR UPDATE 원자적 잠금
--           없음 TRANSFER_NOT_FOUND · 발신자 본인 SELF_CLAIM_NOT_ALLOWED · 이미 수령 ALREADY_CLAIMED(+수령자 닉네임)
--           정상 수령: claimed_by/claimed_at 갱신 + 수령자 통장 즉시 입금 + game_bank_ledger('receive')
--           + game_global_messages.meta 동기화 + 최신 메시지·수령 결과 반환
--  · _gemu_global_message_json / gemu_teacher_global_chat_messages 확장:
--      kind='transfer' 메시지에 항상 최신 상태의 transfer 객체(amount·amount_silver·memo·claimed_by·claimed_nickname·claimed_at) 포함
--      (기존 반환 키 전부 유지)
--  · 기존 96·98·100 의 1:1 채팅·송금 카드·교사 read_at 미변경·개발자 토글 규칙은 그대로. 재실행 안전.
BEGIN;
SELECT pg_advisory_xact_lock(691210,1);

/* ---------- 0. 선행 확인 ---------- */
DO $$ BEGIN
  IF to_regclass('public.game_global_messages') IS NULL OR to_regclass('public.game_bank_accounts') IS NULL
     OR to_regclass('public.game_bank_ledger') IS NULL THEN
    RAISE EXCEPTION '96·100번 알림·전체 채팅 SQL 먼저 실행 (game_global_messages / 은행 표 없음)';
  END IF;
  IF to_regprocedure('public._gemu_bank_user(text)') IS NULL
     OR to_regprocedure('public._gemu_bank_settle(uuid,date)') IS NULL
     OR to_regprocedure('public._gemu_bank_snapshot(uuid)') IS NULL
     OR to_regprocedure('public._gemu_letters_enabled()') IS NULL
     OR to_regprocedure('public._gemu_assert_letters_enabled()') IS NULL
     OR to_regprocedure('public._penalty_assert_account_active(uuid)') IS NULL THEN
    RAISE EXCEPTION '96·100·74·84번 SQL 먼저 실행 (헬퍼 함수 없음)';
  END IF;
  IF to_regprocedure('public._gemu_global_message_json(public.game_global_messages,uuid)') IS NULL
     OR to_regprocedure('public._gemu_chat_profile(uuid)') IS NULL THEN
    RAISE EXCEPTION '100번 전체 채팅 SQL 먼저 실행 (_gemu_global_message_json / _gemu_chat_profile 없음)';
  END IF;
END $$;

/* ---------- 1. game_global_messages.kind CHECK 에 'transfer' 추가 (기존 값·데이터 무손실) ---------- */
DO $$
DECLARE c record;
BEGIN
  FOR c IN
    SELECT conname FROM pg_constraint
     WHERE conrelid = 'public.game_global_messages'::regclass AND contype = 'c'
       AND pg_get_constraintdef(oid) ILIKE '%kind%'
  LOOP
    EXECUTE format('ALTER TABLE public.game_global_messages DROP CONSTRAINT %I', c.conname);
  END LOOP;
  ALTER TABLE public.game_global_messages
    ADD CONSTRAINT game_global_messages_kind_check CHECK (kind IN ('message','emoticon','system','transfer'));
END $$;

/* ---------- 2. 선착순 송금 봉투 표 ---------- */
CREATE TABLE IF NOT EXISTS public.game_global_transfers (
  message_id bigint PRIMARY KEY REFERENCES public.game_global_messages(id) ON DELETE CASCADE,
  sender_id uuid NOT NULL REFERENCES public.game_profiles(id),
  amount bigint NOT NULL CHECK (amount BETWEEN 1 AND 2147483647999),
  memo text NOT NULL DEFAULT '' CHECK (char_length(memo) <= 200),
  idem_key text UNIQUE CHECK (idem_key IS NULL OR char_length(idem_key) BETWEEN 1 AND 100),
  claimed_by uuid NULL REFERENCES public.game_profiles(id),
  claimed_at timestamptz NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT game_global_transfers_not_self CHECK (claimed_by IS NULL OR claimed_by <> sender_id),
  CONSTRAINT game_global_transfers_claim_pair CHECK ((claimed_by IS NULL) = (claimed_at IS NULL))
);
CREATE INDEX IF NOT EXISTS game_global_transfers_sender_idx
  ON public.game_global_transfers(sender_id, created_at DESC);
ALTER TABLE public.game_global_transfers ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.game_global_transfers FROM PUBLIC, anon, authenticated;

/* ---------- 3. transfer 객체 헬퍼 — 항상 최신 수령 상태 ---------- */
CREATE OR REPLACE FUNCTION public._gemu_global_transfer_json(p_message_id bigint)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public AS $$
  SELECT jsonb_build_object(
    'message_id', t.message_id,
    'sender_id', t.sender_id,
    'sender_nickname', (SELECT p.nickname FROM public.game_profiles p WHERE p.id = t.sender_id),
    'amount', (t.amount / 1000.0)::numeric(24,3)::text,
    'amount_silver', t.amount::text,
    'memo', t.memo,
    'claimed_by', t.claimed_by,
    'claimed_nickname', CASE WHEN t.claimed_by IS NOT NULL
                             THEN (SELECT p.nickname FROM public.game_profiles p WHERE p.id = t.claimed_by)
                             ELSE NULL END,
    'claimed_at', t.claimed_at,
    'created_at', t.created_at
  )
  FROM public.game_global_transfers t
  WHERE t.message_id = p_message_id;
$$;
REVOKE ALL ON FUNCTION public._gemu_global_transfer_json(bigint) FROM PUBLIC, anon, authenticated;

/* ---------- 4. 전체 채팅 메시지 직렬화 확장 — 기존 키 전부 유지 + transfer 객체 ---------- */
CREATE OR REPLACE FUNCTION public._gemu_global_message_json(p_row public.game_global_messages, p_uid uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public AS $$
  SELECT jsonb_build_object(
    'id', p_row.id,
    'sender_id', p_row.sender_id,
    'sender_nickname', (SELECT nickname FROM public.game_profiles WHERE id = p_row.sender_id),
    'sender_profile', public._gemu_chat_profile(p_row.sender_id),
    'kind', p_row.kind,
    'body', p_row.body,
    'meta', p_row.meta,
    'created_at', p_row.created_at,
    'is_mine', (p_uid IS NOT NULL AND p_row.sender_id = p_uid),
    'transfer', CASE WHEN p_row.kind = 'transfer'
                     THEN public._gemu_global_transfer_json(p_row.id)
                     ELSE NULL END
  );
$$;
REVOKE ALL ON FUNCTION public._gemu_global_message_json(public.game_global_messages, uuid) FROM PUBLIC, anon, authenticated;

/* ---------- 5. 전체 채팅 선착순 송금 봉투 보내기 (에스크로 즉시 차감) ---------- */
CREATE OR REPLACE FUNCTION public.gemu_global_chat_send_transfer(
  p_token text, p_amount numeric, p_memo text DEFAULT '', p_idem_key text DEFAULT NULL
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE
  u uuid := public._gemu_bank_user(p_token);
  v_memo text := left(btrim(coalesce(p_memo, '')), 200);
  v_idem text := nullif(btrim(coalesce(p_idem_key, '')), '');
  v_silver bigint;
  amt numeric(24,3);
  v_day date;
  v_balance numeric(24,3);
  v_after numeric(24,3);
  v_req uuid;
  v_meta jsonb;
  v_msg public.game_global_messages%ROWTYPE;
  v_old public.game_global_transfers%ROWTYPE;
  v_old_msg public.game_global_messages%ROWTYPE;
  v_snap jsonb;
BEGIN
  PERFORM public._gemu_assert_letters_enabled();
  PERFORM public._penalty_assert_account_active(u);

  IF p_amount IS NULL OR p_amount <= 0 OR p_amount <> round(p_amount, 3) THEN
    RAISE EXCEPTION 'LETTER_BAD_AMOUNT';
  END IF;
  v_silver := round(p_amount * 1000)::bigint;
  IF v_silver < 1 OR v_silver > 2147483647999 THEN RAISE EXCEPTION 'LETTER_BAD_AMOUNT'; END IF;

  IF v_idem IS NULL THEN v_idem := gen_random_uuid()::text; END IF;
  IF char_length(v_idem) > 100 THEN RAISE EXCEPTION 'LETTER_BAD_REQUEST'; END IF;

  -- 같은 요청 키(idem_key)로 이미 봉투가 만들어졌으면 중복 차감 없이 그 카드를 돌려준다.
  SELECT * INTO v_old FROM public.game_global_transfers t WHERE t.idem_key = v_idem;
  IF FOUND THEN
    IF v_old.sender_id <> u THEN RAISE EXCEPTION 'LETTER_BAD_REQUEST'; END IF;
    SELECT * INTO v_old_msg FROM public.game_global_messages m WHERE m.id = v_old.message_id;
    RETURN jsonb_build_object('ok', true, 'duplicate', true,
      'message', public._gemu_global_message_json(v_old_msg, u),
      'transfer', public._gemu_global_transfer_json(v_old.message_id));
  END IF;

  PERFORM pg_advisory_xact_lock(691210,1);
  PERFORM p.id FROM public.game_profiles p WHERE p.id = u FOR UPDATE;

  v_day := (clock_timestamp() AT TIME ZONE 'Asia/Seoul')::date;
  amt := (v_silver / 1000.0)::numeric(24,3);
  PERFORM public._gemu_bank_settle(u, v_day);
  SELECT a.balance INTO v_balance FROM public.game_bank_accounts a WHERE a.profile_id = u FOR UPDATE;
  IF v_balance IS NULL THEN RAISE EXCEPTION 'BANK_NO_BALANCE'; END IF;
  IF v_balance < amt THEN RAISE EXCEPTION 'BANK_NO_BALANCE'; END IF;
  v_after := v_balance - amt;

  UPDATE public.game_bank_accounts SET balance = v_after WHERE profile_id = u;
  v_req := md5(u::text || ':' || v_idem)::uuid;
  INSERT INTO public.game_bank_ledger(profile_id, kind, amount, balance_after, counterparty, request_id)
  VALUES (u, 'send', -amt, v_after, '전체 채팅 선착순 송금', v_req);

  v_meta := jsonb_build_object(
    'amount_silver', v_silver::text,
    'amount', amt::text,
    'memo', v_memo,
    'lucky', true,
    'idem_key', v_idem,
    'balance_after', v_after::text
  );
  INSERT INTO public.game_global_messages(sender_id, kind, body, meta)
  VALUES (u, 'transfer', coalesce(nullif(v_memo, ''), '선착순 송금 봉투'), v_meta)
  RETURNING * INTO v_msg;

  INSERT INTO public.game_global_transfers(message_id, sender_id, amount, memo, idem_key)
  VALUES (v_msg.id, u, v_silver, v_memo, v_idem);

  v_snap := public._gemu_bank_snapshot(u);
  RETURN jsonb_build_object('ok', true, 'duplicate', false,
    'message', public._gemu_global_message_json(v_msg, u),
    'transfer', public._gemu_global_transfer_json(v_msg.id),
    'bank', v_snap);
END $$;
REVOKE ALL ON FUNCTION public.gemu_global_chat_send_transfer(text, numeric, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.gemu_global_chat_send_transfer(text, numeric, text, text) TO anon, authenticated;

/* ---------- 6. 전체 채팅 선착순 송금 봉투 받기 (FOR UPDATE 원자적 1명 수령) ---------- */
CREATE OR REPLACE FUNCTION public.gemu_global_chat_claim_transfer(p_token text, p_message_id bigint)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE
  u uuid := public._gemu_bank_user(p_token);
  t public.game_global_transfers%ROWTYPE;
  amt numeric(24,3);
  v_day date;
  v_claimed_at timestamptz := now();
  v_balance numeric(24,3);
  v_sender_nick text;
  v_claim_nick text;
  v_msg public.game_global_messages%ROWTYPE;
  v_snap jsonb;
BEGIN
  PERFORM public._gemu_assert_letters_enabled();
  PERFORM public._penalty_assert_account_active(u);

  IF p_message_id IS NULL THEN RAISE EXCEPTION 'TRANSFER_NOT_FOUND'; END IF;

  -- 같은 봉투를 동시에 여러 명이 눌러도 한 명만 수령하도록 행 잠금
  SELECT * INTO t FROM public.game_global_transfers g WHERE g.message_id = p_message_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'TRANSFER_NOT_FOUND'; END IF;

  IF t.sender_id = u THEN RAISE EXCEPTION 'SELF_CLAIM_NOT_ALLOWED'; END IF;

  IF t.claimed_by IS NOT NULL THEN
    RETURN jsonb_build_object('ok', false, 'code', 'ALREADY_CLAIMED', 'message', 'ALREADY_CLAIMED',
      'claimed_by', t.claimed_by,
      'claimed_nickname', (SELECT p.nickname FROM public.game_profiles p WHERE p.id = t.claimed_by),
      'claimed_at', t.claimed_at,
      'transfer', public._gemu_global_transfer_json(p_message_id));
  END IF;

  PERFORM pg_advisory_xact_lock(691210,1);
  PERFORM p.id FROM public.game_profiles p WHERE p.id = u FOR UPDATE;

  v_day := (clock_timestamp() AT TIME ZONE 'Asia/Seoul')::date;
  amt := (t.amount / 1000.0)::numeric(24,3);
  PERFORM public._gemu_bank_settle(u, v_day);
  SELECT a.balance INTO v_balance FROM public.game_bank_accounts a WHERE a.profile_id = u FOR UPDATE;
  IF v_balance IS NULL THEN
    INSERT INTO public.game_bank_accounts(profile_id, balance) VALUES (u, 0) ON CONFLICT (profile_id) DO NOTHING;
    SELECT a.balance INTO v_balance FROM public.game_bank_accounts a WHERE a.profile_id = u FOR UPDATE;
  END IF;
  v_balance := v_balance + amt;
  UPDATE public.game_bank_accounts SET balance = v_balance WHERE profile_id = u;

  SELECT p.nickname INTO v_sender_nick FROM public.game_profiles p WHERE p.id = t.sender_id;
  INSERT INTO public.game_bank_ledger(profile_id, kind, amount, balance_after, counterparty)
  VALUES (u, 'receive', amt, v_balance, coalesce(v_sender_nick, '전체 채팅 선착순 송금') || ' (선착순 봉투)');

  SELECT p.nickname INTO v_claim_nick FROM public.game_profiles p WHERE p.id = u;
  UPDATE public.game_global_transfers
     SET claimed_by = u, claimed_at = v_claimed_at
   WHERE message_id = p_message_id;

  UPDATE public.game_global_messages
     SET meta = coalesce(meta, '{}'::jsonb) || jsonb_build_object(
           'claimed_by', u, 'claimed_nickname', v_claim_nick, 'claimed_at', v_claimed_at, 'claimed', true)
   WHERE id = p_message_id
  RETURNING * INTO v_msg;

  v_snap := public._gemu_bank_snapshot(u);
  RETURN jsonb_build_object('ok', true, 'claimed', true,
    'message_id', p_message_id,
    'claimed_by', u, 'claimed_nickname', v_claim_nick, 'claimed_at', v_claimed_at,
    'amount', amt::text, 'amount_silver', t.amount::text, 'memo', t.memo,
    'message', public._gemu_global_message_json(v_msg, u),
    'transfer', public._gemu_global_transfer_json(p_message_id),
    'bank', v_snap);
END $$;
REVOKE ALL ON FUNCTION public.gemu_global_chat_claim_transfer(text, bigint) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.gemu_global_chat_claim_transfer(text, bigint) TO anon, authenticated;

/* ---------- 7. 교사/개발자 전용 전체 채팅 관전 — 기존 키 전부 유지 + transfer 객체 (읽기 전용) ---------- */
CREATE OR REPLACE FUNCTION public.gemu_teacher_global_chat_messages(p_code text, p_limit integer DEFAULT 200)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE
  lim integer := greatest(1, least(coalesce(p_limit, 200), 500));
  v_total bigint := 0;
  v_messages jsonb := '[]'::jsonb;
BEGIN
  IF public._gemu_teacher_code_ok(p_code) IS NOT TRUE THEN
    RETURN jsonb_build_object('ok', false, 'message', '교사 코드가 맞지 않습니다.');
  END IF;

  SELECT count(*) INTO v_total FROM public.game_global_messages;

  WITH m AS (
    SELECT g.*
      FROM public.game_global_messages g
     ORDER BY g.created_at DESC, g.id DESC
     LIMIT lim
  )
  SELECT coalesce(jsonb_agg(jsonb_build_object(
      'id', m.id,
      'sender_id', m.sender_id,
      'sender_nickname', p.nickname,
      'sender_profile', public._gemu_chat_profile(m.sender_id),
      'receiver_id', NULL,
      'receiver_nickname', '전체',
      'kind', m.kind,
      'body', m.body,
      'meta', m.meta,
      'transfer', CASE WHEN m.kind = 'transfer' THEN public._gemu_global_transfer_json(m.id) ELSE NULL END,
      'created_at', m.created_at,
      'read_at', NULL
    ) ORDER BY m.created_at ASC, m.id ASC), '[]'::jsonb)
    INTO v_messages
    FROM m
    JOIN public.game_profiles p ON p.id = m.sender_id;

  RETURN jsonb_build_object('ok', true, 'scope', 'global', 'messages', v_messages,
    'total', v_total, 'limit', lim, 'has_more', v_total > lim,
    'letters_enabled', public._gemu_letters_enabled());
END $$;
REVOKE ALL ON FUNCTION public.gemu_teacher_global_chat_messages(text, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.gemu_teacher_global_chat_messages(text, integer) TO anon, authenticated;

NOTIFY pgrst, 'reload schema';
COMMIT;
