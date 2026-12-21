-- ============================================================
-- 81 / 크리스마스 시즌 포커 카드 스킨 3종 추가
-- ------------------------------------------------------------
-- 실행 위치: Supabase Dashboard > SQL Editor (여러 번 실행해도 안전)
-- 선행: 50_shop_teacher_price_and_card_skins.sql
--
-- 이 파일이 하는 일
--   public.game_card_skin_catalog 에 크리스마스 카드 스킨 3종을 등록합니다.
--     · xmas_santa  (산타 벨벳)   12코인 · 딥 레드·에메랄드 테이블, 금박 홀리/산타 벨트
--     · xmas_snow   (화이트 스노우) 12코인 · 겨울 밤 아이스 블루, 서리 눈꽃/눈송이 결정
--     · xmas_ginger (진저 쿠키)    15코인 · 코코아·오븐 테이블, 캔디케인/진저브레드
--   기존 스킨 5종(classic·royal·sakura·cyber·vintage·holo)은 건드리지 않습니다.
--
-- 주의
--   · 이미 있는 스킨의 가격은 덮어쓰지 않습니다(교사가 바꾼 값 보존).
--     price 는 INSERT 때만 반영하고 ON CONFLICT UPDATE 에는 넣지 않습니다.
--   · 화면 모양(CSS)은 assets/css/card-skins.css, 목록은 assets/js/card-skins-data.js 에 있습니다.
-- ============================================================

begin;

insert into public.game_card_skin_catalog
  (id, name, price, preview, is_default, active, sort)
values
  ('xmas_santa',  '산타 벨벳',   12, '#8f1d24', false, true, 6),
  ('xmas_snow',   '화이트 스노우', 12, '#cfeaff', false, true, 7),
  ('xmas_ginger', '진저 쿠키',   15, '#f5d7a8', false, true, 8)
on conflict (id) do update
set
  name = excluded.name,
  preview = excluded.preview,
  active = excluded.active,
  sort = excluded.sort;

notify pgrst, 'reload schema';

commit;
