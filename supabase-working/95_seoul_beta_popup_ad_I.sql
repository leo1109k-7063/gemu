-- 게임놀이터 95 / 서울 맵 3D 탐험 베타테스트 홈 팝업 광고 등록
-- 은우 요청 "테스터 탭에서 경마, 주식 없애고 맵 탐험 광고로 베타테스트 모든 일반계정이 참여 가능하게 해"
-- 선행: 92(게임 팝업 광고 표 game_popup_ads · gemu_list_active_popup_ads · _popup_ad_safe_url)
--  · game_popup_ads 에 '서울 맵 3D 탐험 베타 오픈!' 광고 1건을 고정 id 로 INSERT.
--    같은 id 가 이미 있으면 ON CONFLICT DO NOTHING → 재실행 안전(개발자 관리 화면에서 수정·비활성한 값을 덮어쓰지 않음).
--  · 노출 페이지 home, priority 25(기존 stock-promo 신규 상장 20 · gambling-promo 도박 근절 10 보다 위),
--    hide_mode day(하루 안 보기 + 닫기), is_dark_pattern false, watch_seconds 0, skip_for_privileged false.
--  · cta_url './tester/seoul-world.html' — 92번 _popup_ad_safe_url 허용 규칙(./… , .. 없음)에 맞춘 상대경로.
--    index.html 기준으로 tester/seoul-world.html 로 이동한다.
--  · tester/seoul-world.html 은 인증 게이트가 없어 일반·비로그인 계정도 바로 체험할 수 있다.
--  · 기존 horse-racing.html · stock.html · 카지노/은행 등 서비스 페이지와 데이터는 건드리지 않는다.
BEGIN;
SELECT pg_advisory_xact_lock(691210,1);

/* ---------- 0. 선행 확인 ---------- */
DO $$ BEGIN
  IF to_regclass('public.game_popup_ads') IS NULL THEN RAISE EXCEPTION '92번 팝업 광고 SQL 먼저 실행'; END IF;
  IF to_regprocedure('public.gemu_list_active_popup_ads(text,text)') IS NULL THEN RAISE EXCEPTION '92번 팝업 광고 SQL 먼저 실행'; END IF;
  IF to_regprocedure('public._popup_ad_safe_url(text)') IS NULL THEN RAISE EXCEPTION '92번 팝업 광고 SQL 먼저 실행'; END IF;
  IF public._popup_ad_safe_url('./tester/seoul-world.html') IS DISTINCT FROM './tester/seoul-world.html' THEN
    RAISE EXCEPTION 'POPUP_AD_BAD_URL: cta_url 이 92번 안전 URL 규칙을 통과하지 못했습니다';
  END IF;
END $$;

/* ---------- 1. 서울 맵 3D 탐험 베타 광고 1건 ---------- */
INSERT INTO public.game_popup_ads (
  id, title, badge, subtitle, bullets, theme, media_type, media_url,
  cta_label, cta_url, pages, priority, hide_mode, active, start_at, end_at,
  is_dark_pattern, trap_url, watch_seconds, skip_for_privileged, hide_key_ver
) VALUES (
  'b3e7a1c2-5d95-4f0e-9a11-20261222b35e'::uuid,
  '서울 맵 3D 탐험 베타 오픈!',
  'BETA',
  '모든 회원이 지금 바로 체험할 수 있어요',
  jsonb_build_array(
    '서울 500×500 타일 3D 월드 자유 탐험',
    '상점 168종 스킨 갤러리 무료 테스트',
    'PC·모바일 가로/세로 모두 지원'
  ),
  'blue', 'none', NULL,
  '베타 참여하기', './tester/seoul-world.html', ARRAY['home']::text[],
  25, 'day', true, NULL, NULL,
  false, NULL, 0, false, 1
)
ON CONFLICT (id) DO NOTHING;

/* ---------- 확인용: 적용 직후 상태 ---------- */
SELECT id, title, badge, subtitle, bullets, theme, media_type, cta_label, cta_url,
       pages, priority, hide_mode, active, is_dark_pattern, trap_url,
       watch_seconds, skip_for_privileged, hide_key_ver, start_at, end_at
  FROM public.game_popup_ads
 WHERE id = 'b3e7a1c2-5d95-4f0e-9a11-20261222b35e'::uuid;

SELECT public.gemu_list_active_popup_ads('home', NULL) AS active_home_ads;

NOTIFY pgrst, 'reload schema';
COMMIT;
