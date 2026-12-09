BEGIN;
-- 67: Developer inherits Tester avatar purchase and equip access. Requires 66.
CREATE OR REPLACE FUNCTION public._tester_avatar_allowed(p_token text,p_id uuid) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN RETURN coalesce(public._gemu_bank_user(p_token)=p_id,false) AND (EXISTS(SELECT 1 FROM game_tester_roles WHERE profile_id=p_id) OR EXISTS(SELECT 1 FROM game_profiles WHERE id=p_id AND is_developer IS TRUE)); EXCEPTION WHEN OTHERS THEN RETURN false; END $$;
CREATE OR REPLACE FUNCTION public._tester_avatar_guard() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN
 IF TG_TABLE_NAME='game_avatar_owned' THEN
  IF public._tester_avatar_id(NEW.item_id) AND (current_setting('gemu.tester_avatar_uid',true) IS DISTINCT FROM NEW.profile_id::text OR NOT (EXISTS(SELECT 1 FROM game_tester_roles WHERE profile_id=NEW.profile_id) OR EXISTS(SELECT 1 FROM game_profiles WHERE id=NEW.profile_id AND is_developer IS TRUE))) THEN RAISE EXCEPTION '이 아이템은 Tester만 살 수 있습니다'; END IF;
 ELSE
  IF EXISTS(SELECT 1 FROM jsonb_each_text(NEW.avatar) j WHERE public._tester_avatar_id(j.value) AND (current_setting('gemu.tester_avatar_uid',true) IS DISTINCT FROM NEW.profile_id::text OR NOT (EXISTS(SELECT 1 FROM game_tester_roles WHERE profile_id=NEW.profile_id) OR EXISTS(SELECT 1 FROM game_profiles WHERE id=NEW.profile_id AND is_developer IS TRUE)) OR NOT EXISTS(SELECT 1 FROM game_avatar_owned o WHERE o.profile_id=NEW.profile_id AND o.item_id=j.value))) THEN RAISE EXCEPTION '이 아이템은 Tester만 살 수 있습니다'; END IF;
 END IF; RETURN NEW; END $$;
REVOKE ALL ON FUNCTION public._tester_avatar_allowed(text,uuid),public._tester_avatar_guard() FROM PUBLIC,anon,authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
