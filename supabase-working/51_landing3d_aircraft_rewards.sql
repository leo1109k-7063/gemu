-- ============================================================
-- 51 / 비행기 착륙 3D — 기체 5종 상점 해금 + 난이도별 코인·XP
-- ------------------------------------------------------------
-- 실행 위치: Supabase Dashboard > SQL Editor (한 번 실행)
-- 여러 번 실행해도 안전합니다 (표는 if not exists, 함수는 create or replace).
-- 01~50번 파일은 다시 실행하지 마세요.
--
-- 이 파일이 하는 일
--  1) 기체 카탈로그(game_aircraft_catalog)와 구매 기록(game_aircraft_purchases)을 만듭니다.
--     A220-300은 기본 지급, B737-800(40) · A320neo(50) · B787-9(80) · B777-300ER(120)은 코인 구매.
--  2) get_aircraft_catalog / buy_aircraft 함수를 만듭니다. (닉네임 기준 · 로그인 세션 없이도 동작)
--  3) 착륙 3D 보상 기록(landing3d_reward_claims)과 claim_landing3d_reward 함수를 만듭니다.
--     난이도(0/1/2)와 점수(0~100), 성공 여부로 코인·XP를 서버에서 계산합니다.
--     하루 코인 상한 300코인, 경기(match_id)당 1회만 지급합니다.
--  4) 교사 가격 관리(teacher_get_shop_prices / teacher_set_shop_price)에 '항공기' 그룹을 더합니다.
--     (50번 함수를 같은 동작으로 다시 만들고 aircraft 종류만 추가)
--
-- 주의
--  · 기존 상점·스킨·무르기 함수는 건드리지 않습니다.
--  · 브라우저가 보낸 점수를 완전히 검증하지는 못합니다. 학생별 지급 내역을 가끔 확인하세요.
-- ============================================================

-- ------------------------------------------------------------
-- 1. 기체 카탈로그
-- ------------------------------------------------------------
create table if not exists public.game_aircraft_catalog (
  id text primary key,
  name text not null,
  maker text not null default '',
  price integer not null default 0 check (price >= 0),
  description text not null default '',
  seats integer not null default 0,
  is_default boolean not null default false,
  active boolean not null default true,
  sort integer not null default 0,
  created_at timestamptz not null default now()
);

alter table public.game_aircraft_catalog enable row level security;
revoke all on public.game_aircraft_catalog from anon, authenticated;
grant select on public.game_aircraft_catalog to anon, authenticated;

drop policy if exists aircraft_catalog_read on public.game_aircraft_catalog;
create policy aircraft_catalog_read
on public.game_aircraft_catalog
for select
to anon, authenticated
using (active = true);

insert into public.game_aircraft_catalog
  (id, name, maker, price, description, seats, is_default, active, sort)
values
  ('a220', 'A220-300',  'Airbus',  0,   '기본 지급 · 조용하고 다루기 쉬운 소형 여객기', 130, true,  true, 0),
  ('b737', 'B737-800',  'Boeing',  40,  '요크 조작 · 6패널 계기판의 베스트셀러',        189, false, true, 1),
  ('a320', 'A320neo',   'Airbus',  50,  '사이드스틱 · 넓은 글레어실드',                180, false, true, 2),
  ('b787', 'B787-9',    'Boeing',  80,  '대형 광동체 · 4대형 스크린과 HUD',            290, false, true, 3),
  ('b777', 'B777-300ER', 'Boeing', 120, '가장 큰 기체 · 요크와 6스크린 조종실',        368, false, true, 4)
on conflict (id) do update
set name = excluded.name,
    maker = excluded.maker,
    description = excluded.description,
    seats = excluded.seats,
    is_default = excluded.is_default,
    active = excluded.active,
    sort = excluded.sort;
-- 가격은 처음 넣을 때만 쓰고, 다시 실행해도 교사가 바꾼 값을 덮어쓰지 않습니다.

create table if not exists public.game_aircraft_purchases (
  id bigint generated always as identity primary key,
  profile_id uuid not null references public.game_profiles (id) on delete cascade,
  aircraft_id text not null references public.game_aircraft_catalog (id),
  price integer not null,
  purchased_at timestamptz not null default now(),
  unique (profile_id, aircraft_id)
);
alter table public.game_aircraft_purchases enable row level security;
revoke all on public.game_aircraft_purchases from anon, authenticated;
grant select on public.game_aircraft_purchases to authenticated;

drop policy if exists aircraft_purchases_read_own on public.game_aircraft_purchases;
create policy aircraft_purchases_read_own
on public.game_aircraft_purchases
for select
to authenticated
using (profile_id = (select auth.uid()));

-- 기체 목록 + 보유 여부 + 코인
create or replace function public.get_aircraft_catalog(p_nickname text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_profile public.game_profiles%rowtype;
  v_items jsonb;
begin
  select * into v_profile
  from public.game_profiles
  where lower(nickname) = lower(btrim(coalesce(p_nickname, '')))
  limit 1;

  if not found then
    return jsonb_build_object('ok', false, 'message', '게임 계정을 찾을 수 없습니다.');
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', c.id,
    'name', c.name,
    'maker', c.maker,
    'price', c.price,
    'description', c.description,
    'seats', c.seats,
    'is_default', c.is_default,
    'owned', (c.is_default or exists (
      select 1 from public.game_aircraft_purchases p
      where p.profile_id = v_profile.id and p.aircraft_id = c.id
    ))
  ) order by c.sort, c.id), '[]'::jsonb)
  into v_items
  from public.game_aircraft_catalog c
  where c.active = true;

  return jsonb_build_object('ok', true, 'nickname', v_profile.nickname,
    'coins', v_profile.coins, 'aircraft', v_items);
end;
$$;
revoke all on function public.get_aircraft_catalog(text) from public, anon, authenticated;
grant execute on function public.get_aircraft_catalog(text) to anon, authenticated;

-- 기체 구매
create or replace function public.buy_aircraft(p_nickname text, p_aircraft_id text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_profile public.game_profiles%rowtype;
  v_item public.game_aircraft_catalog%rowtype;
begin
  select * into v_profile
  from public.game_profiles
  where lower(nickname) = lower(btrim(coalesce(p_nickname, '')))
  for update;

  if not found then
    return jsonb_build_object('ok', false, 'message', '게임 계정을 찾을 수 없습니다.');
  end if;

  select * into v_item
  from public.game_aircraft_catalog
  where id = p_aircraft_id and active = true and is_default = false;

  if not found then
    return jsonb_build_object('ok', false, 'message', '구매할 수 없는 기체입니다.');
  end if;

  if exists (select 1 from public.game_aircraft_purchases
             where profile_id = v_profile.id and aircraft_id = p_aircraft_id) then
    return jsonb_build_object('ok', true, 'duplicate', true, 'coins', v_profile.coins,
      'message', '이미 보유한 기체입니다.');
  end if;

  if v_profile.coins < v_item.price then
    return jsonb_build_object('ok', false, 'message', '코인이 부족합니다.');
  end if;

  update public.game_profiles
  set coins = coins - v_item.price, updated_at = now()
  where id = v_profile.id
  returning * into v_profile;

  insert into public.game_aircraft_purchases (profile_id, aircraft_id, price)
  values (v_profile.id, p_aircraft_id, v_item.price);

  insert into public.coin_transactions (profile_id, amount, reason)
  values (v_profile.id, -v_item.price, 'aircraft:' || p_aircraft_id);

  return jsonb_build_object('ok', true, 'duplicate', false,
    'aircraft_id', p_aircraft_id, 'price', v_item.price, 'coins', v_profile.coins);
end;
$$;
revoke all on function public.buy_aircraft(text, text) from public, anon, authenticated;
grant execute on function public.buy_aircraft(text, text) to anon, authenticated;

-- ------------------------------------------------------------
-- 2. 착륙 3D 보상
-- ------------------------------------------------------------
create table if not exists public.landing3d_reward_claims (
  id bigint generated always as identity primary key,
  profile_id uuid not null references public.game_profiles (id) on delete cascade,
  match_id text not null,
  airport text not null default '',
  runway text not null default '',
  aircraft_id text not null default 'a220',
  difficulty smallint not null default 1 check (difficulty between 0 and 2),
  score integer not null default 0 check (score between 0 and 100),
  outcome text not null default 'landed',
  gate text,
  coins_awarded integer not null default 0,
  xp_awarded integer not null default 0,
  created_at timestamptz not null default now(),
  unique (profile_id, match_id)
);
alter table public.landing3d_reward_claims enable row level security;
revoke all on public.landing3d_reward_claims from anon, authenticated;

create index if not exists landing3d_claims_day_idx
  on public.landing3d_reward_claims (profile_id, created_at);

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
  v_base := case p_difficulty when 0 then 3 when 1 then 5 else 8 end;
  v_xp_base := case p_difficulty when 0 then 2 when 1 then 4 else 6 end;

  if v_landed then
    if p_score >= 60 then
      v_coins := v_base + (case when p_score >= 95 then 5 when p_score >= 80 then 2 else 0 end);
      v_xp := v_xp_base + (case when p_score >= 90 then 1 else 0 end);
    else
      v_coins := 0;
      v_xp := v_xp_base;
    end if;
  else
    v_coins := 0;
    v_xp := 1;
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

-- ------------------------------------------------------------
-- 3. 교사 가격 관리에 항공기 그룹 추가
--    (50번의 teacher_get_shop_prices 와 같은 동작 + aircraft 그룹)
-- ------------------------------------------------------------
create or replace function public.teacher_get_shop_prices(p_code text)
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_layout jsonb;
  v_table text;
  v_name_expr text;
  v_price_col text;
  v_extra text;
  v_avatar_items jsonb := '[]'::jsonb;
  v_chess jsonb := '[]'::jsonb;
  v_card jsonb := '[]'::jsonb;
  v_tools jsonb := '[]'::jsonb;
  v_aircraft jsonb := '[]'::jsonb;
begin
  if not public.teacher_code_valid(p_code) then
    return jsonb_build_object('ok', false, 'message', '교사 코드가 맞지 않습니다.');
  end if;

  v_layout := public.game_avatar_price_layout();
  if v_layout is not null then
    v_table := v_layout ->> 'table';
    v_price_col := v_layout ->> 'price_column';
    v_name_expr := case when v_layout ->> 'name_column' is not null
      then format('t.%I', v_layout ->> 'name_column') else 't.id::text' end;
    v_extra := case when coalesce((v_layout ->> 'has_slot')::boolean, false)
      then ', ''slot'', t.slot' else '' end;
    execute format($q$
      select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'name', %s, 'price', t.%I %s) order by t.id), '[]'::jsonb)
      from public.%I t
    $q$, v_name_expr, v_price_col, v_extra, v_table)
    into v_avatar_items;
  end if;

  if to_regclass('public.game_chess_skin_catalog') is not null then
    select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'price', c.price,
      'is_default', c.is_default, 'active', c.active) order by c.is_default desc, c.id), '[]'::jsonb)
    into v_chess from public.game_chess_skin_catalog c;
  end if;

  if to_regclass('public.game_card_skin_catalog') is not null then
    select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'price', c.price,
      'is_default', c.is_default, 'active', c.active) order by c.sort, c.id), '[]'::jsonb)
    into v_card from public.game_card_skin_catalog c;
  end if;

  if to_regclass('public.game_shop_tools') is not null then
    select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name,
      'price', t.price, 'quantity', t.quantity) order by t.id), '[]'::jsonb)
    into v_tools from public.game_shop_tools t;
  end if;

  if to_regclass('public.game_aircraft_catalog') is not null then
    select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name || ' · ' || c.maker,
      'price', c.price, 'is_default', c.is_default, 'active', c.active) order by c.sort, c.id), '[]'::jsonb)
    into v_aircraft from public.game_aircraft_catalog c;
  end if;

  return jsonb_build_object('ok', true, 'groups', jsonb_build_array(
    jsonb_build_object('kind', 'avatar', 'label', '꾸미기 아이템', 'table', v_table, 'items', coalesce(v_avatar_items, '[]'::jsonb)),
    jsonb_build_object('kind', 'chess_skin', 'label', '체스 스킨', 'items', coalesce(v_chess, '[]'::jsonb)),
    jsonb_build_object('kind', 'card_skin', 'label', '카드 스킨', 'items', coalesce(v_card, '[]'::jsonb)),
    jsonb_build_object('kind', 'tool', 'label', '게임 도구', 'items', coalesce(v_tools, '[]'::jsonb)),
    jsonb_build_object('kind', 'aircraft', 'label', '항공기', 'items', coalesce(v_aircraft, '[]'::jsonb))
  ), 'checked_at', now());
end;
$$;
revoke all on function public.teacher_get_shop_prices(text) from public;
grant execute on function public.teacher_get_shop_prices(text) to anon, authenticated;

create or replace function public.teacher_set_shop_price(
  p_code text, p_kind text, p_item_id text, p_price integer
) returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_kind text := lower(btrim(coalesce(p_kind, '')));
  v_layout jsonb;
  v_table text;
  v_price_col text;
  v_set_extra text;
  v_old integer;
  v_rows integer := 0;
begin
  if not public.teacher_code_valid(p_code) then
    return jsonb_build_object('ok', false, 'message', '교사 코드가 맞지 않습니다.');
  end if;
  if p_item_id is null or btrim(p_item_id) = '' then
    return jsonb_build_object('ok', false, 'message', '아이템 id가 필요합니다.');
  end if;
  if p_price is null or p_price < 0 or p_price > 100000 then
    return jsonb_build_object('ok', false, 'message', '가격은 0~100000 사이 정수여야 합니다.');
  end if;

  if v_kind = 'avatar' then
    v_layout := public.game_avatar_price_layout();
    if v_layout is null then
      return jsonb_build_object('ok', false, 'message', '꾸미기 아이템 표를 찾지 못했습니다.');
    end if;
    v_table := v_layout ->> 'table';
    v_price_col := v_layout ->> 'price_column';
    v_set_extra := case when coalesce((v_layout ->> 'has_updated_at')::boolean, false)
      then ', updated_at = now()' else '' end;
    execute format('select t.%I from public.%I t where t.id = $1', v_price_col, v_table)
      into v_old using p_item_id;
    execute format('update public.%I t set %I = $1%s where t.id = $2', v_table, v_price_col, v_set_extra)
      using p_price, p_item_id;
    get diagnostics v_rows = row_count;
  elsif v_kind = 'chess_skin' then
    if to_regclass('public.game_chess_skin_catalog') is null then
      return jsonb_build_object('ok', false, 'message', '체스 스킨 표가 없습니다. 46번 SQL을 먼저 실행해 주세요.');
    end if;
    select price into v_old from public.game_chess_skin_catalog where id = p_item_id;
    update public.game_chess_skin_catalog set price = p_price where id = p_item_id;
    get diagnostics v_rows = row_count;
  elsif v_kind = 'card_skin' then
    if to_regclass('public.game_card_skin_catalog') is null then
      return jsonb_build_object('ok', false, 'message', '카드 스킨 표가 없습니다. 50번 SQL을 먼저 실행해 주세요.');
    end if;
    select price into v_old from public.game_card_skin_catalog where id = p_item_id;
    update public.game_card_skin_catalog set price = p_price where id = p_item_id;
    get diagnostics v_rows = row_count;
  elsif v_kind = 'tool' then
    if to_regclass('public.game_shop_tools') is null then
      return jsonb_build_object('ok', false, 'message', '게임 도구 표가 없습니다. 50번 SQL을 먼저 실행해 주세요.');
    end if;
    select price into v_old from public.game_shop_tools where id = p_item_id;
    update public.game_shop_tools set price = p_price, updated_at = now() where id = p_item_id;
    get diagnostics v_rows = row_count;
  elsif v_kind = 'aircraft' then
    if to_regclass('public.game_aircraft_catalog') is null then
      return jsonb_build_object('ok', false, 'message', '항공기 표가 없습니다. 이 파일(51번)을 먼저 실행해 주세요.');
    end if;
    select price into v_old from public.game_aircraft_catalog where id = p_item_id;
    update public.game_aircraft_catalog set price = p_price where id = p_item_id;
    get diagnostics v_rows = row_count;
  else
    return jsonb_build_object('ok', false, 'message', '알 수 없는 품목 종류입니다.');
  end if;

  if v_rows = 0 then
    return jsonb_build_object('ok', false, 'message', '해당 아이템을 찾지 못했습니다.');
  end if;

  insert into public.game_shop_price_log (item_kind, item_id, old_price, new_price)
  values (v_kind, p_item_id, v_old, p_price);

  return jsonb_build_object('ok', true, 'kind', v_kind, 'id', p_item_id,
    'old_price', v_old, 'price', p_price);
end;
$$;
revoke all on function public.teacher_set_shop_price(text, text, text, integer) from public;
grant execute on function public.teacher_set_shop_price(text, text, text, integer) to anon, authenticated;
