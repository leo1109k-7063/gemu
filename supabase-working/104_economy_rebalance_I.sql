-- ============================================================
-- 104 / 경제 밸런스 재조정 — 대출 이자 1.2%/일 · 게임 보상 상향 · 상점 가격 소폭 인상
-- ------------------------------------------------------------
-- 실행 위치: Supabase Dashboard > SQL Editor (운영 idzbckhztsdnzablelaf)
-- 선행: 85_connect4_developer_only_I.sql · 97_landing3d_b747_a380_I.sql (이후 최신 상태)
-- 104번 이전 최신 번호: 103 (재확인 완료)
--
-- 이 파일이 하는 일
--  1) 은행 대출 이자 0.5%/일(5,000 ppm) → 1.2%/일(12,000 ppm)
--     · game_bank_rate_history 에 2026-12-24 행(loan_ppm 12000, deposit_ppm 1000 유지)을 넣는다.
--     · 예금 이자 0.1%/일(1,000 ppm), 대출 한도 1,000코인은 그대로.
--  2) 게임류 보상 인상 (DB RPC)
--     · 클래식 9종: 쉬움 3→6 / 보통·혼자 5→10 / 어려움·혼자어려움 7→15 (XP 동일),
--                   2인 대전 4→2 (자가승리 파밍 익스플로이트 재발 방지, XP는 코인과 동일 2),
--                   패·무 0코인·1XP 유지. 사목(connect4) 개발자 전용 제한(85)은 그대로 유지.
--     · PONG 1972: 승리 5→10 (XP 1 유지), 20랠리 2→4
--     · 팩맨: 1분 생존 2→4, 스테이지 클리어 5→10 (XP 0 유지)
--     · 고누: 3/5/7→6/10/15
--     · 오목·루미큐브: 승리 코인 5→10 (XP 유지) — award_game_win, 온라인 오목 서버 판정
--     · 비행기 착륙 3D: 성공 문턱 60→50점, 난이도 0/1/2 기본 3/5/8→6/10/16,
--                       80점+ +2·95점+ +5 유지, 실패 XP 1→2, 일일 코인 상한 300 유지
--  3) 상점 가격 소폭 인상 (약 +15~20%, 5·10단위)
--     · 아바타 꾸미기: 활성 유료 137종만 price + max(5, round(price*0.18/5)*5) (5코인 단위)
--                      가격 0인 무료·개발자/테스터 전용 아이템은 0코인 유지
--     · 포커 카드 스킨: 10→12, 12→15, 15→18
--     · 체스 스킨: 10→12, 15→18
--     · 항공기: B737 40→50, A320neo 50→60, B787-9 80→95, B777-300ER 120→145,
--               B747-8 180→215, A380-800 220→260 (A220 0 유지)
--     · 무르기 도구(undo5): 20→25
--     · 모든 변경 전/후 가격을 game_shop_price_log 에 기록
--  · 재실행 안전: 함수는 CREATE OR REPLACE, 가격 변경은 game_economy_rebalance_104 표로 1회만.
--  · 범위 밖(변경 없음): 대출 한도 1,000, 예금 이자 0.1%/일, 그린 센터 확률·최대 참가비,
--    도박 근절 서명 50코인, ACX 배당·수수료, 교사 지급 상한, ㅊㅁㄱ 계정 잔액.
-- ============================================================
BEGIN;

/* ---------- 1. 은행 대출 이자율 1.2%/일 ---------- */
INSERT INTO public.game_bank_rate_history(effective_on, deposit_ppm, loan_ppm)
VALUES ('2026-12-24'::date, 1000, 12000)
ON CONFLICT (effective_on) DO UPDATE
SET deposit_ppm = EXCLUDED.deposit_ppm,
    loan_ppm = EXCLUDED.loan_ppm;

/* ---------- 2. 클래식 9종 보상 ---------- */
ALTER TABLE public.classic_game_reward_claims DROP CONSTRAINT IF EXISTS classic_game_reward_claims_coins_awarded_check;
ALTER TABLE public.classic_game_reward_claims ADD CONSTRAINT classic_game_reward_claims_coins_awarded_check CHECK (coins_awarded BETWEEN 0 AND 15);
ALTER TABLE public.classic_game_reward_claims DROP CONSTRAINT IF EXISTS classic_game_reward_claims_xp_awarded_check;
ALTER TABLE public.classic_game_reward_claims ADD CONSTRAINT classic_game_reward_claims_xp_awarded_check CHECK (xp_awarded BETWEEN 0 AND 15);

create or replace function public.claim_classic_game_reward(
  p_nickname text,
  p_game text,
  p_mode text,
  p_outcome text,
  p_match_id text
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_profile public.game_profiles%rowtype;
  v_coins integer := 0;
  v_xp integer := 0;
  v_claim bigint;
  v_reason text;
  v_game_label text;
  v_mode_label text;
  v_frozen_reason text;
begin
  if p_game not in ('solitaire', 'freecell', 'onecard', 'blackjack',
                    'othello', 'connect4', 'checkers', 'yutnori', 'battleship') then
    return jsonb_build_object('ok', false, 'message', '지원하지 않는 게임입니다.');
  end if;

  if p_mode not in ('ai_easy', 'ai_medium', 'ai_hard', 'local', 'solo', 'solo_hard') then
    return jsonb_build_object('ok', false, 'message', '게임 모드가 올바르지 않습니다.');
  end if;

  if p_outcome not in ('win', 'lose', 'draw') then
    return jsonb_build_object('ok', false, 'message', '승패 값이 올바르지 않습니다.');
  end if;

  if p_match_id is null or length(p_match_id) < 8 or length(p_match_id) > 100 then
    return jsonb_build_object('ok', false, 'message', '판 식별값이 올바르지 않습니다.');
  end if;

  -- 104: 승리 보상 상향 (쉬움 6 / 2인 대전 2 / 보통·혼자 10 / 어려움·혼자어려움 15, XP 동일) / 패배·무승부: XP 1
  if p_outcome = 'win' then
    v_coins := case p_mode
      when 'ai_easy' then 6
      when 'local' then 2
      when 'ai_medium' then 10
      when 'solo' then 10
      when 'ai_hard' then 15
      when 'solo_hard' then 15
    end;
    v_xp := v_coins;
  else
    v_coins := 0;
    v_xp := 1;
  end if;

  v_game_label := case p_game
    when 'solitaire' then '클론다이크 솔리테어'
    when 'freecell' then '프리셀'
    when 'onecard' then '원카드'
    when 'blackjack' then '블랙잭'
    when 'othello' then '오델로'
    when 'connect4' then '사목'
    when 'checkers' then '체커'
    when 'yutnori' then '윷놀이'
    when 'battleship' then '배틀쉽'
  end;

  v_mode_label := case p_mode
    when 'ai_easy' then '쉬움 AI'
    when 'ai_medium' then '보통 AI'
    when 'ai_hard' then '어려움 AI'
    when 'local' then '2인 대전'
    when 'solo' then '혼자 도전'
    when 'solo_hard' then '혼자 도전(어려움)'
  end;

  select * into v_profile
    from public.game_profiles
   where lower(nickname) = lower(btrim(coalesce(p_nickname, '')))
   for update;

  if not found then
    return jsonb_build_object('ok', false, 'message', '게임 계정을 찾을 수 없습니다.');
  end if;

  -- 85-1) 정지 계정(84번 페널티 account_frozen = true)은 클래식 게임 보상을 받지 못한다.
  v_frozen_reason := public._penalty_account_frozen_reason(v_profile.id);
  if v_frozen_reason is not null then
    return jsonb_build_object(
      'ok', false,
      'account_frozen', true,
      'message', '계정이 정지되어 클래식 게임 보상을 받을 수 없습니다. (' || v_frozen_reason || ')'
    );
  end if;

  -- 85-2) 사목(connect4)은 임시로 개발자만 보상을 받을 수 있다.
  if p_game = 'connect4' and coalesce(v_profile.is_developer, false) is not true then
    return jsonb_build_object(
      'ok', false,
      'developer_only', true,
      'message', '일시적으로 개발자만 이용할 수 있는 게임이에요.'
    );
  end if;

  insert into public.classic_game_reward_claims(
    profile_id, game_name, mode, outcome, match_id, coins_awarded, xp_awarded
  ) values (
    v_profile.id, p_game, p_mode, p_outcome, p_match_id, v_coins, v_xp
  )
  on conflict (profile_id, game_name, match_id) do nothing
  returning id into v_claim;

  if v_claim is null then
    return jsonb_build_object(
      'ok', true, 'duplicate', true,
      'coins', v_profile.coins, 'xp', v_profile.xp,
      'granted_coins', 0, 'granted_xp', 0
    );
  end if;

  update public.game_profiles
     set coins = coins + v_coins,
         xp = xp + v_xp,
         updated_at = now()
   where id = v_profile.id
   returning * into v_profile;

  if v_coins > 0 then
    v_reason := v_game_label || ' 승리 (' || v_mode_label || ')';
    insert into public.coin_transactions(profile_id, amount, reason)
    values (v_profile.id, v_coins, v_reason);
  end if;

  return jsonb_build_object(
    'ok', true, 'duplicate', false,
    'coins', v_profile.coins, 'xp', v_profile.xp,
    'granted_coins', v_coins, 'granted_xp', v_xp
  );
end;
$$;



revoke all on function public.claim_classic_game_reward(text, text, text, text, text)
  from public, anon, authenticated;
grant execute on function public.claim_classic_game_reward(text, text, text, text, text)
  to anon, authenticated;

/* ---------- 3. PONG 1972 · 팩맨 보상 ---------- */

create or replace function public.claim_arcade_game_reward(
  p_nickname text,
  p_game text,
  p_reward_type text,
  p_match_id text
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  v_profile public.game_profiles%rowtype;
  v_coins integer := 0;
  v_xp integer := 0;
  v_claim_id bigint;
  v_reason text;
begin
  if p_game not in ('pong', 'pacman') then
    return jsonb_build_object('ok', false, 'message', '지원하지 않는 게임입니다.');
  end if;
  if p_match_id is null or length(p_match_id) < 8 or length(p_match_id) > 100 then
    return jsonb_build_object('ok', false, 'message', '게임 판 정보가 올바르지 않습니다.');
  end if;

  if p_game = 'pong' and p_reward_type = 'rally20' then
    v_coins := 4;
    v_reason := 'PONG 1972 20랠리 보상';
  elsif p_game = 'pong' and p_reward_type = 'win' then
    v_coins := 10; v_xp := 1;
    v_reason := 'PONG 1972 승리 보상';
  elsif p_game = 'pacman' and p_reward_type = 'survive60' then
    v_coins := 4;
    v_reason := '팩맨 1분 생존 보상';
  elsif p_game = 'pacman' and p_reward_type = 'win' then
    v_coins := 10; v_xp := 0;
    v_reason := '팩맨 스테이지 클리어 보상';
  else
    return jsonb_build_object('ok', false, 'message', '올바르지 않은 보상 종류입니다.');
  end if;

  select * into v_profile
  from public.game_profiles
  where lower(nickname) = lower(btrim(coalesce(p_nickname, '')))
  for update;

  if not found then
    return jsonb_build_object('ok', false, 'message', '게임 계정을 찾을 수 없습니다.');
  end if;

  insert into public.arcade_game_reward_claims(
    profile_id, game_name, reward_type, match_id, coins_awarded, xp_awarded
  ) values (
    v_profile.id, p_game, p_reward_type, p_match_id, v_coins, v_xp
  ) on conflict (profile_id, game_name, reward_type, match_id) do nothing
  returning id into v_claim_id;

  if v_claim_id is null then
    return jsonb_build_object('ok', true, 'duplicate', true,
      'coins', v_profile.coins, 'xp', v_profile.xp,
      'granted_coins', 0, 'granted_xp', 0);
  end if;

  update public.game_profiles
  set coins = coins + v_coins,
      xp = xp + v_xp,
      updated_at = now()
  where id = v_profile.id
  returning * into v_profile;

  if v_coins > 0 then
    insert into public.coin_transactions(profile_id, amount, reason)
    values (v_profile.id, v_coins, v_reason);
  end if;

  return jsonb_build_object(
    'ok', true,
    'duplicate', false,
    'coins', v_profile.coins,
    'xp', v_profile.xp,
    'granted_coins', v_coins,
    'granted_xp', v_xp
  );
end;
$$;




revoke all on function public.claim_arcade_game_reward(text, text, text, text)
  from public, anon, authenticated;
grant execute on function public.claim_arcade_game_reward(text, text, text, text)
  to anon, authenticated;
NOTIFY pgrst,'reload schema';

/* ---------- 4. 고누 보상 ---------- */
ALTER TABLE public.gonu_reward_claims DROP CONSTRAINT IF EXISTS gonu_reward_claims_coins_awarded_check;
ALTER TABLE public.gonu_reward_claims ADD CONSTRAINT gonu_reward_claims_coins_awarded_check CHECK (coins_awarded IN (3, 5, 6, 7, 10, 15));

create or replace function public.claim_gonu_reward(
  p_nickname text,
  p_game_type text,
  p_difficulty text,
  p_match_id text
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_profile public.game_profiles%rowtype;
  v_award integer;
  v_claim bigint;
begin
  v_award := case p_difficulty
    when 'easy' then 6
    when 'medium' then 10
    when 'hard' then 15
    else null
  end;
  if v_award is null or p_game_type not in ('well', 'line', 'three') then
    return jsonb_build_object('ok', false, 'message', '고누 종류 또는 난이도가 올바르지 않습니다.');
  end if;
  if p_match_id is null or length(p_match_id) < 16 or length(p_match_id) > 100 then
    return jsonb_build_object('ok', false, 'message', '대국 식별값이 올바르지 않습니다.');
  end if;
  select * into v_profile from public.game_profiles
   where lower(nickname) = lower(btrim(coalesce(p_nickname,''))) for update;
  if not found then
    return jsonb_build_object('ok', false, 'message', '게임 계정을 찾을 수 없습니다.');
  end if;
  insert into public.gonu_reward_claims(profile_id, match_id, game_type, difficulty, coins_awarded)
  values(v_profile.id, p_match_id, p_game_type, p_difficulty, v_award)
  on conflict(profile_id, match_id) do nothing
  returning id into v_claim;
  if v_claim is null then
    return jsonb_build_object('ok', true, 'duplicate', true, 'coins', v_profile.coins, 'granted_coins', 0);
  end if;
  update public.game_profiles
     set coins=coins+v_award, updated_at=now()
   where id=v_profile.id returning * into v_profile;
  insert into public.coin_transactions(profile_id, amount, reason)
  values(v_profile.id, v_award, '고누 AI 승리 (' ||
    case p_game_type when 'well' then '우물고누' when 'line' then '줄고누' else '참고누' end ||
    ', ' || case p_difficulty when 'easy' then '쉬움' when 'medium' then '보통' else '어려움' end || ')');
  return jsonb_build_object('ok', true, 'duplicate', false, 'coins', v_profile.coins, 'granted_coins', v_award);
end;
$$;


revoke all on function public.claim_gonu_reward(text, text, text, text)
  from public, anon, authenticated;
grant execute on function public.claim_gonu_reward(text, text, text, text)
  to anon, authenticated;

/* ---------- 5. 오목 · 루미큐브 승리 보상 (award_game_win) ---------- */
-- 65번이 넣은 테스터 디버그 차단 가드(gemu_test_reward_blocked)를 그대로 유지한다.
ALTER TABLE public.game_win_rewards ALTER COLUMN coins_awarded SET DEFAULT 10;

create or replace function public.award_game_win(
  p_nickname text,
  p_game_name text,
  p_match_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  target public.game_profiles%rowtype;
begin
  IF public.gemu_test_reward_blocked(p_nickname,p_game_name) THEN RETURN jsonb_build_object('ok',false,'message','테스터 디버그 모드: 보상 없음'); END IF;
  if p_nickname is null
     or length(btrim(p_nickname)) = 0
     or p_game_name not in ('omok', 'rummikub')
     or p_match_id is null then
    return jsonb_build_object(
      'ok', false,
      'message', '보상 요청 정보가 올바르지 않습니다.'
    );
  end if;

  select *
    into target
  from public.game_profiles
  where lower(nickname) = lower(btrim(p_nickname))
  for update;

  if not found then
    return jsonb_build_object(
      'ok', false,
      'message', '계정을 찾을 수 없습니다.'
    );
  end if;

  -- 같은 판의 보상이 이미 기록되어 있으면 다시 지급하지 않음
  insert into public.game_win_rewards (
    profile_id, game_name, match_id
  )
  values (
    target.id, p_game_name, p_match_id
  )
  on conflict (profile_id, game_name, match_id) do nothing;

  if not found then
    return jsonb_build_object(
      'ok', false,
      'duplicate', true,
      'message', '이 게임의 보상은 이미 지급되었습니다.'
    );
  end if;

  update public.game_profiles
  set coins = coins + 10,
      xp = xp + 1,
      updated_at = now()
  where id = target.id
  returning * into target;

  insert into public.coin_transactions (
    profile_id, amount, reason
  )
  values (
    target.id, 10, '게임 승리'
  );

  return jsonb_build_object(
    'ok', true,
    'coins_awarded', 10,
    'xp_awarded', 1,
    'coins', target.coins,
    'xp', target.xp,
    'message', '승리 보상으로 코인 10개와 XP 1을 받았습니다!'
  );
end;
$$;



revoke all on function public.award_game_win(text, text, uuid)
  from public, anon, authenticated;
grant execute on function public.award_game_win(text, text, uuid)
  to anon, authenticated;

/* ---------- 6. 온라인 오목 승리 보상 (서버 판정) ---------- */

create or replace function public.omok_serial_move_20261209(
  p_token text,
  p_game_id uuid,
  p_row integer,
  p_col integer
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  g public.omok_online_games%rowtype;
  n bigint := public._omok_serial_user_20261209(p_token);
  v_name text;
  v_player integer;
  v_next integer;
  v_idx integer;
  v_board jsonb;
  v_dr integer;
  v_dc integer;
  v_side integer;
  v_step integer;
  v_r integer;
  v_c integer;
  v_total integer;
  v_empty integer;
  v_win boolean := false;
  v_profile_id uuid;
begin
  if p_row is null or p_col is null
     or p_row not between 0 and 14
     or p_col not between 0 and 14 then
    return jsonb_build_object(
      'ok', false, 'message', '잘못된 위치입니다.'
    );
  end if;

  select * into g
  from public.omok_online_games
  where id = p_game_id
  for update;

  if not found or g.status <> 'playing' then
    return jsonb_build_object(
      'ok', false, 'message', '진행 중인 대국이 없습니다.'
    );
  end if;

  if g.black_account_number = n then
    v_player := 1;
  elsif g.white_account_number = n then
    v_player := 2;
  else
    return jsonb_build_object(
      'ok', false, 'message', '대국 참가자가 아닙니다.'
    );
  end if;

  if g.turn <> v_player then
    return jsonb_build_object(
      'ok', false, 'message', '상대방 차례입니다.'
    );
  end if;

  v_idx := p_row * 15 + p_col;

  if coalesce(g.board ->> v_idx, '0') <> '0' then
    return jsonb_build_object(
      'ok', false, 'message', '이미 돌이 놓인 자리입니다.'
    );
  end if;

  v_board := jsonb_set(
    g.board,
    array[v_idx::text],
    to_jsonb(v_player),
    false
  );

  -- 가로, 세로, 두 대각선에서 양방향 연속 돌 확인
  for v_dr, v_dc in
    select * from (values
      (0, 1), (1, 0), (1, 1), (1, -1)
    ) d(dr, dc)
  loop
    v_total := 1;

    for v_side in -1..1 by 2 loop
      for v_step in 1..4 loop
        v_r := p_row + v_dr * v_step * v_side;
        v_c := p_col + v_dc * v_step * v_side;

        if v_r < 0 or v_r > 14
           or v_c < 0 or v_c > 14 then
          exit;
        end if;

        if (v_board ->> (v_r * 15 + v_c))::integer = v_player then
          v_total := v_total + 1;
        else
          exit;
        end if;
      end loop;
    end loop;

    if v_total >= 5 then
      v_win := true;
      exit;
    end if;
  end loop;

  if v_win then
    -- Lock both participants in serial order before existing reward trigger runs.
    PERFORM 1 FROM public.game_profiles WHERE account_number IN (g.black_account_number,g.white_account_number) ORDER BY account_number FOR UPDATE;
    SELECT id,nickname INTO v_profile_id,v_name FROM public.game_profiles WHERE account_number=n;
    IF v_profile_id IS NULL THEN RAISE EXCEPTION 'PROFILE_NOT_FOUND'; END IF;
    update public.omok_online_games
    set board = v_board,
        status = 'finished',
        winner_nickname = v_name,
        winner_account_number = n,
        updated_at = now()
    where id = p_game_id;

    -- 보상 기록과 게임 상태 변경은 같은 트랜잭션
    update public.game_profiles
    set coins = coins + 10,
        xp = xp + 1,
        updated_at = now()
    where id = v_profile_id;

    insert into public.coin_transactions (
      profile_id, amount, reason
    )
    values (
      v_profile_id, 10, '게임 승리'
    );

    SELECT * INTO g FROM public.omok_online_games WHERE id=p_game_id;
    RETURN public._omok_serial_view_20261209(g,n);
  end if;

  select count(*) into v_empty
  from jsonb_array_elements_text(v_board) x(value)
  where x.value = '0';

  if v_empty = 0 then
    update public.omok_online_games
    set board = v_board,
        status = 'draw',
        updated_at = now()
    where id = p_game_id;

    SELECT * INTO g FROM public.omok_online_games WHERE id=p_game_id;
    RETURN public._omok_serial_view_20261209(g,n);
  end if;

  v_next := case when v_player = 1 then 2 else 1 end;

  update public.omok_online_games
  set board = v_board,
      turn = v_next,
      updated_at = now()
  where id = p_game_id;

  SELECT * INTO g FROM public.omok_online_games WHERE id=p_game_id;
  RETURN public._omok_serial_view_20261209(g,n);
end;
$$;



/* legacy omok_online_move (22번 원문 · 60번에서 권한 회수됨) — 금액만 10코인으로 맞춤 */
create or replace function public.omok_online_move(
  p_nickname text,
  p_game_id uuid,
  p_row integer,
  p_col integer
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  g public.omok_online_games%rowtype;
  v_name text := btrim(coalesce(p_nickname, ''));
  v_player integer;
  v_next integer;
  v_idx integer;
  v_board jsonb;
  v_dr integer;
  v_dc integer;
  v_side integer;
  v_step integer;
  v_r integer;
  v_c integer;
  v_total integer;
  v_empty integer;
  v_win boolean := false;
  v_profile_id uuid;
begin
  if p_row is null or p_col is null
     or p_row not between 0 and 14
     or p_col not between 0 and 14 then
    return jsonb_build_object(
      'ok', false, 'message', '잘못된 위치입니다.'
    );
  end if;

  select * into g
  from public.omok_online_games
  where id = p_game_id
  for update;

  if not found or g.status <> 'playing' then
    return jsonb_build_object(
      'ok', false, 'message', '진행 중인 대국이 없습니다.'
    );
  end if;

  if lower(g.black_nickname) = lower(v_name) then
    v_player := 1;
  elsif lower(g.white_nickname) = lower(v_name) then
    v_player := 2;
  else
    return jsonb_build_object(
      'ok', false, 'message', '대국 참가자가 아닙니다.'
    );
  end if;

  if g.turn <> v_player then
    return jsonb_build_object(
      'ok', false, 'message', '상대방 차례입니다.'
    );
  end if;

  v_idx := p_row * 15 + p_col;

  if coalesce(g.board ->> v_idx, '0') <> '0' then
    return jsonb_build_object(
      'ok', false, 'message', '이미 돌이 놓인 자리입니다.'
    );
  end if;

  v_board := jsonb_set(
    g.board,
    array[v_idx::text],
    to_jsonb(v_player),
    false
  );

  -- 가로, 세로, 두 대각선에서 양방향 연속 돌 확인
  for v_dr, v_dc in
    select * from (values
      (0, 1), (1, 0), (1, 1), (1, -1)
    ) d(dr, dc)
  loop
    v_total := 1;

    for v_side in -1..1 by 2 loop
      for v_step in 1..4 loop
        v_r := p_row + v_dr * v_step * v_side;
        v_c := p_col + v_dc * v_step * v_side;

        if v_r < 0 or v_r > 14
           or v_c < 0 or v_c > 14 then
          exit;
        end if;

        if (v_board ->> (v_r * 15 + v_c))::integer = v_player then
          v_total := v_total + 1;
        else
          exit;
        end if;
      end loop;
    end loop;

    if v_total >= 5 then
      v_win := true;
      exit;
    end if;
  end loop;

  if v_win then
    update public.omok_online_games
    set board = v_board,
        status = 'finished',
        winner_nickname = v_name,
        updated_at = now()
    where id = p_game_id;

    -- 보상 기록과 게임 상태 변경은 같은 트랜잭션
    select id into v_profile_id
    from public.game_profiles
    where lower(nickname) = lower(v_name)
    for update;

    if v_profile_id is null then
      raise exception 'PROFILE_NOT_FOUND';
    end if;

    update public.game_profiles
    set coins = coins + 10,
        xp = xp + 1,
        updated_at = now()
    where id = v_profile_id;

    insert into public.coin_transactions (
      profile_id, amount, reason
    )
    values (
      v_profile_id, 10, '게임 승리'
    );

    return jsonb_build_object(
      'ok', true,
      'status', 'finished',
      'winner_nickname', v_name,
      'board', v_board,
      'turn', v_player,
      'coins_awarded', 10,
      'xp_awarded', 1
    );
  end if;

  select count(*) into v_empty
  from jsonb_array_elements_text(v_board) x(value)
  where x.value = '0';

  if v_empty = 0 then
    update public.omok_online_games
    set board = v_board,
        status = 'draw',
        updated_at = now()
    where id = p_game_id;

    return jsonb_build_object(
      'ok', true, 'status', 'draw',
      'board', v_board, 'turn', v_player
    );
  end if;

  v_next := case when v_player = 1 then 2 else 1 end;

  update public.omok_online_games
  set board = v_board,
      turn = v_next,
      updated_at = now()
  where id = p_game_id;

  return jsonb_build_object(
    'ok', true,
    'status', 'playing',
    'board', v_board,
    'turn', v_next
  );
end;
$$;



/* ---------- 7. 비행기 착륙 3D 보상 ---------- */

create or replace function public.claim_landing3d_reward(
  p_nickname text,
  p_score integer,
  p_difficulty integer,
  p_aircraft_id text,
  p_airport text,
  p_runway text,
  p_outcome text,
  p_match_id text,
  p_gate text default null
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_profile public.game_profiles%rowtype;
  v_claim bigint;
  v_coins integer := 0;
  v_xp integer := 0;
  v_day_coins integer := 0;
  v_base integer;
  v_xp_base integer;
  v_landed boolean;
  v_owned boolean;
begin
  if p_score is null or p_score < 0 or p_score > 100 then
    return jsonb_build_object('ok', false, 'message', '점수는 0~100이어야 합니다.');
  end if;
  if p_difficulty is null or p_difficulty < 0 or p_difficulty > 2 then
    return jsonb_build_object('ok', false, 'message', '난이도 값이 올바르지 않습니다.');
  end if;
  if p_match_id is null or length(p_match_id) < 16 or length(p_match_id) > 100 then
    return jsonb_build_object('ok', false, 'message', '경기 식별값이 올바르지 않습니다.');
  end if;
  if p_outcome not in ('landed', 'crash', 'rto', 'abort') then
    return jsonb_build_object('ok', false, 'message', '결과 값이 올바르지 않습니다.');
  end if;

  select * into v_profile
  from public.game_profiles
  where lower(nickname) = lower(btrim(coalesce(p_nickname, '')))
  for update;
  if not found then
    return jsonb_build_object('ok', false, 'message', '게임 계정을 찾을 수 없습니다.');
  end if;

  select exists (
    select 1 from public.game_aircraft_catalog c
    where c.id = coalesce(nullif(p_aircraft_id, ''), 'a220')
      and c.active = true
      and (c.is_default or exists (
        select 1 from public.game_aircraft_purchases p
        where p.profile_id = v_profile.id and p.aircraft_id = c.id
      ))
  ) into v_owned;
  if not v_owned then
    return jsonb_build_object('ok', false, 'message', '보유하지 않은 기체입니다.');
  end if;

  v_landed := (p_outcome = 'landed');
  v_base := case p_difficulty when 0 then 6 when 1 then 10 else 16 end;
  v_xp_base := case p_difficulty when 0 then 2 when 1 then 4 else 6 end;

  if v_landed then
    if p_score >= 50 then
      v_coins := v_base + (case when p_score >= 95 then 5 when p_score >= 80 then 2 else 0 end);
      v_xp := v_xp_base + (case when p_score >= 90 then 1 else 0 end);
    else
      v_coins := 0;
      v_xp := v_xp_base;
    end if;
  else
    v_coins := 0;
    v_xp := 2;
  end if;
  v_xp := least(7, greatest(1, v_xp));

  insert into public.landing3d_reward_claims
    (profile_id, match_id, airport, runway, aircraft_id, difficulty, score, outcome, gate, coins_awarded, xp_awarded)
  values
    (v_profile.id, p_match_id, coalesce(p_airport, ''), coalesce(p_runway, ''),
     coalesce(nullif(p_aircraft_id, ''), 'a220'), p_difficulty, p_score, p_outcome, p_gate, v_coins, v_xp)
  on conflict (profile_id, match_id) do nothing
  returning id into v_claim;

  if v_claim is null then
    return jsonb_build_object('ok', true, 'duplicate', true,
      'coins', v_profile.coins, 'xp', v_profile.xp,
      'granted_coins', 0, 'granted_xp', 0);
  end if;

  -- 하루 코인 상한 300 (XP는 계속 지급)
  select coalesce(sum(coins_awarded), 0) into v_day_coins
  from public.landing3d_reward_claims
  where profile_id = v_profile.id
    and created_at >= date_trunc('day', now())
    and id <> v_claim;
  if v_day_coins + v_coins > 300 then
    v_coins := greatest(0, 300 - v_day_coins);
    update public.landing3d_reward_claims
    set coins_awarded = v_coins
    where id = v_claim;
  end if;

  update public.game_profiles
  set coins = coins + v_coins, xp = xp + v_xp, updated_at = now()
  where id = v_profile.id
  returning * into v_profile;

  if v_coins > 0 then
    insert into public.coin_transactions (profile_id, amount, reason)
    values (v_profile.id, v_coins,
      '비행기 3D 착륙 · ' || coalesce(p_airport, '') || ' ' || coalesce(p_runway, '') ||
      ' · 난이도 ' || p_difficulty || ' · ' || p_score || '점');
  end if;

  return jsonb_build_object('ok', true, 'duplicate', false,
    'coins', v_profile.coins, 'xp', v_profile.xp,
    'granted_coins', v_coins, 'granted_xp', v_xp,
    'daily_coins', v_day_coins + v_coins);
end;
$$;


revoke all on function public.claim_landing3d_reward(text, integer, integer, text, text, text, text, text, text)
  from public, anon, authenticated;
grant execute on function public.claim_landing3d_reward(text, integer, integer, text, text, text, text, text, text)
  to anon, authenticated;

/* ---------- 8. 상점 가격 인상 ---------- */
CREATE TABLE IF NOT EXISTS public.game_economy_rebalance_104 (
  done_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.game_economy_rebalance_104 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.game_economy_rebalance_104 FROM PUBLIC, anon, authenticated;

DO $price$
BEGIN
  IF EXISTS (SELECT 1 FROM public.game_economy_rebalance_104) THEN
    RAISE NOTICE '104 상점 가격 조정은 이미 적용됨 — 건너뜁니다.';
    RETURN;
  END IF;

  -- 8-1) 아바타 꾸미기: 활성 유료 아이템만 +18% (5코인 단위 반올림, 최소 +5코인). 0코인은 그대로.
  INSERT INTO public.game_shop_price_log(item_kind, item_id, old_price, new_price)
  SELECT 'avatar', id, price, price + GREATEST(5, (ROUND(price * 0.18 / 5.0) * 5)::int)
  FROM public.game_avatar_catalog
  WHERE active AND price > 0;

  UPDATE public.game_avatar_catalog
  SET price = price + GREATEST(5, (ROUND(price * 0.18 / 5.0) * 5)::int)
  WHERE active AND price > 0;

  -- 8-2) 포커 카드 스킨: 10→12, 12→15, 15→18
  INSERT INTO public.game_shop_price_log(item_kind, item_id, old_price, new_price)
  SELECT 'card_skin', c.id, c.price, m.new_price
  FROM public.game_card_skin_catalog c
  JOIN (VALUES (10,12),(12,15),(15,18)) AS m(old_price, new_price) ON m.old_price = c.price
  WHERE c.active AND c.price > 0;

  UPDATE public.game_card_skin_catalog c
  SET price = m.new_price
  FROM (VALUES (10,12),(12,15),(15,18)) AS m(old_price, new_price)
  WHERE c.active AND c.price = m.old_price;

  -- 8-3) 체스 스킨: 10→12, 15→18
  INSERT INTO public.game_shop_price_log(item_kind, item_id, old_price, new_price)
  SELECT 'chess_skin', c.id, c.price, m.new_price
  FROM public.game_chess_skin_catalog c
  JOIN (VALUES (10,12),(15,18)) AS m(old_price, new_price) ON m.old_price = c.price
  WHERE c.active AND c.price > 0;

  UPDATE public.game_chess_skin_catalog c
  SET price = m.new_price
  FROM (VALUES (10,12),(15,18)) AS m(old_price, new_price)
  WHERE c.active AND c.price = m.old_price;

  -- 8-4) 항공기 6종 인상 (A220-300은 기본 지급 0코인 유지)
  INSERT INTO public.game_shop_price_log(item_kind, item_id, old_price, new_price)
  SELECT 'aircraft', c.id, c.price, m.new_price
  FROM public.game_aircraft_catalog c
  JOIN (VALUES ('b737',50),('a320',60),('b787',95),('b777',145),('b747',215),('a380',260)) AS m(id, new_price)
    ON m.id = c.id
  WHERE c.price <> m.new_price;

  UPDATE public.game_aircraft_catalog c
  SET price = m.new_price
  FROM (VALUES ('b737',50),('a320',60),('b787',95),('b777',145),('b747',215),('a380',260)) AS m(id, new_price)
  WHERE c.id = m.id AND c.price <> m.new_price;

  -- 8-5) 무르기 도구 5개: 20→25
  INSERT INTO public.game_shop_price_log(item_kind, item_id, old_price, new_price)
  SELECT 'tool', id, price, 25
  FROM public.game_shop_tools
  WHERE id = 'undo5' AND price <> 25;

  UPDATE public.game_shop_tools
  SET price = 25, updated_at = now()
  WHERE id = 'undo5' AND price <> 25;

  INSERT INTO public.game_economy_rebalance_104 DEFAULT VALUES;
END
$price$;

NOTIFY pgrst,'reload schema';
COMMIT;
