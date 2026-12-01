-- ============================================================
-- 50 / 상점 가격 교사 조정 + 포커 카드 스킨 5종
-- ------------------------------------------------------------
-- 실행 위치: Supabase Dashboard > SQL Editor (한 번 실행하면 됩니다)
-- 여러 번 실행해도 안전합니다(표는 if not exists, 함수는 create or replace).
-- 01~49번 파일은 다시 실행하지 마세요.
--
-- 이 파일이 하는 일
--  1) 포커 카드 스킨 카탈로그(game_card_skin_catalog)와 구매 기록 표를 만들고
--     기본 카드 + 새 스킨 5종을 등록합니다.
--     · get_card_skins / buy_card_skin 함수를 새로 만듭니다(기존 체스 함수는 건드리지 않음).
--  2) 교사가 상점 품목 가격을 조회·수정하는 함수 두 개를 만듭니다.
--     · teacher_get_shop_prices(p_code) / teacher_set_shop_price(p_code, kind, id, price)
--     · 꾸미기 아이템은 실제 카탈로그 표(game_avatar_catalog 계열)의 가격 열을 직접 바꿉니다.
--       그래서 get_game_shop / buy_game_avatar_item 이 그대로 새 가격을 씁니다(함수 수정 없음).
--  3) 체스 스킨 5종(캔디 팝 · 대리석 홀 · 레트로 픽셀 · 코스믹 스페이스 · 종이 접기)을 등록합니다.
--  4) 공용 무르기 도구 가격을 표(game_shop_tools)에서 읽도록 buy_undo_tools 를 다시 만듭니다.
--     (기본값 20코인 / 5개 — 47번의 동작과 같고, 가격만 표에서 읽습니다)
--  5) 가격을 바꾼 기록을 game_shop_price_log 에 남깁니다.
--
-- 주의
--  · 이미 있는 스킨의 가격은 덮어쓰지 않습니다(교사가 바꾼 값 보존).
--  · 교사 코드 확인은 기존 public.teacher_code_valid() 를 그대로 씁니다.
-- ============================================================

-- ------------------------------------------------------------
-- 1. 포커 카드 스킨
-- ------------------------------------------------------------

create table if not exists public.game_card_skin_catalog (
  id text primary key,
  name text not null,
  price integer not null default 10 check (price >= 0),
  preview text not null default '#ffffff',
  is_default boolean not null default false,
  active boolean not null default true,
  sort integer not null default 0,
  created_at timestamptz not null default now()
);

alter table public.game_card_skin_catalog
  add column if not exists sort integer not null default 0;

alter table public.game_card_skin_catalog
  add column if not exists created_at timestamptz not null default now();

create table if not exists public.game_card_skin_purchases (
  id bigint generated always as identity primary key,
  profile_id uuid not null
    references public.game_profiles (id) on delete cascade,
  skin_id text not null
    references public.game_card_skin_catalog (id),
  price integer not null,
  purchased_at timestamptz not null default now(),
  unique (profile_id, skin_id)
);

-- 기본 카드 1종 + 판매 스킨 5종. price 는 처음 넣을 때만 쓰고, 다시 실행해도 덮어쓰지 않습니다.
insert into public.game_card_skin_catalog
  (id, name, price, preview, is_default, active, sort)
values
  ('classic', '클래식 화이트', 0,  '#ffffff', true,  true, 0),
  ('royal',   '로열 골드',     10, '#f5e5b7', false, true, 1),
  ('sakura',  '벚꽃 파스텔',   10, '#ffd9e7', false, true, 2),
  ('cyber',   '네온 사이버',   12, '#0d1728', false, true, 3),
  ('vintage', '빈티지 카지노', 12, '#ecdfc0', false, true, 4),
  ('holo',    '홀로그램',      15, '#e9f1ff', false, true, 5)
on conflict (id) do update
set
  name = excluded.name,
  preview = excluded.preview,
  active = excluded.active,
  sort = excluded.sort;

alter table public.game_card_skin_catalog
  enable row level security;

alter table public.game_card_skin_purchases
  enable row level security;

drop policy if exists card_skin_catalog_read
  on public.game_card_skin_catalog;

create policy card_skin_catalog_read
on public.game_card_skin_catalog
for select
to authenticated
using (active = true);

drop policy if exists card_skin_purchases_read_own
  on public.game_card_skin_purchases;

create policy card_skin_purchases_read_own
on public.game_card_skin_purchases
for select
to authenticated
using (
  profile_id = (select auth.uid())
);

revoke all on public.game_card_skin_catalog
from anon, authenticated;

grant select on public.game_card_skin_catalog
to anon, authenticated;

revoke all on public.game_card_skin_purchases
from anon, authenticated;

grant select on public.game_card_skin_purchases
to authenticated;

-- 보유 카드 스킨 조회
create or replace function public.get_card_skins(
  p_profile_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_coins integer;
  v_skins jsonb;
begin
  if p_profile_id is null then
    raise exception 'PROFILE_REQUIRED';
  end if;

  select coins into v_coins
  from public.game_profiles
  where id = p_profile_id;

  if not found then
    raise exception 'PROFILE_NOT_FOUND';
  end if;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', c.id,
        'name', c.name,
        'price', c.price,
        'preview', c.preview,
        'is_default', c.is_default,
        'owned', (
          c.is_default or exists (
            select 1
            from public.game_card_skin_purchases p
            where p.profile_id = p_profile_id
              and p.skin_id = c.id
          )
        )
      )
      order by c.sort, c.id
    ),
    '[]'::jsonb
  )
  into v_skins
  from public.game_card_skin_catalog c
  where c.active = true;

  return jsonb_build_object(
    'ok', true,
    'coins', v_coins,
    'skins', v_skins
  );
end;
$$;

revoke all on function public.get_card_skins(uuid)
from public, anon;

grant execute on function public.get_card_skins(uuid)
to anon, authenticated;

-- 카드 스킨 구매 (가격은 카탈로그의 현재 값 — 교사가 바꾼 가격이 바로 적용됩니다)
create or replace function public.buy_card_skin(
  p_profile_id uuid,
  p_skin_id text
)
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_profile public.game_profiles%rowtype;
  v_skin public.game_card_skin_catalog%rowtype;
begin
  if p_profile_id is null then
    raise exception 'PROFILE_REQUIRED';
  end if;

  select *
  into v_profile
  from public.game_profiles
  where id = p_profile_id
  for update;

  if not found then
    raise exception 'PROFILE_NOT_FOUND';
  end if;

  select *
  into v_skin
  from public.game_card_skin_catalog
  where id = p_skin_id
    and active = true
    and is_default = false;

  if not found then
    raise exception 'NOT_FOR_SALE';
  end if;

  if exists (
    select 1
    from public.game_card_skin_purchases
    where profile_id = p_profile_id
      and skin_id = p_skin_id
  ) then
    raise exception 'OWNED';
  end if;

  if v_profile.coins < v_skin.price then
    raise exception 'NO_COINS';
  end if;

  update public.game_profiles
  set
    coins = coins - v_skin.price,
    updated_at = now()
  where id = p_profile_id
  returning * into v_profile;

  insert into public.game_card_skin_purchases (
    profile_id, skin_id, price
  )
  values (
    p_profile_id, p_skin_id, v_skin.price
  );

  insert into public.coin_transactions (
    profile_id, amount, reason
  )
  values (
    p_profile_id,
    -v_skin.price,
    'card_skin:' || p_skin_id
  );

  return jsonb_build_object(
    'ok', true,
    'skin_id', p_skin_id,
    'price', v_skin.price,
    'coins', v_profile.coins
  );
end;
$$;

revoke all on function public.buy_card_skin(uuid, text)
from public, anon;

grant execute on function public.buy_card_skin(uuid, text)
to anon, authenticated;

-- ------------------------------------------------------------
-- 2. 교사용 상점 가격 조회 · 수정
-- ------------------------------------------------------------

-- 가격을 바꾼 기록
create table if not exists public.game_shop_price_log (
  id bigint generated always as identity primary key,
  item_kind text not null,
  item_id text not null,
  old_price integer,
  new_price integer not null,
  changed_at timestamptz not null default now()
);

alter table public.game_shop_price_log
  enable row level security;

revoke all on public.game_shop_price_log
from anon, authenticated;

-- 게임 도구(공용 무르기) 가격 표
create table if not exists public.game_shop_tools (
  id text primary key,
  name text not null,
  price integer not null default 20 check (price >= 0),
  quantity integer not null default 5 check (quantity > 0),
  updated_at timestamptz not null default now()
);

insert into public.game_shop_tools (id, name, price, quantity)
values ('undo5', '공용 무르기 도구 5개', 20, 5)
on conflict (id) do nothing;

alter table public.game_shop_tools
  enable row level security;

revoke all on public.game_shop_tools
from anon, authenticated;

-- 꾸미기 아이템 표의 실제 모양(표 이름 · 가격 열 이름 · 이름 열 이름 · slot 여부)을 찾습니다.
-- 48번에서 쓰던 후보 표 이름을 같은 순서로 확인합니다.
create or replace function public.game_avatar_price_layout()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order text[] := array['game_avatar_catalog', 'game_avatar_items', 'avatar_items'];
  v_func text;
  v_candidate text;
  v_table text;
  v_price text;
  v_name text;
  v_slot boolean := false;
  v_updated boolean := false;
begin
  -- 실제 상점 함수(get_game_shop)가 어느 표를 읽는지 먼저 확인해 그 표를 가장 먼저 검사합니다.
  -- (48_new_item.sql 과 같은 방식 · 함수 본문 텍스트에서 표 이름을 찾습니다)
  select pg_get_functiondef(p.oid)
    into v_func
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public'
     and p.proname = 'get_game_shop'
   order by p.oid
   limit 1;

  if v_func is not null then
    foreach v_candidate in array v_order loop
      if position(v_candidate in v_func) > 0 then
        v_order := array[v_candidate] || array_remove(v_order, v_candidate);
        exit;
      end if;
    end loop;
  end if;

  foreach v_table in array v_order loop
    if to_regclass('public.' || v_table) is null then
      continue;
    end if;

    if not exists (
      select 1
      from information_schema.columns
      where table_schema = 'public'
        and table_name = v_table
        and column_name = 'id'
    ) then
      continue;
    end if;

    select column_name
      into v_price
      from information_schema.columns
     where table_schema = 'public'
       and table_name = v_table
       and column_name in ('price', 'cost', 'coin_price')
     order by array_position(array['price', 'cost', 'coin_price'], column_name)
     limit 1;

    if v_price is null then
      continue;
    end if;

    select column_name
      into v_name
      from information_schema.columns
     where table_schema = 'public'
       and table_name = v_table
       and column_name in ('name', 'title', 'label')
     order by array_position(array['name', 'title', 'label'], column_name)
     limit 1;

    v_slot := exists (
      select 1
      from information_schema.columns
      where table_schema = 'public'
        and table_name = v_table
        and column_name = 'slot'
    );

    v_updated := exists (
      select 1
      from information_schema.columns
      where table_schema = 'public'
        and table_name = v_table
        and column_name = 'updated_at'
    );

    return jsonb_build_object(
      'table', v_table,
      'price_column', v_price,
      'name_column', v_name,
      'has_slot', v_slot,
      'has_updated_at', v_updated
    );
  end loop;

  return null;
end;
$$;

revoke all on function public.game_avatar_price_layout()
from public, anon, authenticated;

-- 교사: 상점 품목 전체 목록 + 현재 가격
create or replace function public.teacher_get_shop_prices(
  p_code text
)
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
begin
  if not public.teacher_code_valid(p_code) then
    return jsonb_build_object('ok', false, 'message', '교사 코드가 맞지 않습니다.');
  end if;

  v_layout := public.game_avatar_price_layout();

  if v_layout is not null then
    v_table := v_layout ->> 'table';
    v_price_col := v_layout ->> 'price_column';
    v_name_expr := case
      when v_layout ->> 'name_column' is not null
        then format('t.%I', v_layout ->> 'name_column')
      else 't.id::text'
    end;
    v_extra := case
      when coalesce((v_layout ->> 'has_slot')::boolean, false)
        then ', ''slot'', t.slot'
      else ''
    end;

    execute format(
      $q$
      select coalesce(
        jsonb_agg(
          jsonb_build_object('id', t.id, 'name', %s, 'price', t.%I %s)
          order by t.id
        ),
        '[]'::jsonb
      )
      from public.%I t
      $q$,
      v_name_expr, v_price_col, v_extra, v_table
    )
    into v_avatar_items;
  end if;

  if to_regclass('public.game_chess_skin_catalog') is not null then
    select coalesce(
      jsonb_agg(
        jsonb_build_object(
          'id', c.id,
          'name', c.name,
          'price', c.price,
          'is_default', c.is_default,
          'active', c.active
        )
        order by c.is_default desc, c.id
      ),
      '[]'::jsonb
    )
    into v_chess
    from public.game_chess_skin_catalog c;
  end if;

  if to_regclass('public.game_card_skin_catalog') is not null then
    select coalesce(
      jsonb_agg(
        jsonb_build_object(
          'id', c.id,
          'name', c.name,
          'price', c.price,
          'is_default', c.is_default,
          'active', c.active
        )
        order by c.sort, c.id
      ),
      '[]'::jsonb
    )
    into v_card
    from public.game_card_skin_catalog c;
  end if;

  if to_regclass('public.game_shop_tools') is not null then
    select coalesce(
      jsonb_agg(
        jsonb_build_object(
          'id', t.id,
          'name', t.name,
          'price', t.price,
          'quantity', t.quantity
        )
        order by t.id
      ),
      '[]'::jsonb
    )
    into v_tools
    from public.game_shop_tools t;
  end if;

  return jsonb_build_object(
    'ok', true,
    'groups', jsonb_build_array(
      jsonb_build_object(
        'kind', 'avatar',
        'label', '꾸미기 아이템',
        'table', v_table,
        'items', coalesce(v_avatar_items, '[]'::jsonb)
      ),
      jsonb_build_object(
        'kind', 'chess_skin',
        'label', '체스 스킨',
        'items', coalesce(v_chess, '[]'::jsonb)
      ),
      jsonb_build_object(
        'kind', 'card_skin',
        'label', '카드 스킨',
        'items', coalesce(v_card, '[]'::jsonb)
      ),
      jsonb_build_object(
        'kind', 'tool',
        'label', '게임 도구',
        'items', coalesce(v_tools, '[]'::jsonb)
      )
    ),
    'checked_at', now()
  );
end;
$$;

revoke all on function public.teacher_get_shop_prices(text)
from public;

grant execute on function public.teacher_get_shop_prices(text)
to anon, authenticated;

-- 교사: 품목 하나의 가격 바꾸기
-- p_kind: 'avatar' | 'chess_skin' | 'card_skin' | 'tool'
create or replace function public.teacher_set_shop_price(
  p_code text,
  p_kind text,
  p_item_id text,
  p_price integer
)
returns jsonb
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
    v_set_extra := case
      when coalesce((v_layout ->> 'has_updated_at')::boolean, false)
        then ', updated_at = now()'
      else ''
    end;

    execute format(
      'select t.%I from public.%I t where t.id = $1',
      v_price_col, v_table
    )
    into v_old
    using p_item_id;

    execute format(
      'update public.%I t set %I = $1%s where t.id = $2',
      v_table, v_price_col, v_set_extra
    )
    using p_price, p_item_id;

    get diagnostics v_rows = row_count;

  elsif v_kind = 'chess_skin' then
    if to_regclass('public.game_chess_skin_catalog') is null then
      return jsonb_build_object('ok', false, 'message', '체스 스킨 표가 없습니다. 46번 SQL을 먼저 실행해 주세요.');
    end if;

    select price into v_old
    from public.game_chess_skin_catalog
    where id = p_item_id;

    update public.game_chess_skin_catalog
    set price = p_price
    where id = p_item_id;

    get diagnostics v_rows = row_count;

  elsif v_kind = 'card_skin' then
    if to_regclass('public.game_card_skin_catalog') is null then
      return jsonb_build_object('ok', false, 'message', '카드 스킨 표가 없습니다. 이 파일(50번)을 먼저 실행해 주세요.');
    end if;

    select price into v_old
    from public.game_card_skin_catalog
    where id = p_item_id;

    update public.game_card_skin_catalog
    set price = p_price
    where id = p_item_id;

    get diagnostics v_rows = row_count;

  elsif v_kind = 'tool' then
    if to_regclass('public.game_shop_tools') is null then
      return jsonb_build_object('ok', false, 'message', '게임 도구 표가 없습니다. 이 파일(50번)을 먼저 실행해 주세요.');
    end if;

    select price into v_old
    from public.game_shop_tools
    where id = p_item_id;

    update public.game_shop_tools
    set
      price = p_price,
      updated_at = now()
    where id = p_item_id;

    get diagnostics v_rows = row_count;

  else
    return jsonb_build_object('ok', false, 'message', '알 수 없는 품목 종류입니다.');
  end if;

  if v_rows = 0 then
    return jsonb_build_object('ok', false, 'message', '해당 아이템을 찾지 못했습니다.');
  end if;

  insert into public.game_shop_price_log (
    item_kind, item_id, old_price, new_price
  )
  values (
    v_kind, p_item_id, v_old, p_price
  );

  return jsonb_build_object(
    'ok', true,
    'kind', v_kind,
    'id', p_item_id,
    'old_price', v_old,
    'price', p_price
  );
end;
$$;

revoke all on function public.teacher_set_shop_price(text, text, text, integer)
from public;

grant execute on function public.teacher_set_shop_price(text, text, text, integer)
to anon, authenticated;

-- ------------------------------------------------------------
-- 3. 체스 스킨 5종 추가 (기존 5종은 그대로, 가격도 그대로)
--    화면 모양은 chess.html · chess-2.html 의 ChessSkins.register 에 들어 있습니다.
-- ------------------------------------------------------------

insert into public.game_chess_skin_catalog
  (id, name, price, preview, is_default, active)
values
  ('candy',  '캔디 팝',        10, '#FFC7DE', false, true),
  ('marble', '대리석 홀',      10, '#CBC8C1', false, true),
  ('retro',  '레트로 픽셀',    10, '#306230', false, true),
  ('cosmic', '코스믹 스페이스', 15, '#161A38', false, true),
  ('paper',  '종이 접기',      15, '#CBB995', false, true)
on conflict (id) do update
set
  name = excluded.name,
  preview = excluded.preview,
  active = excluded.active;

-- ------------------------------------------------------------
-- 4. 공용 무르기 도구 가격을 표에서 읽기
--    (47번 buy_undo_tools 와 같은 동작 · 가격/수량만 game_shop_tools 값 사용)
-- ------------------------------------------------------------

create or replace function public.buy_undo_tools(
  p_profile_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_coins integer;
  v_quantity integer;
  v_price integer := 20;
  v_add integer := 5;
begin
  select t.price, t.quantity
    into v_price, v_add
    from public.game_shop_tools t
   where t.id = 'undo5';

  v_price := coalesce(v_price, 20);
  v_add := coalesce(v_add, 5);

  select coins into v_coins
  from public.game_profiles
  where id = p_profile_id
  for update;

  if not found then
    raise exception 'PROFILE_NOT_FOUND';
  end if;

  if v_coins < v_price then
    raise exception 'NO_COINS';
  end if;

  update public.game_profiles
  set coins = coins - v_price,
      updated_at = now()
  where id = p_profile_id
  returning coins into v_coins;

  insert into public.game_undo_inventory (
    profile_id, quantity
  )
  values (p_profile_id, v_add)
  on conflict (profile_id)
  do update set
    quantity = game_undo_inventory.quantity + v_add,
    updated_at = now()
  returning quantity into v_quantity;

  insert into public.coin_transactions (
    profile_id, amount, reason
  )
  values (
    p_profile_id,
    -v_price,
    '공용 무르기 도구 ' || v_add || '개 구매'
  );

  return jsonb_build_object(
    'ok', true,
    'coins', v_coins,
    'quantity', v_quantity,
    'price', v_price
  );
end;
$$;

revoke all on function public.buy_undo_tools(uuid)
from public, anon;

grant execute on function public.buy_undo_tools(uuid)
to anon, authenticated;

-- 상점 화면에서 무르기 도구 가격을 보여 줄 때 쓰는 공개 조회
create or replace function public.get_shop_tool_prices()
returns jsonb
language sql
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'ok', true,
    'tools', coalesce(
      jsonb_agg(
        jsonb_build_object(
          'id', t.id,
          'name', t.name,
          'price', t.price,
          'quantity', t.quantity
        )
        order by t.id
      ),
      '[]'::jsonb
    )
  )
  from public.game_shop_tools t;
$$;

revoke all on function public.get_shop_tool_prices()
from public, anon;

grant execute on function public.get_shop_tool_prices()
to anon, authenticated;
