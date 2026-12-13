BEGIN;
-- 71: 아바타 꾸미기 14종 추가. 기존 아이템의 ID·가격·등급은 건드리지 않는다(ON CONFLICT DO NOTHING).
-- 실행 전제: 61(개발자)·63(테스터)·67(아바타 19종)이 이미 적용돼 있어야 한다.
DO $check$ DECLARE n integer; BEGIN
 IF to_regclass('public.game_avatar_catalog') IS NULL THEN RAISE EXCEPTION 'Apply avatar catalog first'; END IF;
 SELECT count(*) INTO n FROM public.game_avatar_catalog WHERE id IN (
  'acc_korean_bow','acc_m40','pet_hamster_new','pet_bug_alpha','bg_taegeuk','eyes_dev');
 IF n < 6 THEN RAISE EXCEPTION 'Apply 67 first (found % of 6 base items)', n; END IF;
END $check$;
INSERT INTO public.game_avatar_catalog(id,slot,name,price,rarity,min_level,active,sort) VALUES
('hair_mohawk_71','hair','모히칸 머리',100,'rare',1,true,200),
('eyes_star_hetero_71','eyes','오드아이',100,'rare',1,true,200),
('outfit_durumagi_71','outfit','두루마기',120,'rare',1,true,200),
('outfit_air_captain_71','outfit','기장 옷',130,'rare',1,true,201),
('outfit_rail_driver_71','outfit','기관사 옷',130,'rare',1,true,202),
('acc_sergeant_patch_71','acc','병장 패치',90,'rare',1,true,200),
('acc_mascon_key_71','acc','마스콘 키',110,'rare',1,true,201),
('acc_captain_epaulet_71','acc','기장 견장',120,'rare',1,true,202),
('hat_air_captain_71','hat','기장 모자',110,'rare',1,true,200),
('hat_rail_driver_71','hat','기관사 모자',110,'rare',1,true,201),
('pet_lizard_71','pet','도마뱀',100,'rare',1,true,200),
('aura_money_rain_71','aura','돈비 오라',180,'legend',1,true,200),
('bg_stock_chart_71','bg','주가 차트 배경',110,'rare',1,true,200),
('bg_windows_error_71','bg','윈도우 오류 배경',110,'rare',1,true,201)
ON CONFLICT(id) DO NOTHING;
COMMIT;
