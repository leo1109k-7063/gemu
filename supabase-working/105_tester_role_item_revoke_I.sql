-- 105 / 등급(역할) 제한 아바타 아이템 — 권한 회수 시 즉시 해제 + 조회·랭킹·프로필 실시간 재검증
-- 증상: 테스터(또는 Developer) 권한이 있다가 사라진 계정에 Tester/Developer 등급 아이템이
--       상점·마이페이지·랭킹·프로필·전체 채팅·멀티 게임에 계속 장착·표시되던 버그.
-- 원인: 권한 회수는 game_tester_roles 행 삭제 / game_profiles.is_developer 해제만 하고
--       game_avatar_looks.avatar 에 남은 등급 제한 아이템을 건드리지 않았고,
--       조회 RPC(get_game_shop·_gemu_chat_profile·_gemu_mcl_profile·_gemu_mcl_view)도
--       저장된 avatar 를 현재 권한으로 다시 거르지 않았다.
-- 원칙: 소유 기록(game_avatar_owned)은 보존하고 장착(avatar)만 기본 부품으로 되돌린다.
--       정상 Tester/Developer 계정의 아이템과 일반 유료 아이템은 건드리지 않는다.
-- 실행 전제: 58, 61, 63, 67, 68, 72 적용. 재실행 안전.
BEGIN;
DO $check$ BEGIN
 IF to_regclass('public.game_tester_roles') IS NULL
    OR to_regclass('public.game_avatar_looks') IS NULL
    OR to_regprocedure('public._tester_avatar_id(text)') IS NULL
    OR to_regprocedure('public._dev_avatar_id(text)') IS NULL
    OR to_regprocedure('public.get_game_shop(uuid)') IS NULL THEN
  RAISE EXCEPTION 'Apply 58, 61, 63, 67, 68 before 105';
 END IF;
END $check$;

-- 1) 현재 권한 기준으로 등급 제한 아이템을 쓸 수 있는지 (아이디 기준, 소유까지 확인)
--    Tester 아이템: Tester 역할 또는 Developer(하위 호환) / Developer 아이템: Developer
CREATE OR REPLACE FUNCTION public._gemu_role_item_allowed(p_profile_id uuid, p_item_id text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public AS $$
 SELECT CASE
  WHEN p_profile_id IS NULL OR p_item_id IS NULL THEN true
  WHEN public._dev_avatar_id(p_item_id) THEN
   EXISTS(SELECT 1 FROM public.game_profiles WHERE id=p_profile_id AND is_developer IS TRUE)
   AND EXISTS(SELECT 1 FROM public.game_avatar_owned WHERE profile_id=p_profile_id AND item_id=p_item_id)
  WHEN public._tester_avatar_id(p_item_id) THEN
   (EXISTS(SELECT 1 FROM public.game_profiles WHERE id=p_profile_id AND is_developer IS TRUE)
    OR EXISTS(SELECT 1 FROM public.game_tester_roles WHERE profile_id=p_profile_id))
   AND EXISTS(SELECT 1 FROM public.game_avatar_owned WHERE profile_id=p_profile_id AND item_id=p_item_id)
  ELSE true END
$$;
REVOKE ALL ON FUNCTION public._gemu_role_item_allowed(uuid,text) FROM PUBLIC,anon,authenticated;

-- 2) 슬롯 기본 부품 id (58번 save_game_avatar 의 v_defaults 와 동일)
CREATE OR REPLACE FUNCTION public._gemu_role_item_default(p_slot text)
RETURNS text LANGUAGE sql IMMUTABLE AS $$
 SELECT CASE p_slot
  WHEN 'face' THEN 'face_round' WHEN 'hair' THEN 'hair_short' WHEN 'hat' THEN 'hat_none'
  WHEN 'eyes' THEN 'eyes_round' WHEN 'mouth' THEN 'mouth_smile' WHEN 'outfit' THEN 'outfit_tee'
  WHEN 'acc' THEN 'acc_none' WHEN 'pet' THEN 'pet_none' WHEN 'aura' THEN 'aura_none'
  WHEN 'bg' THEN 'bg_circle' ELSE NULL END
$$;
REVOKE ALL ON FUNCTION public._gemu_role_item_default(text) FROM PUBLIC,anon,authenticated;

-- 3) 아바타에서 지금 권한으로 쓸 수 없는 등급 제한 아이템을 슬롯 기본 부품으로 바꾼 사본
CREATE OR REPLACE FUNCTION public._gemu_sanitize_avatar(p_profile_id uuid, p_avatar jsonb)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public AS $$
 SELECT CASE WHEN p_avatar IS NULL OR jsonb_typeof(p_avatar) <> 'object' THEN p_avatar ELSE (
  SELECT coalesce(jsonb_object_agg(e.key,
    CASE WHEN (public._tester_avatar_id(e.value #>> '{}') OR public._dev_avatar_id(e.value #>> '{}'))
              AND NOT public._gemu_role_item_allowed(p_profile_id, e.value #>> '{}')
         THEN to_jsonb(public._gemu_role_item_default(e.key))
         ELSE e.value END), '{}'::jsonb)
  FROM jsonb_each(p_avatar) e
  WHERE NOT ((public._tester_avatar_id(e.value #>> '{}') OR public._dev_avatar_id(e.value #>> '{}'))
             AND NOT public._gemu_role_item_allowed(p_profile_id, e.value #>> '{}')
             AND public._gemu_role_item_default(e.key) IS NULL)
 ) END
$$;
REVOKE ALL ON FUNCTION public._gemu_sanitize_avatar(uuid,jsonb) FROM PUBLIC,anon,authenticated;

-- 4) 저장된 장착 상태에서 지금 권한으로 못 쓰는 등급 아이템을 즉시 기본 부품으로 되돌린다.
--    (권한이 아직 남은 등급 아이템이 있으면 기존 가드 트리거가 요구하는 트랜잭션 토큰을 세팅)
CREATE OR REPLACE FUNCTION public._gemu_clean_role_look(p_profile_id uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE v_old jsonb; v_new jsonb;
BEGIN
 IF p_profile_id IS NULL THEN RETURN false; END IF;
 SELECT avatar INTO v_old FROM public.game_avatar_looks WHERE profile_id=p_profile_id FOR UPDATE;
 IF NOT FOUND OR v_old IS NULL THEN RETURN false; END IF;
 v_new := public._gemu_sanitize_avatar(p_profile_id, v_old);
 IF v_new IS NOT DISTINCT FROM v_old THEN RETURN false; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_each_text(v_new) j WHERE public._tester_avatar_id(j.value)) THEN
  PERFORM set_config('gemu.tester_avatar_uid', p_profile_id::text, true);
 END IF;
 IF EXISTS(SELECT 1 FROM jsonb_each_text(v_new) j WHERE public._dev_avatar_id(j.value)) THEN
  PERFORM set_config('gemu.dev_avatar_uid', p_profile_id::text, true);
 END IF;
 UPDATE public.game_avatar_looks SET avatar=v_new, updated_at=now() WHERE profile_id=p_profile_id;
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION public._gemu_clean_role_look(uuid) FROM PUBLIC,anon,authenticated;

-- 5) 권한 회수 경로 어디서든(개발자 해제·Tester 지정 해제·개발자 코드 로그인/가입 시 다른 개발자 해제 등)
--    game_tester_roles DELETE / game_profiles.is_developer TRUE→FALSE 를 감지해 장착을 즉시 정리
CREATE OR REPLACE FUNCTION public._gemu_tester_role_revoke_clean()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
BEGIN
 PERFORM public._gemu_clean_role_look(OLD.profile_id);
 RETURN OLD;
END $$;
DROP TRIGGER IF EXISTS gemu_tester_role_revoke_clean ON public.game_tester_roles;
CREATE TRIGGER gemu_tester_role_revoke_clean
 AFTER DELETE ON public.game_tester_roles
 FOR EACH ROW EXECUTE FUNCTION public._gemu_tester_role_revoke_clean();

CREATE OR REPLACE FUNCTION public._gemu_developer_role_revoke_clean()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
BEGIN
 IF OLD.is_developer IS TRUE AND coalesce(NEW.is_developer,false) IS FALSE THEN
  PERFORM public._gemu_clean_role_look(NEW.id);
 END IF;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS gemu_developer_role_revoke_clean ON public.game_profiles;
CREATE TRIGGER gemu_developer_role_revoke_clean
 AFTER UPDATE OF is_developer ON public.game_profiles
 FOR EACH ROW EXECUTE FUNCTION public._gemu_developer_role_revoke_clean();

REVOKE ALL ON FUNCTION public._gemu_tester_role_revoke_clean(), public._gemu_developer_role_revoke_clean() FROM PUBLIC,anon,authenticated;

-- 6) 상점 조회(모든 꾸미기 표시의 기반): 아바타를 현재 권한으로 걸러서 돌려준다.
CREATE OR REPLACE FUNCTION public.get_game_shop(p_profile_id uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE p public.game_profiles%ROWTYPE; v_avatar jsonb; v_items jsonb; v_owned jsonb; v_xp integer:=0; v_level integer:=1;
BEGIN
 SELECT * INTO p FROM public.game_profiles WHERE id=p_profile_id;
 IF NOT FOUND THEN RETURN jsonb_build_object('ok',false,'message','계정을 찾을 수 없습니다.'); END IF;
 INSERT INTO public.game_avatar_looks(profile_id) VALUES(p.id) ON CONFLICT DO NOTHING;
 INSERT INTO public.game_avatar_owned(profile_id,item_id) SELECT p.id,id FROM public.game_avatar_catalog WHERE price=0 AND rarity NOT IN ('developer','tester') ON CONFLICT DO NOTHING;
 SELECT public._gemu_sanitize_avatar(p.id, avatar) INTO v_avatar FROM public.game_avatar_looks WHERE profile_id=p.id;
 BEGIN EXECUTE 'select coalesce(xp,0)::integer from public.game_profiles where id=$1' INTO v_xp USING p.id; EXCEPTION WHEN undefined_column THEN v_xp:=0; END;
 v_level:=CASE WHEN v_xp<10 THEN 1 WHEN v_xp<25 THEN 2 WHEN v_xp<45 THEN 3 WHEN v_xp<70 THEN 4 WHEN v_xp<100 THEN 5 WHEN v_xp<140 THEN 6 WHEN v_xp<190 THEN 7 WHEN v_xp<250 THEN 8 ELSE least(30,8+((v_xp-250)/50)) END;
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',c.id,'slot',c.slot,'name',c.name,'price',c.price,'rarity',c.rarity,'min_level',c.min_level,'owned',o.item_id IS NOT NULL,'locked',(o.item_id IS NULL AND c.min_level>v_level)) ORDER BY c.slot,c.sort,c.id),'[]'::jsonb) INTO v_items FROM public.game_avatar_catalog c LEFT JOIN public.game_avatar_owned o ON o.profile_id=p.id AND o.item_id=c.id WHERE c.active AND (c.price>0 OR o.item_id IS NOT NULL OR c.rarity IN ('developer','tester'));
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',c.id,'slot',c.slot) ORDER BY c.slot,c.sort,c.id),'[]'::jsonb) INTO v_owned FROM public.game_avatar_catalog c JOIN public.game_avatar_owned o ON o.profile_id=p.id AND o.item_id=c.id;
 RETURN jsonb_build_object('ok',true,'profile_id',p.id,'nickname',p.nickname,'coins',p.coins,'level',v_level,'avatar',v_avatar,'items',v_items,'wardrobe',v_owned);
END $$;

-- 7) 전체 채팅 프로필 아바타도 실시간 재검증
CREATE OR REPLACE FUNCTION public._gemu_chat_profile(p_uid uuid) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'pg_catalog', 'public' AS $function$
SELECT jsonb_build_object(
 'id', p.id,
 'nickname', p.nickname,
 'account_number', p.account_number::text,
 'is_developer', coalesce(p.is_developer, false),
 'is_teacher', coalesce(p.is_teacher, false),
 'is_tester', EXISTS(SELECT 1 FROM public.game_tester_roles t WHERE t.profile_id = p.id),
 'xp', coalesce(p.xp, 0)::bigint,
 'total_xp', coalesce(p.xp, 0)::bigint,
 'coins', coalesce(p.coins, 0)::bigint,
 'level', public._arcade_rank_level_20261209(coalesce(p.xp, 0)::bigint),
 'avatar', public._gemu_sanitize_avatar(p.id, coalesce((SELECT l.avatar FROM public.game_avatar_looks l WHERE l.profile_id = p.id), '{}'::jsonb))
) FROM public.game_profiles p WHERE p.id = p_uid;
$function$;

-- 8) 멀티 클래식 게임 프로필 아바타도 실시간 재검증
CREATE OR REPLACE FUNCTION public._gemu_mcl_profile(p_uid uuid) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'pg_catalog', 'public' AS $function$
SELECT jsonb_build_object(
 'id', p.id,
 'nickname', p.nickname,
 'avatar', CASE WHEN to_regclass('public.game_avatar_looks') IS NOT NULL
  THEN public._gemu_sanitize_avatar(p.id, coalesce((SELECT l.avatar FROM public.game_avatar_looks l WHERE l.profile_id = p.id), '{}'::jsonb))
  ELSE '{}'::jsonb END
) FROM public.game_profiles p WHERE p.id = p_uid;
$function$;

-- 8b) 멀티 클래식 게임 방 화면(입장 시 저장된 players 스냅샷 포함)의 아바타도 실시간 재검증
CREATE OR REPLACE FUNCTION public._gemu_mcl_view(p_room game_multi_classic_rooms, p_uid uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'pg_catalog', 'public' AS $function$
DECLARE v_idx int := public._gemu_mcl_member_index(p_room.players, p_uid); v_players jsonb; v_secret jsonb := coalesce(p_room.secret_state, '{}'::jsonb); v_pub jsonb := coalesce(p_room.public_state, '{}'::jsonb); v_hand jsonb := '[]'::jsonb; v_me jsonb := '{}'::jsonb; v_out jsonb;
BEGIN
 SELECT coalesce(jsonb_agg(jsonb_build_object(
 'id', e->>'id', 'nickname', coalesce(e->>'nickname', ''), 'avatar', public._gemu_sanitize_avatar(nullif(e->>'id','')::uuid, coalesce(e->'avatar', '{}'::jsonb)),
 'seat', coalesce((e->>'seat')::int, (t.ord - 1)::int), 'ready', coalesce((e->>'ready')::boolean, true), 'score', coalesce((e->>'score')::int, 0),
 'hand_count', CASE WHEN p_room.game = 'onecard' AND p_room.status <> 'waiting' THEN coalesce(jsonb_array_length(v_secret#>ARRAY['hands', e->>'id']), 0) ELSE coalesce((e->>'hand_count')::int, 0) END,
 'is_host', coalesce((e->>'is_host')::boolean, false), 'is_me', (e->>'id') = p_uid::text, 'left', coalesce((e->>'left')::boolean, false)
 ) ORDER BY coalesce((e->>'seat')::int, (t.ord - 1)::int)), '[]'::jsonb) INTO v_players
 FROM jsonb_array_elements(p_room.players) WITH ORDINALITY t(e, ord);
 IF v_idx >= 0 THEN v_me := v_players -> v_idx; END IF;
 v_out := jsonb_build_object('ok', true, 'id', p_room.id, 'code', p_room.code, 'game', p_room.game, 'status', p_room.status, 'host_id', p_room.host_id, 'is_host', p_room.host_id = p_uid, 'max_players', p_room.max_players,
 'you', jsonb_build_object('id', p_uid, 'seat', v_idx, 'nickname', coalesce(v_me->>'nickname', ''), 'is_host', p_room.host_id = p_uid),
 'players', v_players, 'public_state', v_pub, 'updated_at', p_room.updated_at, 'created_at', p_room.created_at);
 IF p_room.game = 'onecard' THEN
  IF v_idx >= 0 AND p_room.status <> 'waiting' THEN v_hand := coalesce(v_secret#>ARRAY['hands', p_uid::text], '[]'::jsonb); END IF;
  v_out := v_out || jsonb_build_object('hand', v_hand, 'deck_count', coalesce((v_pub->>'deck_count')::int, 0));
 END IF;
 RETURN v_out;
END $function$;

-- 9) 저장(장착) 경로: 보낸 아바타에서 지금 권한으로 못 쓰는 등급 아이템은 기본 부품으로 바꿔 저장한다.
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
 p_avatar := public._gemu_sanitize_avatar(p_profile_id, p_avatar);
 SELECT public._gemu_sanitize_avatar(p_profile_id, avatar) INTO v_old FROM public.game_avatar_looks WHERE profile_id=p_profile_id;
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

CREATE OR REPLACE FUNCTION public.save_game_avatar_dev_20261209(p_token text, p_profile_id uuid, p_avatar jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
BEGIN
 IF jsonb_typeof(p_avatar)='object' THEN p_avatar := public._gemu_sanitize_avatar(p_profile_id, p_avatar); END IF;
 IF EXISTS(SELECT 1 FROM jsonb_each_text(p_avatar) j WHERE public._dev_avatar_id(j.value)) THEN
  IF NOT coalesce(public._dev_avatar_allowed(p_token,p_profile_id),false) OR EXISTS(SELECT 1 FROM jsonb_each_text(p_avatar) j WHERE public._dev_avatar_id(j.value) AND NOT EXISTS(SELECT 1 FROM game_avatar_owned o WHERE o.profile_id=p_profile_id AND o.item_id=j.value)) THEN
   RETURN jsonb_build_object('ok',false,'message','이 아이템은 Developer만 살 수 있습니다');
  END IF;
  PERFORM set_config('gemu.dev_avatar_uid',p_profile_id::text,true);
 END IF;
 RETURN public.save_game_avatar(p_profile_id,p_avatar)::jsonb;
END $function$;

CREATE OR REPLACE FUNCTION public.save_game_avatar_roles_20261210(p_token text, p_profile_id uuid, p_avatar jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
BEGIN
 IF jsonb_typeof(p_avatar) IS DISTINCT FROM 'object' THEN RETURN jsonb_build_object('ok',false,'message','잘못된 아바타 데이터입니다'); END IF;
 p_avatar := public._gemu_sanitize_avatar(p_profile_id, p_avatar);
 IF EXISTS(SELECT 1 FROM jsonb_each_text(p_avatar) j WHERE public._tester_avatar_id(j.value)) THEN
  IF NOT public._tester_avatar_allowed(p_token,p_profile_id) OR EXISTS(SELECT 1 FROM jsonb_each_text(p_avatar) j WHERE public._tester_avatar_id(j.value) AND NOT EXISTS(SELECT 1 FROM game_avatar_owned o WHERE o.profile_id=p_profile_id AND o.item_id=j.value)) THEN
   RETURN jsonb_build_object('ok',false,'message','이 아이템은 Tester만 살 수 있습니다');
  END IF;
  PERFORM set_config('gemu.tester_avatar_uid',p_profile_id::text,true);
 END IF;
 RETURN public.save_game_avatar_dev_20261209(p_token,p_profile_id,p_avatar);
END $function$;

-- 10) 이미 남아 있는 계정 정리(소유 기록은 그대로, 장착만 정리). 정상 Tester/Developer 계정은 변화 없음.
DO $clean$
DECLARE v_id uuid; v_n integer := 0;
BEGIN
 FOR v_id IN SELECT profile_id FROM public.game_avatar_looks LOOP
  IF public._gemu_clean_role_look(v_id) THEN v_n := v_n + 1; END IF;
 END LOOP;
 RAISE NOTICE 'gemu 105: cleaned role-restricted avatar looks = %', v_n;
END $clean$;

NOTIFY pgrst, 'reload schema';
COMMIT;
