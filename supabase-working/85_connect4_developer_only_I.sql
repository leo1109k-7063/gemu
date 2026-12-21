-- 게임놀이터 85 / 사목(connect4) 임시 개발자 전용 제한 + 정지 계정 클래식 게임 보상 차단
-- 선행: 49(클래식 게임 9종 보상) · 84(교사 페널티 - game_user_penalties / _penalty_account_frozen_reason)
--  · claim_classic_game_reward(p_nickname, p_game, p_mode, p_outcome, p_match_id)를 49번 원문 그대로 두고
--    1) profile 조회 직후, 정지 계정(account_frozen = true)은 클래식 게임 보상을 받지 못하게 막는다(모든 클래식 게임).
--    2) game_key = 'connect4'(사목)는 개발자(game_profiles.is_developer IS TRUE)만 보상을 받게 임시 제한한다.
--    3) 이 외의 검증·보상 금액·중복 지급 처리·응답 형식·권한(anon, authenticated)은 49번과 100% 동일하게 유지한다.
--  · 재실행 안전(CREATE OR REPLACE).
--  · 화면: connect4.html(개발자 전용 안내) · classic-game-center.html(일반 사용자 사목 카드 비활성/숨김).
BEGIN;
SELECT pg_advisory_xact_lock(691210,1);

DO $$ BEGIN
  IF to_regprocedure('public.claim_classic_game_reward(text,text,text,text,text)') IS NULL THEN
    RAISE EXCEPTION '49번 클래식 게임 보상 SQL 먼저 실행';
  END IF;
  IF to_regprocedure('public._penalty_account_frozen_reason(uuid)') IS NULL OR to_regclass('public.game_user_penalties') IS NULL THEN
    RAISE EXCEPTION '84번 교사 페널티 SQL 먼저 실행';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                  WHERE table_schema='public' AND table_name='game_profiles' AND column_name='is_developer') THEN
    RAISE EXCEPTION 'game_profiles.is_developer 컬럼이 없습니다';
  END IF;
END $$;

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

  -- 승리: 모드·난이도별 코인 + XP / 패배·무승부: XP 1
  if p_outcome = 'win' then
    v_coins := case p_mode
      when 'ai_easy' then 3
      when 'local' then 4
      when 'ai_medium' then 5
      when 'solo' then 5
      when 'ai_hard' then 7
      when 'solo_hard' then 7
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

notify pgrst, 'reload schema';

-- 확인용: 적용 직후 함수 정의 확인
select p.proname,
       pg_get_function_identity_arguments(p.oid) as args,
       (pg_get_functiondef(p.oid) ilike '%developer_only%') as has_connect4_gate,
       (pg_get_functiondef(p.oid) ilike '%_penalty_account_frozen_reason%') as has_frozen_gate
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
 where n.nspname = 'public' and p.proname = 'claim_classic_game_reward';
COMMIT;
