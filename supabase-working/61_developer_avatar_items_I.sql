BEGIN;
-- Preserve existing check expression and extend only rarity checks.
DO $$ DECLARE r record; BEGIN
 FOR r IN SELECT conname, pg_get_expr(conbin,conrelid) AS expr FROM pg_constraint WHERE conrelid='public.game_avatar_catalog'::regclass AND contype='c' AND pg_get_expr(conbin,conrelid) ~ '\mrarity\M' LOOP
 EXECUTE format('ALTER TABLE public.game_avatar_catalog DROP CONSTRAINT %I',r.conname);
 EXECUTE format('ALTER TABLE public.game_avatar_catalog ADD CONSTRAINT %I CHECK ((%s) OR rarity = ''developer'')',r.conname,r.expr);
 END LOOP;
END $$;
INSERT INTO public.game_avatar_catalog(id,slot,name,price,rarity,min_level,active,sort) VALUES
('eyes_dev','eyes','Dev의 눈',0,'developer',1,true,90),('outfit_dev','outfit','Dev의 후드',0,'developer',1,true,90),('acc_dev','acc','Dev의 마우스',0,'developer',1,true,90),('pet_dev','pet','Dev의 펫',0,'developer',1,true,90),('aura_dev','aura','Dev의 오라',0,'developer',1,true,90),('bg_dev','bg','Dev의 배경',0,'developer',1,true,90) ON CONFLICT(id) DO NOTHING;
CREATE OR REPLACE FUNCTION public._dev_avatar_id(p_id text) RETURNS boolean LANGUAGE sql IMMUTABLE AS $$ SELECT p_id IN ('eyes_dev','outfit_dev','acc_dev','pet_dev','aura_dev','bg_dev') $$;
CREATE OR REPLACE FUNCTION public._dev_avatar_allowed(p_token text,p_id uuid) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN RETURN public._gemu_bank_user(p_token)=p_id AND EXISTS(SELECT 1 FROM game_profiles WHERE id=p_id AND is_developer IS TRUE); EXCEPTION WHEN OTHERS THEN RETURN false; END $$;
CREATE OR REPLACE FUNCTION public._dev_avatar_guard() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN
 IF TG_TABLE_NAME='game_avatar_owned' THEN
 IF public._dev_avatar_id(NEW.item_id) AND (current_setting('gemu.dev_avatar_uid',true) IS DISTINCT FROM NEW.profile_id::text OR NOT EXISTS(SELECT 1 FROM game_profiles WHERE id=NEW.profile_id AND is_developer IS TRUE)) THEN RETURN NULL; END IF;
 ELSE
 IF EXISTS(SELECT 1 FROM jsonb_each_text(NEW.avatar) j WHERE public._dev_avatar_id(j.value) AND (current_setting('gemu.dev_avatar_uid',true) IS DISTINCT FROM NEW.profile_id::text OR NOT EXISTS(SELECT 1 FROM game_avatar_owned o WHERE o.profile_id=NEW.profile_id AND o.item_id=j.value))) THEN RAISE EXCEPTION '이 아이템은 Developer만 살 수 있습니다'; END IF;
 END IF; RETURN NEW; END $$;
DROP TRIGGER IF EXISTS dev_avatar_owned_guard ON public.game_avatar_owned;
CREATE TRIGGER dev_avatar_owned_guard BEFORE INSERT OR UPDATE ON public.game_avatar_owned FOR EACH ROW EXECUTE FUNCTION public._dev_avatar_guard();
DROP TRIGGER IF EXISTS dev_avatar_looks_guard ON public.game_avatar_looks;
CREATE TRIGGER dev_avatar_looks_guard BEFORE INSERT OR UPDATE ON public.game_avatar_looks FOR EACH ROW EXECUTE FUNCTION public._dev_avatar_guard();
CREATE OR REPLACE FUNCTION public.get_game_shop_dev_20261209(p_token text,p_profile_id uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ DECLARE r jsonb; BEGIN
 r:=public.get_game_shop(p_profile_id)::jsonb;
 r:=jsonb_set(r,'{wardrobe}',coalesce((SELECT jsonb_agg(j) FROM jsonb_array_elements(coalesce(r->'wardrobe','[]'::jsonb)) j WHERE NOT public._dev_avatar_id(j->>'id') OR EXISTS(SELECT 1 FROM game_avatar_owned o WHERE o.profile_id=p_profile_id AND o.item_id=j->>'id')),'[]'::jsonb));
 RETURN r || jsonb_build_object('developer_allowed',coalesce(public._dev_avatar_allowed(p_token,p_profile_id),false)); END $$;
CREATE OR REPLACE FUNCTION public.buy_game_avatar_item_dev_20261209(p_token text,p_profile_id uuid,p_item_id text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ DECLARE c game_avatar_catalog%ROWTYPE; balance integer; BEGIN
 IF NOT public._dev_avatar_id(p_item_id) THEN RETURN public.buy_game_avatar_item(p_profile_id,p_item_id)::jsonb; END IF;
 IF NOT coalesce(public._dev_avatar_allowed(p_token,p_profile_id),false) THEN RETURN jsonb_build_object('ok',false,'message','이 아이템은 Developer만 살 수 있습니다'); END IF;
 PERFORM set_config('gemu.dev_avatar_uid',p_profile_id::text,true);
 SELECT * INTO c FROM game_avatar_catalog WHERE id=p_item_id AND active;
 IF NOT FOUND THEN RETURN jsonb_build_object('ok',false,'message','판매 중이 아닙니다'); END IF;
 SELECT coins INTO balance FROM game_profiles WHERE id=p_profile_id FOR UPDATE;
 IF EXISTS(SELECT 1 FROM game_avatar_owned WHERE profile_id=p_profile_id AND item_id=p_item_id) THEN RETURN jsonb_build_object('ok',true,'coins',balance); END IF;
 IF balance<c.price THEN RETURN jsonb_build_object('ok',false,'message','코인 부족'); END IF;
 INSERT INTO game_avatar_owned(profile_id,item_id) VALUES(p_profile_id,p_item_id);
 UPDATE game_profiles SET coins=coins-c.price WHERE id=p_profile_id RETURNING coins INTO balance;
 RETURN jsonb_build_object('ok',true,'coins',balance); END $$;
CREATE OR REPLACE FUNCTION public.save_game_avatar_dev_20261209(p_token text,p_profile_id uuid,p_avatar jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN
 IF EXISTS(SELECT 1 FROM jsonb_each_text(p_avatar) j WHERE public._dev_avatar_id(j.value)) THEN
 IF NOT coalesce(public._dev_avatar_allowed(p_token,p_profile_id),false) OR EXISTS(SELECT 1 FROM jsonb_each_text(p_avatar) j WHERE public._dev_avatar_id(j.value) AND NOT EXISTS(SELECT 1 FROM game_avatar_owned o WHERE o.profile_id=p_profile_id AND o.item_id=j.value)) THEN RETURN jsonb_build_object('ok',false,'message','이 아이템은 Developer만 살 수 있습니다'); END IF;
 PERFORM set_config('gemu.dev_avatar_uid',p_profile_id::text,true); END IF;
 RETURN public.save_game_avatar(p_profile_id,p_avatar)::jsonb; END $$;
REVOKE ALL ON FUNCTION public._dev_avatar_allowed(text,uuid),public._dev_avatar_guard() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.get_game_shop_dev_20261209(text,uuid),public.buy_game_avatar_item_dev_20261209(text,uuid,text),public.save_game_avatar_dev_20261209(text,uuid,jsonb) TO anon,authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
