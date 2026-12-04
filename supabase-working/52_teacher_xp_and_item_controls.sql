-- ============================================================
-- 52 / 교사 XP 지급 + 꾸미기 아이템 등급·필요 레벨 조절 + 신규 꾸미기 아이템 14종
-- ------------------------------------------------------------
-- 실행 위치: Supabase Dashboard > SQL Editor (한 번 실행하면 됩니다)
-- 여러 번 실행해도 안전합니다(표는 if not exists, 함수는 create or replace,
-- 아이템은 on conflict do nothing).
-- 01~51번 파일은 다시 실행하지 마세요.
--
-- 이 파일이 하는 일
--  1) XP 지급 기록 표(game_xp_grants)를 만들고
--     교사 XP 지급 함수 teacher_grant_xp(p_code, p_nickname, p_amount, p_reason)를 만듭니다.
--     · teacher_grant_coins 와 같은 교사 코드 검증·금액 범위(1~100000)·코멘트(200자) 규칙
--  2) 레벨 기준 함수(game_level_from_xp)를 만듭니다.
--     · get_game_shop 이 쓰는 기준과 같습니다 (10/25/45/70/100/140/190/250 XP, 이후 50 XP마다 +1, 최대 30)
--  3) teacher_get_accounts 가 XP(xp)와 레벨(level)도 돌려주도록 다시 만듭니다.
--  4) teacher_get_shop_prices 가 꾸미기 아이템의 등급(rarity)과 필요 레벨(min_level)도 돌려주도록 다시 만듭니다.
--     (51번의 '항공기' 그룹은 그대로 유지)
--  5) 교사가 꾸미기 아이템의 가격·등급·필요 레벨을 한 번에 저장하는
--     teacher_set_avatar_item_meta(p_code, p_item_id, p_price, p_rarity, p_min_level)를 만듭니다.
--     · rarity: 'common' | 'rare' | 'legend' 만 허용 (빈 값이면 그대로 둠)
--     · min_level: 1~99 (null 이면 그대로 둠)
--     · price: 0~100000 (null 이면 그대로 둠)
--     · 바뀐 내용은 game_shop_price_log(가격) · game_shop_item_meta_log(등급·레벨)에 남깁니다.
--  6) 새 꾸미기 아이템 14종을 game_avatar_catalog 에 등록합니다.
--     · 이미 있는 id 는 건드리지 않습니다(교사가 바꾼 가격·등급·레벨 보존).
-- ============================================================

-- ------------------------------------------------------------
-- 1. XP 지급 기록 표
-- ------------------------------------------------------------
create table if not exists public.game_xp_grants (
  id bigint generated always as identity primary key,
  profile_id uuid not null
    references public.game_profiles (id) on delete cascade,
  amount integer not null,
  reason text not null default '교사 XP 지급',
  created_at timestamptz not null default now()
);

create index if not exists game_xp_grants_profile_created_idx
  on public.game_xp_grants (profile_id, created_at desc);

alter table public.game_xp_grants
  enable row level security;

revoke all on public.game_xp_grants
from public, anon, authenticated;

drop policy if exists game_xp_grants_read_own on public.game_xp_grants;

create policy game_xp_grants_read_own
on public.game_xp_grants
for select
to authenticated
using (profile_id = (select auth.uid()));

grant select on public.game_xp_grants to authenticated;

-- ------------------------------------------------------------
-- 2. 레벨 기준 (get_game_shop 과 같은 계산)
-- ------------------------------------------------------------
create or replace function public.game_level_from_xp(p_xp integer)
returns integer
language sql
immutable
as $$
  select case
    when coalesce(p_xp, 0) < 10 then 1
    when p_xp < 25 then 2
    when p_xp < 45 then 3
    when p_xp < 70 then 4
    when p_xp < 100 then 5
    when p_xp < 140 then 6
    when p_xp < 190 then 7
    when p_xp < 250 then 8
    else least(30, 8 + ((p_xp - 250) / 50))
  end;
$$;

revoke all on function public.game_level_from_xp(integer) from public;

-- ------------------------------------------------------------
-- 3. 교사 XP 지급
-- ------------------------------------------------------------
create or replace function public.teacher_grant_xp(
  p_code text,
  p_nickname text,
  p_amount integer,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  target public.game_profiles%rowtype;
  amount_value integer := p_amount;
  reason_value text := left(btrim(coalesce(p_reason, '')), 200);
begin
  if not public.teacher_code_valid(p_code) then
    return jsonb_build_object(
      'ok', false,
      'message', '교사 코드가 맞지 않습니다.'
    );
  end if;

  if amount_value is null
     or amount_value < 1
     or amount_value > 100000 then
    return jsonb_build_object(
      'ok', false,
      'message', 'XP는 1~100000 사이로 입력해 주세요.'
    );
  end if;

  if reason_value = '' then
    return jsonb_build_object(
      'ok', false,
      'message', '지급 코멘트를 입력해 주세요.'
    );
  end if;

  select *
  into target
  from public.game_profiles
  where lower(nickname) = lower(btrim(coalesce(p_nickname, '')))
  for update;

  if not found then
    return jsonb_build_object(
      'ok', false,
      'message', '해당 닉네임의 계정을 찾지 못했어요.'
    );
  end if;

  update public.game_profiles
  set xp = coalesce(xp, 0) + amount_value,
      updated_at = now()
  where id = target.id
  returning * into target;

  insert into public.game_xp_grants (
    profile_id,
    amount,
    reason
  )
  values (
    target.id,
    amount_value,
    reason_value
  );

  return jsonb_build_object(
    'ok', true,
    'nickname', target.nickname,
    'xp', coalesce(target.xp, 0),
    'level', public.game_level_from_xp(coalesce(target.xp, 0)),
    'granted', amount_value,
    'reason', reason_value
  );
end;
$$;

revoke all on function
  public.teacher_grant_xp(text, text, integer, text)
  from public;

grant execute on function
  public.teacher_grant_xp(text, text, integer, text)
  to anon, authenticated;

-- ------------------------------------------------------------
-- 4. 교사 계정 목록에 XP · 레벨 포함 (기존 반환 필드는 그대로)
-- ------------------------------------------------------------
create or replace function public.teacher_get_accounts(p_code text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $fn$
declare v_accounts jsonb;
begin
  if not public.teacher_code_valid(p_code) then
    return jsonb_build_object('ok', false, 'message', '교사 코드가 맞지 않습니다.');
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', id,
    'nickname', nickname,
    'coins', coins,
    'xp', coalesce(xp, 0),
    'level', public.game_level_from_xp(coalesce(xp, 0)),
    'created_at', created_at,
    'account_number', account_number,
    'is_developer', is_developer,
    'is_teacher', is_teacher,
    'force_nickname_change', force_nickname_change
  ) order by account_number), '[]'::jsonb)
  into v_accounts
  from public.game_profiles;

  return jsonb_build_object('ok', true, 'accounts', v_accounts);
end;
$fn$;

revoke all on function public.teacher_get_accounts(text) from public;

grant execute on function public.teacher_get_accounts(text)
to anon, authenticated;

-- ------------------------------------------------------------
-- 5. 교사 상점 목록: 꾸미기 아이템에 등급·필요 레벨 포함
--    (51번의 항공기 그룹까지 그대로 유지)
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
  v_has_rarity boolean := false;
  v_has_min_level boolean := false;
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

    v_has_rarity := exists (
      select 1
      from information_schema.columns
      where table_schema = 'public'
        and table_name = v_table
        and column_name = 'rarity'
    );

    v_has_min_level := exists (
      select 1
      from information_schema.columns
      where table_schema = 'public'
        and table_name = v_table
        and column_name = 'min_level'
    );

    v_extra :=
      case when coalesce((v_layout ->> 'has_slot')::boolean, false)
        then ', ''slot'', t.slot' else ', ''slot'', null' end ||
      case when v_has_rarity
        then ', ''rarity'', t.rarity' else ', ''rarity'', ''common''' end ||
      case when v_has_min_level
        then ', ''min_level'', t.min_level' else ', ''min_level'', 1' end;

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

grant execute on function public.teacher_get_shop_prices(text)
to anon, authenticated;

-- ------------------------------------------------------------
-- 6. 꾸미기 아이템 등급·필요 레벨·가격 한 번에 저장
-- ------------------------------------------------------------
create table if not exists public.game_shop_item_meta_log (
  id bigint generated always as identity primary key,
  item_kind text not null default 'avatar',
  item_id text not null,
  old_rarity text,
  new_rarity text,
  old_min_level integer,
  new_min_level integer,
  changed_at timestamptz not null default now()
);

alter table public.game_shop_item_meta_log
  enable row level security;

revoke all on public.game_shop_item_meta_log
from public, anon, authenticated;

create or replace function public.teacher_set_avatar_item_meta(
  p_code text,
  p_item_id text,
  p_price integer,
  p_rarity text,
  p_min_level integer
)
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_layout jsonb;
  v_table text;
  v_price_col text;
  v_set_extra text;
  v_has_rarity boolean := false;
  v_has_min_level boolean := false;
  v_rarity text := lower(btrim(coalesce(p_rarity, '')));
  v_old_price integer;
  v_old_rarity text;
  v_old_min integer;
  v_rows integer := 0;
begin
  if not public.teacher_code_valid(p_code) then
    return jsonb_build_object('ok', false, 'message', '교사 코드가 맞지 않습니다.');
  end if;

  if p_item_id is null or btrim(p_item_id) = '' then
    return jsonb_build_object('ok', false, 'message', '아이템 id가 필요합니다.');
  end if;

  if p_price is null and v_rarity = '' and p_min_level is null then
    return jsonb_build_object('ok', false, 'message', '바꿀 값이 없습니다.');
  end if;

  if p_price is not null and (p_price < 0 or p_price > 100000) then
    return jsonb_build_object('ok', false, 'message', '가격은 0~100000 사이 정수여야 합니다.');
  end if;

  if v_rarity <> '' and v_rarity not in ('common', 'rare', 'legend') then
    return jsonb_build_object('ok', false, 'message', '등급은 common · rare · legend 중 하나여야 합니다.');
  end if;

  if p_min_level is not null and (p_min_level < 1 or p_min_level > 99) then
    return jsonb_build_object('ok', false, 'message', '필요 레벨은 1~99 사이 정수여야 합니다.');
  end if;

  v_layout := public.game_avatar_price_layout();

  if v_layout is null then
    return jsonb_build_object('ok', false, 'message', '꾸미기 아이템 표를 찾지 못했습니다.');
  end if;

  v_table := v_layout ->> 'table';
  v_price_col := v_layout ->> 'price_column';
  v_set_extra := case
    when coalesce((v_layout ->> 'has_updated_at')::boolean, false)
      then ', updated_at = now()'
    else ''
  end;

  v_has_rarity := exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = v_table and column_name = 'rarity'
  );

  v_has_min_level := exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = v_table and column_name = 'min_level'
  );

  if v_rarity <> '' and not v_has_rarity then
    return jsonb_build_object('ok', false, 'message', '이 표에는 등급(rarity) 열이 없습니다.');
  end if;

  if p_min_level is not null and not v_has_min_level then
    return jsonb_build_object('ok', false, 'message', '이 표에는 필요 레벨(min_level) 열이 없습니다.');
  end if;

  execute format(
    'select t.%I, %s, %s from public.%I t where t.id = $1',
    v_price_col,
    case when v_has_rarity then 't.rarity' else 'null::text' end,
    case when v_has_min_level then 't.min_level' else 'null::integer' end,
    v_table
  )
  into v_old_price, v_old_rarity, v_old_min
  using p_item_id;

  -- price 열은 not null 이라 값이 비어 있으면 그 id 의 아이템이 없는 것입니다.
  if v_old_price is null then
    return jsonb_build_object('ok', false, 'message', '해당 아이템을 찾지 못했습니다.');
  end if;

  if v_has_rarity and v_has_min_level then
    execute format(
      'update public.%I t set %I = $1, rarity = $2, min_level = $3%s where t.id = $4',
      v_table, v_price_col, v_set_extra
    )
    using
      coalesce(p_price, v_old_price),
      coalesce(nullif(v_rarity, ''), v_old_rarity, 'common'),
      coalesce(p_min_level, v_old_min, 1),
      p_item_id;
  else
    execute format(
      'update public.%I t set %I = $1%s where t.id = $2',
      v_table, v_price_col, v_set_extra
    )
    using coalesce(p_price, v_old_price), p_item_id;
  end if;

  get diagnostics v_rows = row_count;

  if v_rows = 0 then
    return jsonb_build_object('ok', false, 'message', '해당 아이템을 찾지 못했습니다.');
  end if;

  if p_price is not null and p_price is distinct from v_old_price then
    insert into public.game_shop_price_log (item_kind, item_id, old_price, new_price)
    values ('avatar', p_item_id, v_old_price, p_price);
  end if;

  if v_has_rarity and v_has_min_level
     and (coalesce(nullif(v_rarity, ''), v_old_rarity) is distinct from v_old_rarity
          or coalesce(p_min_level, v_old_min) is distinct from v_old_min) then
    insert into public.game_shop_item_meta_log (
      item_kind, item_id, old_rarity, new_rarity, old_min_level, new_min_level
    )
    values (
      'avatar', p_item_id, v_old_rarity,
      coalesce(nullif(v_rarity, ''), v_old_rarity, 'common'),
      v_old_min, coalesce(p_min_level, v_old_min, 1)
    );
  end if;

  return jsonb_build_object(
    'ok', true,
    'id', p_item_id,
    'old_price', v_old_price,
    'price', coalesce(p_price, v_old_price),
    'old_rarity', v_old_rarity,
    'rarity', coalesce(nullif(v_rarity, ''), v_old_rarity, 'common'),
    'old_min_level', v_old_min,
    'min_level', coalesce(p_min_level, v_old_min, 1)
  );
end;
$$;

revoke all on function
  public.teacher_set_avatar_item_meta(text, text, integer, text, integer)
  from public;

grant execute on function
  public.teacher_set_avatar_item_meta(text, text, integer, text, integer)
  to anon, authenticated;

-- ------------------------------------------------------------
-- 7. 신규 꾸미기 아이템 14종
--    (assets/js/avatar-parts.js 의 새 부품과 id·이름·슬롯이 같아야 합니다)
--    이미 있는 id 는 건드리지 않습니다 → 교사가 바꾼 가격·등급·레벨 보존
-- ------------------------------------------------------------
insert into public.game_avatar_catalog
  (id, slot, name, price, rarity, min_level, sort)
values
  ('hair_comet',      'hair',   '혜성 머리',   130, 'rare',   1, 56),
  ('hair_starclips',  'hair',   '별 머리핀',    50, 'common', 1, 57),
  ('hat_beret',       'hat',    '학교 베레모', 110, 'rare',   1, 56),
  ('hat_saturn',      'hat',    '토성 모자',   290, 'legend', 5, 57),
  ('eyes_laser',      'eyes',   '레이저 눈',   120, 'rare',   1, 56),
  ('eyes_pixel',      'eyes',   '픽셀 눈',      45, 'common', 1, 57),
  ('mouth_sing',      'mouth',  '노래하는 입',  90, 'rare',   1, 56),
  ('outfit_school',   'outfit', '교복',        140, 'rare',   1, 56),
  ('outfit_hero',     'outfit', '히어로 슈트', 320, 'legend', 6, 57),
  ('acc_telescope',   'acc',    '망원경',      120, 'rare',   1, 55),
  ('acc_crystal',     'acc',    '마법 수정',   280, 'legend', 5, 56),
  ('pet_ufo',         'pet',    'UFO',         300, 'legend', 5, 55),
  ('aura_rainbow',    'aura',   '무지개 오라', 260, 'legend', 4, 56),
  ('bg_chalkboard',   'bg',     '칠판',        110, 'rare',   1, 55)
on conflict (id) do nothing;

-- 확인용 (결과 행을 만들지 않고 알림만 남깁니다)
do $$
declare v_count integer;
begin
  select count(*) into v_count from public.game_avatar_catalog;
  raise notice 'game_avatar_catalog 아이템 수: %', v_count;
end;
$$;
