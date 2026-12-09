BEGIN;
-- 66: requires 61, 62, 63. Does not modify existing ownership or prices.
DO $check$ DECLARE r record; BEGIN
 IF to_regclass('public.game_tester_roles') IS NULL THEN RAISE EXCEPTION 'Apply 63 first'; END IF;
 FOR r IN SELECT conname,pg_get_expr(conbin,conrelid) AS expr FROM pg_constraint
 WHERE conrelid='public.game_avatar_catalog'::regclass AND contype='c'
 AND pg_get_expr(conbin,conrelid) ~ '\mrarity\M' LOOP
  IF r.expr NOT LIKE '%tester%' THEN
   -- refuse to weaken mixed-column constraints
   IF r.expr ~ '\m(price|slot|min_level|active|id|sort|name)\M' THEN RAISE EXCEPTION 'Mixed rarity constraint: %',r.conname; END IF;
   EXECUTE format('ALTER TABLE public.game_avatar_catalog DROP CONSTRAINT %I',r.conname);
   EXECUTE format('ALTER TABLE public.game_avatar_catalog ADD CONSTRAINT %I CHECK ((%s) OR rarity = ''tester'')',r.conname,r.expr);
  END IF;
 END LOOP;
END $check$;
INSERT INTO public.game_avatar_catalog(id,slot,name,price,rarity,min_level,active,sort) VALUES
('acc_tester_alpha','acc','고글 α',0,'tester',1,true,100),
('acc_tablet_alpha','acc','태블릿 α',0,'tester',1,true,101),
('pet_bug_alpha','pet','버그 α',0,'tester',1,true,102),
('bg_404_alpha','bg','배경 α',0,'tester',1,true,103),
('aura_glitch_alpha','aura','오라 α',0,'tester',1,true,104),
('hair_bald_new','hair','대머리',30,'common',1,true,105),
('hair_heihachi','hair','헤이아치 머리',100,'rare',1,true,106),
('hair_pineapple','hair','파인애플 머리',100,'rare',1,true,107),
('hair_queue','hair','변발',80,'rare',1,true,108),
('hat_military_beret','hat','군대 베레모',100,'rare',1,true,109),
('hat_wide_brim','hat','넓은 챙모자',70,'common',1,true,110),
('mouth_matdongsan','mouth','맛동산 피는 입',60,'common',1,true,111),
('outfit_military','outfit','군복',120,'rare',1,true,112),
('outfit_patient','outfit','환자복',70,'common',1,true,113),
('acc_korean_bow','acc','국궁',120,'rare',1,true,114),
('acc_m40','acc','총(M40)',150,'rare',1,true,115),
('pet_hamster_new','pet','햄스터',100,'rare',1,true,116),
('aura_vibration','aura','진동 오라',180,'legend',1,true,117),
('bg_taegeuk','bg','태극기 배경',100,'rare',1,true,118),
('bg_indunggi','bg','인공기 배경',100,'rare',1,true,119)
ON CONFLICT(id) DO NOTHING;
CREATE OR REPLACE FUNCTION public._tester_avatar_id(p_id text) RETURNS boolean LANGUAGE sql IMMUTABLE AS $$ SELECT p_id IN ('acc_tester_alpha','acc_tablet_alpha','pet_bug_alpha','bg_404_alpha','aura_glitch_alpha') $$;
CREATE OR REPLACE FUNCTION public._tester_avatar_allowed(p_token text,p_id uuid) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN RETURN coalesce(public._gemu_bank_user(p_token)=p_id,false) AND EXISTS(SELECT 1 FROM game_tester_roles WHERE profile_id=p_id); EXCEPTION WHEN OTHERS THEN RETURN false; END $$;
CREATE OR REPLACE FUNCTION public._tester_avatar_guard() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN
 IF TG_TABLE_NAME='game_avatar_owned' THEN
  IF public._tester_avatar_id(NEW.item_id) AND (current_setting('gemu.tester_avatar_uid',true) IS DISTINCT FROM NEW.profile_id::text OR NOT EXISTS(SELECT 1 FROM game_tester_roles WHERE profile_id=NEW.profile_id)) THEN RAISE EXCEPTION '이 아이템은 Tester만 살 수 있습니다'; END IF;
 ELSE
  IF EXISTS(SELECT 1 FROM jsonb_each_text(NEW.avatar) j WHERE public._tester_avatar_id(j.value) AND (current_setting('gemu.tester_avatar_uid',true) IS DISTINCT FROM NEW.profile_id::text OR NOT EXISTS(SELECT 1 FROM game_tester_roles WHERE profile_id=NEW.profile_id) OR NOT EXISTS(SELECT 1 FROM game_avatar_owned o WHERE o.profile_id=NEW.profile_id AND o.item_id=j.value))) THEN RAISE EXCEPTION '이 아이템은 Tester만 살 수 있습니다'; END IF;
 END IF; RETURN NEW; END $$;
DROP TRIGGER IF EXISTS tester_avatar_owned_guard ON public.game_avatar_owned;
CREATE TRIGGER tester_avatar_owned_guard BEFORE INSERT OR UPDATE ON public.game_avatar_owned FOR EACH ROW EXECUTE FUNCTION public._tester_avatar_guard();
DROP TRIGGER IF EXISTS tester_avatar_looks_guard ON public.game_avatar_looks;
CREATE TRIGGER tester_avatar_looks_guard BEFORE INSERT OR UPDATE ON public.game_avatar_looks FOR EACH ROW EXECUTE FUNCTION public._tester_avatar_guard();
-- Based on user-supplied live get_game_shop and 62 fix. Keep response and level formula.
CREATE OR REPLACE FUNCTION public.get_game_shop(p_profile_id uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE p public.game_profiles%ROWTYPE; v_avatar jsonb; v_items jsonb; v_owned jsonb; v_xp integer:=0; v_level integer:=1;
BEGIN
 SELECT * INTO p FROM public.game_profiles WHERE id=p_profile_id;
 IF NOT FOUND THEN RETURN jsonb_build_object('ok',false,'message','계정을 찾을 수 없습니다.'); END IF;
 INSERT INTO public.game_avatar_looks(profile_id) VALUES(p.id) ON CONFLICT DO NOTHING;
 INSERT INTO public.game_avatar_owned(profile_id,item_id) SELECT p.id,id FROM public.game_avatar_catalog WHERE price=0 AND rarity NOT IN ('developer','tester') ON CONFLICT DO NOTHING;
 SELECT avatar INTO v_avatar FROM public.game_avatar_looks WHERE profile_id=p.id;
 BEGIN EXECUTE 'select coalesce(xp,0)::integer from public.game_profiles where id=$1' INTO v_xp USING p.id; EXCEPTION WHEN undefined_column THEN v_xp:=0; END;
 v_level:=CASE WHEN v_xp<10 THEN 1 WHEN v_xp<25 THEN 2 WHEN v_xp<45 THEN 3 WHEN v_xp<70 THEN 4 WHEN v_xp<100 THEN 5 WHEN v_xp<140 THEN 6 WHEN v_xp<190 THEN 7 WHEN v_xp<250 THEN 8 ELSE least(30,8+((v_xp-250)/50)) END;
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',c.id,'slot',c.slot,'name',c.name,'price',c.price,'rarity',c.rarity,'min_level',c.min_level,'owned',o.item_id IS NOT NULL,'locked',(o.item_id IS NULL AND c.min_level>v_level)) ORDER BY c.slot,c.sort,c.id),'[]'::jsonb) INTO v_items FROM public.game_avatar_catalog c LEFT JOIN public.game_avatar_owned o ON o.profile_id=p.id AND o.item_id=c.id WHERE c.active AND (c.price>0 OR o.item_id IS NOT NULL OR c.rarity IN ('developer','tester'));
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',c.id,'slot',c.slot) ORDER BY c.slot,c.sort,c.id),'[]'::jsonb) INTO v_owned FROM public.game_avatar_catalog c JOIN public.game_avatar_owned o ON o.profile_id=p.id AND o.item_id=c.id;
 RETURN jsonb_build_object('ok',true,'profile_id',p.id,'nickname',p.nickname,'coins',p.coins,'level',v_level,'avatar',v_avatar,'items',v_items,'wardrobe',v_owned);
END $$;
CREATE OR REPLACE FUNCTION public.get_game_shop_roles_20261210(p_token text,p_profile_id uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ DECLARE r jsonb; BEGIN
 r:=public.get_game_shop_dev_20261209(p_token,p_profile_id);
 RETURN r || jsonb_build_object('tester_allowed',public._tester_avatar_allowed(p_token,p_profile_id)); END $$;
CREATE OR REPLACE FUNCTION public.buy_game_avatar_item_roles_20261210(p_token text,p_profile_id uuid,p_item_id text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ DECLARE c game_avatar_catalog%ROWTYPE; balance integer; BEGIN
 IF NOT public._tester_avatar_id(p_item_id) THEN RETURN public.buy_game_avatar_item_dev_20261209(p_token,p_profile_id,p_item_id); END IF;
 IF NOT public._tester_avatar_allowed(p_token,p_profile_id) THEN RETURN jsonb_build_object('ok',false,'message','이 아이템은 Tester만 살 수 있습니다'); END IF;
 SELECT * INTO c FROM game_avatar_catalog WHERE id=p_item_id AND active;
 IF NOT FOUND THEN RETURN jsonb_build_object('ok',false,'message','판매 중이 아닙니다'); END IF;
 SELECT coins INTO balance FROM game_profiles WHERE id=p_profile_id FOR UPDATE;
 IF EXISTS(SELECT 1 FROM game_avatar_owned WHERE profile_id=p_profile_id AND item_id=p_item_id) THEN RETURN jsonb_build_object('ok',true,'coins',balance); END IF;
 IF balance<c.price THEN RETURN jsonb_build_object('ok',false,'message','코인 부족'); END IF;
 PERFORM set_config('gemu.tester_avatar_uid',p_profile_id::text,true);
 INSERT INTO game_avatar_owned(profile_id,item_id) VALUES(p_profile_id,p_item_id);
 UPDATE game_profiles SET coins=coins-c.price WHERE id=p_profile_id RETURNING coins INTO balance;
 RETURN jsonb_build_object('ok',true,'coins',balance); END $$;
CREATE OR REPLACE FUNCTION public.save_game_avatar_roles_20261210(p_token text,p_profile_id uuid,p_avatar jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN
 IF jsonb_typeof(p_avatar) IS DISTINCT FROM 'object' THEN RETURN jsonb_build_object('ok',false,'message','잘못된 아바타 데이터입니다'); END IF;
 IF EXISTS(SELECT 1 FROM jsonb_each_text(p_avatar) j WHERE public._tester_avatar_id(j.value)) THEN
  IF NOT public._tester_avatar_allowed(p_token,p_profile_id) OR EXISTS(SELECT 1 FROM jsonb_each_text(p_avatar) j WHERE public._tester_avatar_id(j.value) AND NOT EXISTS(SELECT 1 FROM game_avatar_owned o WHERE o.profile_id=p_profile_id AND o.item_id=j.value)) THEN RETURN jsonb_build_object('ok',false,'message','이 아이템은 Tester만 살 수 있습니다'); END IF;
  PERFORM set_config('gemu.tester_avatar_uid',p_profile_id::text,true);
 END IF;
 RETURN public.save_game_avatar_dev_20261209(p_token,p_profile_id,p_avatar); END $$;
REVOKE ALL ON FUNCTION public._tester_avatar_allowed(text,uuid),public._tester_avatar_guard() FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.get_game_shop_roles_20261210(text,uuid),public.buy_game_avatar_item_roles_20261210(text,uuid,text),public.save_game_avatar_roles_20261210(text,uuid,jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_game_shop_roles_20261210(text,uuid),public.buy_game_avatar_item_roles_20261210(text,uuid,text),public.save_game_avatar_roles_20261210(text,uuid,jsonb) TO anon,authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
