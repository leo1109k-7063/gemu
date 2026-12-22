-- ============================================================
-- 97 / 비행기 착륙 3D — B747-8 Intercontinental · A380-800 추가 (기체 7종)
-- ------------------------------------------------------------
-- 실행 위치: Supabase Dashboard > SQL Editor (여러 번 실행해도 안전)
-- 선행: 51_landing3d_aircraft_rewards.sql
--
-- 이 파일이 하는 일
--   public.game_aircraft_catalog 에 보잉 최대 여객기 B747-8 Intercontinental(b747)과
--   에어버스 최대 여객기 A380-800(a380)을 추가합니다.
--     · b747  B747-8 Intercontinental  180코인 · 467석 · sort 5
--             2층 혹(어퍼덱) · 4발 GEnx-2B 쉐브론 엔진 · 보잉 요크 + 4엔진 EICAS
--     · a380  A380-800                 220코인 · 555석 · sort 6
--             완전 2층 풀더블덱 · 4발 Trent 900 엔진 · 에어버스 사이드스틱 + 4엔진 EICAS
--   기존 5종(a220·b737·a320·b787·b777)의 가격·보유 기록·51번 보상 함수는 건드리지 않습니다.
--
-- 주의
--   · 이미 있는 기체의 가격은 덮어쓰지 않습니다(교사가 바꾼 값 보존).
--     price 는 INSERT 때만 반영하고 ON CONFLICT UPDATE 에는 넣지 않습니다.
--   · 전용 새 함수·표는 없습니다. get_aircraft_catalog / buy_aircraft(51번)가
--     game_aircraft_catalog 를 그대로 읽으므로 새 행만 넣으면 상점·구매가 자동으로 켜집니다.
-- ============================================================

begin;

insert into public.game_aircraft_catalog
  (id, name, maker, price, description, seats, is_default, active, sort)
values
  ('b747', 'B747-8 Intercontinental', 'Boeing', 180, '2층 어퍼덱 점보제트 · 4발 엔진 · 요크와 4엔진 EICAS', 467, false, true, 5),
  ('a380', 'A380-800', 'Airbus', 220, '완전 2층 풀더블덱 세계 최대 여객기 · 4발 엔진 · 사이드스틱', 555, false, true, 6)
on conflict (id) do update
set
  name = excluded.name,
  maker = excluded.maker,
  description = excluded.description,
  seats = excluded.seats,
  is_default = excluded.is_default,
  active = excluded.active,
  sort = excluded.sort;

commit;

select id, name, maker, price, description, seats, is_default, active, sort
from public.game_aircraft_catalog
order by sort;
