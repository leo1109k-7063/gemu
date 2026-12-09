-- 56: repair existing avatar slots, preserve ownership and prices.
BEGIN;
DO $check$
BEGIN
 IF (SELECT count(*) FROM public.game_avatar_catalog WHERE (id,slot) IN (
 ('face_round','face'),('hair_short','hair'),('hat_none','hat'),('eyes_round','eyes'),
 ('mouth_smile','mouth'),('outfit_tee','outfit'),('acc_none','acc'),('pet_none','pet'),
 ('aura_none','aura'),('bg_circle','bg')) AND price=0 AND active) <> 10 THEN
 RAISE EXCEPTION 'Missing or non-free default avatar item; patch rolled back';
 END IF;
END;
$check$;
UPDATE public.game_avatar_catalog SET slot='hat'
WHERE slot='acc' AND id IN ('acc_cap','acc_hat_chick','acc_hat_frog',
'acc_hat_cat','acc_hat_bear','acc_hat_rabbit','acc_hat_dino','acc_halo','acc_crown');

-- Preserve old equipped hats. Keep an existing non-default hat if present.
UPDATE public.game_avatar_looks l
SET avatar = l.avatar || jsonb_build_object(
 'hat', CASE WHEN coalesce(l.avatar->>'hat','hat_none')='hat_none'
 THEN l.avatar->>'acc' ELSE l.avatar->>'hat' END,
 'acc','acc_none'), updated_at=now()
WHERE l.avatar->>'acc' IN ('acc_cap','acc_hat_chick','acc_hat_frog',
'acc_hat_cat','acc_hat_bear','acc_hat_rabbit','acc_hat_dino','acc_halo','acc_crown');

CREATE OR REPLACE FUNCTION public.save_game_avatar(p_profile_id uuid, p_avatar jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
 v_slot text;
 v_id text;
 v_old jsonb;
 v_out jsonb := '{}'::jsonb;
 v_defaults jsonb := '{"face":"face_round","hair":"hair_short","hat":"hat_none","eyes":"eyes_round","mouth":"mouth_smile","outfit":"outfit_tee","acc":"acc_none","pet":"pet_none","aura":"aura_none","bg":"bg_circle"}'::jsonb;
BEGIN
 IF NOT EXISTS (SELECT 1 FROM public.game_profiles WHERE id=p_profile_id) THEN
  RETURN jsonb_build_object('ok',false,'message','계정을 찾을 수 없습니다.');
 END IF;
 IF p_avatar IS NULL OR jsonb_typeof(p_avatar) <> 'object' THEN
  RETURN jsonb_build_object('ok',false,'message','잘못된 아바타 데이터입니다.');
 END IF;
 SELECT avatar INTO v_old FROM public.game_avatar_looks WHERE profile_id=p_profile_id;
 FOREACH v_slot IN ARRAY ARRAY['face','hair','hat','eyes','mouth','outfit','acc','pet','aura','bg'] LOOP
  v_id := coalesce(p_avatar->>v_slot,v_old->>v_slot,v_defaults->>v_slot);
  IF NOT EXISTS (SELECT 1 FROM public.game_avatar_catalog c
   WHERE c.id=v_id AND c.slot=v_slot AND (
    EXISTS (SELECT 1 FROM public.game_avatar_owned o WHERE o.item_id=c.id AND o.profile_id=p_profile_id)
    OR (c.price=0 AND c.active))) THEN
   RETURN jsonb_build_object('ok',false,'message','가지고 있지 않거나 분류가 맞지 않는 부품입니다.','slot',v_slot,'item_id',v_id);
  END IF;
  v_out := v_out || jsonb_build_object(v_slot,v_id);
 END LOOP;
 INSERT INTO public.game_avatar_owned(profile_id,item_id)
 SELECT p_profile_id,c.id FROM public.game_avatar_catalog c
 WHERE c.price=0 AND c.active AND v_out->>c.slot=c.id
 ON CONFLICT DO NOTHING;
 INSERT INTO public.game_avatar_looks(profile_id,avatar,updated_at)
 VALUES(p_profile_id,v_out,now())
 ON CONFLICT(profile_id) DO UPDATE SET avatar=excluded.avatar,updated_at=now();
 RETURN jsonb_build_object('ok',true,'avatar',v_out);
END;
$function$;
NOTIFY pgrst, 'reload schema';
COMMIT;
