-- 게임놀이터 49: 클래식 게임 9종(카드게임 4 · 보드게임 5) 코인 + XP 통합 보상
-- 기존 SQL(01~48)은 다시 실행하거나 고칠 필요가 없습니다. 이 파일만 SQL Editor에서 실행하세요.
-- 대상 게임: solitaire, freecell, onecard, blackjack, othello, connect4, checkers, yutnori, battleship
-- 지급 기준(승리): 쉬움 AI 코인3/XP3 · 2인 대전 코인4/XP4 · 보통 AI·혼자 도전 코인5/XP5
--                  어려움 AI·어려운 혼자 도전 코인7/XP7
-- 지급 기준(패배·무승부): 코인 0 · XP 1
-- 주의: 승패는 브라우저가 보고합니다. 서버가 바둑판을 검증하지 않으므로(기존 게임과 같은 신뢰 기반)
--       중복 지급만 막습니다. 필요하면 지급 내역을 주기적으로 확인하세요.

create table if not exists public.classic_game_reward_claims (
  id bigint generated always as identity primary key,
  profile_id uuid not null references public.game_profiles(id) on delete cascade,
  game_name text not null check (game_name in (
    'solitaire', 'freecell', 'onecard', 'blackjack',
    'othello', 'connect4', 'checkers', 'yutnori', 'battleship'
  )),
  mode text not null check (mode in ('ai_easy', 'ai_medium', 'ai_hard', 'local', 'solo', 'solo_hard')),
  outcome text not null check (outcome in ('win', 'lose', 'draw')),
  match_id text not null,
  coins_awarded integer not null default 0 check (coins_awarded between 0 and 7),
  xp_awarded integer not null default 0 check (xp_awarded between 0 and 7),
  created_at timestamptz not null default now(),
  unique (profile_id, game_name, match_id)
);

create index if not exists classic_game_reward_claims_profile_idx
  on public.classic_game_reward_claims (profile_id, created_at desc);

alter table public.classic_game_reward_claims enable row level security;
revoke all on public.classic_game_reward_claims from public, anon, authenticated;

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

-- 확인용 (실행 후 결과를 눈으로 확인하세요)
-- select proname, pg_get_function_identity_arguments(oid)
--   from pg_proc where proname = 'claim_classic_game_reward';
-- select game_name, mode, outcome, count(*), sum(coins_awarded) as coins, sum(xp_awarded) as xp
--   from public.classic_game_reward_claims group by 1, 2, 3 order by 1;
