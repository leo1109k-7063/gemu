BEGIN;
CREATE TABLE IF NOT EXISTS public.arcade_version_settings_20261209 (
 id integer PRIMARY KEY CHECK(id=1), version text NOT NULL DEFAULT '' CHECK(char_length(version)<=50), visible boolean NOT NULL DEFAULT false
);
INSERT INTO public.arcade_version_settings_20261209(id) VALUES(1) ON CONFLICT DO NOTHING;
CREATE TABLE IF NOT EXISTS public.arcade_update_logs_20261209 (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, version text NOT NULL CHECK(char_length(version) BETWEEN 1 AND 50),
 release_date date NOT NULL, title text NOT NULL CHECK(char_length(title) BETWEEN 1 AND 120), body text NOT NULL CHECK(char_length(body) BETWEEN 1 AND 10000)
);


-- 1.0.0 ~ 1.26.1 업데이트 로그 시드 (이미 같은 버전 로그가 있으면 건너뜀)
INSERT INTO public.arcade_update_logs_20261209(version,release_date,title,body)
SELECT v.version,v.release_date,v.title,v.body
FROM (VALUES
 (1,'1.0.0','2026-10-17'::date,'게임 놀이터 첫 구축 — 로그인·보안·관리자 도구',E'- Supabase 로그인과 계정 구조, game-api.js 첫 구성 (c5e449e~dbfdac7)
- 보안 1차: 교사·개발자 구분과 owner-tools.html·owner-tools.js
- 어드민 1차: 03_teacher_admin_controls.sql, 교사/개발자 관리 화면
- 버그 수정 1~5차와 대개편으로 로그인·홈·교사 화면 정리 (19a28ab, e6b1970)'),
 (2,'1.1.0','2026-10-17'::date,'개발자 센터·전용 탭과 코드 가이드',E'- 개발자 전용 탭 신설, index.html 전용 탭 구조 추가 (ed35047, e9b1395)
- developer-center.js 생성 (7d76935)
- code-guide.html 코드 안내 페이지 추가 (746018f)
- 홈 화면을 더미데이터로 분류하고 재정리 (3a5457e~0092083)'),
 (3,'1.2.0','2026-10-18'::date,'마이페이지와 꾸미기 상점, 코인 계정 연결',E'- me.html 마이페이지 공간 만들기 (d421143)
- shop.html 상점 구축, account-shop.js로 코인 계정 연결 (01489ac, 3e8e2e1)
- 꾸미기 상점으로 전환, 꾸미기 버그 수정 (6bedfe9, 8393912)'),
 (4,'1.3.0','2026-10-18'::date,'코인 로그·교사 코인 지급, 오목·루미큐브 온라인 대전',E'- 코인 로그 화면 추가: me.html·index.html·교사 페이지·game-api.js (dc96bb8, a0dfe58, 1a3b31a, 669f7a2)
- 교사 화면 코인 지급 기능 (b9f26b2, bd0e589)
- 오목 온라인 대전 지원 (326815b, c5c4bed), 루미큐브 스크립트 정리 (8b7e6e8)'),
 (5,'1.4.0','2026-10-19'::date,'클래식·레트로 게임 센터 오픈',E'- 클래식 게임 센터·레트로 게임 센터 페이지 신설 (a552ec9, eb83f75)
- 센터 게임 목록과 기능 구현 (199128d, 2b5c701)
- 팩맨 고스트 버그·퐁 조작 버그 수정 (a82183f, d1e702c)'),
 (6,'1.5.0','2026-10-19'::date,'오목 로컬·온라인 분리와 아이디어 제안함',E'- 오목을 컴퓨터 대전·로컬 2인·온라인으로 분리 (a0ea114, a1f932a, 981e161, 4ebe298)
- 아이디어 제안함 suggestions.html·teacher-suggestions.js 추가 (11e3979, d143cc7)
- 루미큐브와 개발자 센터 정리 (3ad79d3, 83ba010)'),
 (7,'1.6.0','2026-11-02'::date,'비행기 착륙 시뮬레이터와 고누 놀이',E'- 비행기 착륙시키기(랜딩 시뮬레이터)를 landing.html로 편입 (7b83317)
- 고누놀이 gonu.html 추가 (551254c)
- 클래식·레트로 센터 게임 목록 보강 (1d1beb9, ccdf1c7)'),
 (8,'1.7.0','2026-11-06'::date,'데이터베이스 재구축·계정 보안·보상 체계 (SQL 01~42)',E'- 01~02 초기 DB 리셋·핵심 스키마, 03 계정·닉네임 인증, 04 계정 보안·owner 도구
- 05~16 교사·개발자 코드 설정과 권한 점검, 18 교사 코인 지급 이력, 19 가입 축하 코인
- 21~23 게임 승리·오목·아케이드 보상, 24 홈 공지, 25 제안함, 26~31 체스 스킨·점자 학습·학습 기록
- 36~42 DB 점검·로그인·멀티 개발자 보강'),
 (9,'1.8.0','2026-11-07'::date,'아바타 꾸미기와 체스 스킨 상점, 되돌리기 도구',E'- avatar.js·avatar-parts.js 아바타 시스템 도입 (049a5bf, 2bdab26)
- 46_chessskin_inshop·47_undo_notfree, undo-tool.js 되돌리기 도구 (060ad58, 8001671, 79f5e5d)
- 착륙·고누 코인 지급 SQL 43~45 추가
- design.css·shop.html 디자인 정리 (9767288)'),
 (10,'1.9.0','2026-11-10'::date,'XP 시스템 — 게임 결과 XP 적립과 보상',E'- xp-loader.js·xp-rewards.js 추가 (d4b49af, 55d6db5)
- 게임 결과 XP 지급 SQL 48_give_gameresult_xp_k 추가 (3830712)
- 체스 화면 개편, chess.html을 chess-2.html로 정리 (6986741, 051e6e3)'),
 (11,'1.10.0','2026-11-13'::date,'체스 시뮬레이터와 체스 훈련 테스트',E'- chess-simulator.html 체스 시뮬레이터 추가 (6b4dfad)
- chess-helo-tuning.json·chess-training-test.html 훈련 테스트 (9fdf42d, fe8e2f5)
- developer-center.js 보강, 테트리스·체스 조정 (d6b7508, 0ea9163)'),
 (12,'1.11.0','2026-11-23'::date,'지하세계 under.html 편입',E'- 지하세계 페이지를 under.html로 정리해 사이트에 편입 (8c3581c, cf49043)'),
 (13,'1.12.0','2026-12-01'::date,'클래식 게임 센터 카드·보드 9종 추가',E'- 카드게임 4종(원카드·블랙잭·솔리테어·프리셀)과 보드게임 5종(체커·오셀로·커넥트4·배틀쉽·윷놀이) 추가, 코인·XP 보상 연동 (297ba1f)
- 윷놀이 출발 전 말 표시·깜빡임 안내, 판 크기 정리 (3ec4aca, c8c6cfd, 41dee6a)
- 배틀쉽 침몰 수 표시 수정·격자 대비 개선, 전적 카드 3열 그리드 (1d50465, 63ceab6)
- 보상 지급 실패 안내 문구와 캐시 버전 쿼리 정리 (8ff5ada, 734fe96)'),
 (14,'1.13.0','2026-12-01'::date,'상점 가격 교사 조정과 카드 스킨 10종',E'- 교사 가격 관리 화면 추가, 체스 스킨 5종·포커 카드 스킨 5종 (94cef99)
- 카드 스킨 설명·태그 정리, 캐시 충돌 방지용 자체 RPC (434bc0d, 3215ca8)
- 50 SQL 보강: 카탈로그 가격 열·updated_at 자동 감지·표 없을 때 안내 (460dc83)'),
 (15,'1.14.0','2026-12-02'::date,'비행기 착륙 3D — 공항 월드·기체 5종·조종실',E'- 1차: Three.js 공항 월드, 기체 5종, 조종실/외부 시점, 토잉·관제·보상 (498f342)
- 2차: 공항 시설·ILS·표지판 밀도, 기체별 조종실·도장, V1·MINIMUMS·FLARE 콜아웃, 타이어 연기 (2b65142)
- 3차: 유도로 이름·분기점 데이터화, 터미널 커튼월·스카이브리지, 스키드 마크·리버서·게이트 지상 지원 (98eca03)
- 조종실 계기 배치·전방 시야·모바일 390px 터치 UI 정리 (0c59455~a211717)'),
 (16,'1.15.0','2026-12-03'::date,'착륙 3D 안정화 — 충돌 판정과 조작 원문 복원',E'- 산·건물 충돌 판정 추가: 지형·터미널·관제탑·격납고를 통과하면 즉시 게임오버, 유도로가 건물을 우회 (02a07d6, 364c0a2)
- 모바일 조작 롤백과 e11f2b9 조작 계층 원문 이식 (b04a1e2, cf7da5f)
- 좌우 뱅크 부호·기수 회전각 라디안 버그 수정 (0fd40c2, a84eafd)
- 상시 흔들림 제거, 5기체 외형·보잉/에어버스 조종실, 앞유리 가림 긴급 수정 (7b069ae, 9f5d344)'),
 (17,'1.16.0','2026-12-04'::date,'착륙 3D 지형·기수 완성, 개발자 패 공개 툴, 교사 XP·아이템 등급',E'- 5기종 유선형 레이돔과 10개 공항 실제 지형(바다·강·산) 반영 (958f9ee, 3768c75)
- 개발자 카드·보드 상대 패·배치 공개 디버그 툴 (a356e61)
- 교사 XP 지급, 꾸미기 등급·필요 레벨(1~99) 조절, 신규 꾸미기 14종 (e87bc33, dd4ad34)
- 망원경 아이템 위치·크기 보정 (5b9ead1)'),
 (18,'1.17.0','2026-12-04'::date,'버스 운전 시뮬레이터 v1',E'- bus.html과 시뮬레이팅 센터·홈 연결 (f05e2e2)
- 모바일 세로/가로 HUD, 가로 2단 메뉴·멀티터치·ResizeObserver 동적 HUD
- 일시정지 시 교통카드 단말기 닫기 (2e900f6)'),
 (19,'1.18.0','2026-12-04'::date,'버스 v2 — 시간대·NPC·도시 시설',E'- 시간대 5종(출근·낮·하교·퇴근·야간)과 장소별 승객 수요, NPC 8종·인도 보행자 (0d05322)
- 신호등 4곳·노면 표시 50개·중앙버스차로, 정류장 규모별 디자인
- 경부고속도로 도심구간·한남대교 스타일 교량, 지하철 4개역·철도 건널목·터널
- 운전석 3D 계기판·객실, 3D 단말기 클릭 결제, PC 키 조작'),
 (20,'1.19.0','2026-12-05'::date,'버스 v3 — 신호등 284기·AI 교통·노선 6개',E'- 신호등 284기, AI 차량·버스·자전거·기차, 지하철 역사 (fcd8076)
- 왕복 8차로 고속도로 입체교차, 차고지, 정류장 5단계, 노선 6개, 차종 4종, 도시 맵 보기, 하차벨
- 운전석 실내 마감·차종별 계기판/시야, 저사양 자동 품질, 모바일 세로 화면 보정 (3051771~140356f)'),
 (21,'1.20.0','2026-12-05'::date,'버스 v4 — 맵 3배 확대·비정형 도로망',E'- 맵 3배 확대와 비정형 도로망, 지하철 3노선 18역, 랜드마크 8곳, 열차 4종 (5aca28a)'),
 (22,'1.21.0','2026-12-06'::date,'버스 v5~v6 — 도보·실내 개편, 구불구불 지하철과 골목 미로',E'- v5.0: 도로·IC·지하철·도보/실내·모바일 UI 전면 개편 (c6f5cc9)
- v5.0.1: 실내 조명·역명판 방향·입간판 배치 보정 (cf2db68)
- v6.0: 대전 1호선식 구불구불 지하철, 대림/명동 4m 골목 미로, 경인로변 불규칙 동네, 계획구역 직각 격자 (5d0f064)'),
 (23,'1.22.0','2026-12-08'::date,'착륙 3D 완성도 보정과 상점 꾸미기 미리보기',E'- 착륙 HUD·기체 외형·물리·시야 보정 (88a88c0~8acce2f)
- 상점 꾸미기 미리보기에 체스 스킨 추가 (c4e01b8, 08f798b, 522ce49)
- 개발자 코드 가이드 보강 (05a0b35)'),
 (24,'1.23.0','2026-12-09'::date,'뉴 브랜드 — 아케이드로 리브랜딩 & 은행 v1',E'- 게임 놀이터에서 아케이드로 이름 변경, 전 페이지 캐시 버전 정리 (5ddd5af)
- 좁은 화면에서 홈의 상점·은행 카드를 나란히 배치 (5ddd5af)
- 은행 v1: 입금·출금·송금·매일 이자 화면과 bank.js, 홈·마이페이지·상점 연결 (0adc900, f7900e8)'),
 (25,'1.24.0','2026-12-09'::date,'은행 v2 — 대출·상환·일일 금리 관리',E'- 대출·상환·일일 금리 관리와 전체 계정 송금 목록 추가 (0095160)
- 54_arcade_bank_loans_rates_I.sql, bank-v2-api.js, 개발자 은행 도구 (0095160)'),
 (26,'1.25.0','2026-12-09'::date,'교사 코드 비밀번호 재설정',E'- 로그인 화면에 비밀번호 재설정 폼과 password-reset.js 추가 (47458af)
- 55_teacher_password_reset_I.sql로 교사 코드 확인 후 재설정 (47458af)'),
 (27,'1.25.1','2026-12-09'::date,'비밀번호 재설정 폼이 항상 보이던 문제 수정',E'- .new-card form flex 규칙이 hidden을 덮어써 재설정 폼이 늘 보이던 문제 수정 (0bdc8ed)'),
 (28,'1.26.0','2026-12-09'::date,'자가 비밀번호 변경과 이전 비밀번호 24시간 복구',E'- password-recovery.html·self-password.js·56_self_password_change_I.sql 추가 (6cf0b74)
- 직접 비밀번호 변경, 이전 비밀번호로 24시간 안에 되돌리기 (6cf0b74)'),
 (29,'1.26.1','2026-12-09'::date,'me.html 홈에서 다시 로그인 버튼 노출 수정',E'- 조건부 홈에서 다시 로그인 버튼이 .btn display 규칙에 덮여 항상 보이던 문제 수정 (99cdca1)')
) AS v(ord,version,release_date,title,body)
WHERE NOT EXISTS (SELECT 1 FROM public.arcade_update_logs_20261209 l WHERE l.version=v.version)
ORDER BY v.ord;

-- 현재 버전을 1.26.1로 등록하고 홈 표시를 켠다 (관리자가 이미 값을 넣었다면 그대로 둔다)
UPDATE public.arcade_version_settings_20261209 SET version='1.26.1',visible=true WHERE id=1 AND btrim(version)='';

ALTER TABLE public.arcade_version_settings_20261209 ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.arcade_update_logs_20261209 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.arcade_version_settings_20261209, public.arcade_update_logs_20261209 FROM PUBLIC, anon, authenticated;
CREATE OR REPLACE FUNCTION public.arcade_version_read_20261209(p_logs boolean DEFAULT false)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public AS $$
 SELECT jsonb_build_object('ok',true,'version',s.version,'visible',s.visible,'logs',CASE WHEN p_logs THEN
 (SELECT coalesce(jsonb_agg(to_jsonb(l) ORDER BY l.release_date DESC,
 (CASE WHEN l.version ~ '^[0-9]{1,3}(\.[0-9]{1,3}){0,3}$' THEN string_to_array(l.version,'.')::int[] END) DESC NULLS LAST,l.id DESC),'[]'::jsonb)
 FROM public.arcade_update_logs_20261209 l) ELSE '[]'::jsonb END)
 FROM public.arcade_version_settings_20261209 s WHERE id=1;
$$;
CREATE OR REPLACE FUNCTION public.arcade_version_manage_20261209(p_code text,p_action text,p_data jsonb DEFAULT '{}'::jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,extensions AS $$
DECLARE v text; t text; b text; d date; log_id bigint;
BEGIN
 IF p_code IS NULL OR length(p_code)>128 OR public.teacher_code_valid(p_code) IS DISTINCT FROM true THEN
  RETURN jsonb_build_object('ok',false,'message','교사 코드가 올바르지 않습니다.');
 END IF;
 IF p_action='settings' THEN
  v:=btrim(coalesce(p_data->>'version',''));
  IF length(v)>50 OR (coalesce((p_data->>'visible')::boolean,false) AND v='') THEN RAISE EXCEPTION '버전을 확인하세요.'; END IF;
  UPDATE public.arcade_version_settings_20261209 SET version=v,visible=coalesce((p_data->>'visible')::boolean,false) WHERE id=1;
 ELSIF p_action='save' THEN
  v:=btrim(coalesce(p_data->>'version','')); t:=btrim(coalesce(p_data->>'title','')); b:=btrim(coalesce(p_data->>'body','')); d:=(p_data->>'release_date')::date; log_id:=(p_data->>'id')::bigint;
  IF length(v) NOT BETWEEN 1 AND 50 OR length(t) NOT BETWEEN 1 AND 120 OR length(b) NOT BETWEEN 1 AND 10000 OR d IS NULL THEN RAISE EXCEPTION '로그 입력값을 확인하세요.'; END IF;
  IF log_id IS NULL THEN INSERT INTO public.arcade_update_logs_20261209(version,release_date,title,body) VALUES(v,d,t,b);
  ELSE UPDATE public.arcade_update_logs_20261209 SET version=v,release_date=d,title=t,body=b WHERE id=log_id; IF NOT FOUND THEN RAISE EXCEPTION '로그를 찾지 못했습니다.'; END IF; END IF;
 ELSIF p_action='delete' THEN
  DELETE FROM public.arcade_update_logs_20261209 WHERE id=(p_data->>'id')::bigint;
 ELSIF p_action IS DISTINCT FROM 'read' THEN RAISE EXCEPTION '지원하지 않는 요청입니다.';
 END IF;
 RETURN public.arcade_version_read_20261209(true);
END; $$;
REVOKE ALL ON FUNCTION public.arcade_version_read_20261209(boolean), public.arcade_version_manage_20261209(text,text,jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.arcade_version_read_20261209(boolean), public.arcade_version_manage_20261209(text,text,jsonb) TO anon, authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
