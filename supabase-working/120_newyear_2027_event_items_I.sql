-- 120 / 본 서버 전용: 2027 정미년(丁未年) 신정 이벤트 아이템 4종 — event 등급 · 상점 구매 불가 · newyear-2027.html 전용 무료 지급
--   1) game_avatar_catalog 에 event 등급 4종 등록 (가격 0, rarity 'event')
--   2) rarity CHECK 제약에 'event' 만 안전하게 추가 (기존 값 보존)
--   3) get_game_shop: event 를 무료 자동 지급 대상에서 제외 / 판매 목록에도 비노출(보유 시에만 표시)
--   4) save_game_avatar: event 아이템은 보유(owned) 시에만 장착 허용 (미보유 장착 차단)
--   5) buy_game_avatar_item: event 아이템 구매 시도 명시적 차단
--   6) gemu_claim_newyear_2027(p_token) — 2027-01-01 00:00:00+09 이상 ~ 2027-01-02 00:00:00+09 미만에만 4종 무료 지급(코인 차감 0, 멱등)
--   7) gemu_newyear_2027_status(p_token) — 수령 여부/이벤트 창 상태 조회
-- 실행 전제: 58(아바타 10슬롯)·67·105 적용. 재실행 안전. 115~119/N01~N05 미변경.
BEGIN;
SET LOCAL lock_timeout='10s';

DO $check$ BEGIN
 IF to_regclass('public.game_avatar_catalog') IS NULL OR to_regclass('public.game_avatar_owned') IS NULL THEN
  RAISE EXCEPTION 'avatar catalog/owned tables missing';
 END IF;
 IF to_regprocedure('public._gemu_bank_user(text)') IS NULL THEN RAISE EXCEPTION 'bank auth _gemu_bank_user missing'; END IF;
 IF to_regprocedure('public._gemu_sanitize_avatar(uuid,jsonb)') IS NULL THEN RAISE EXCEPTION 'Apply 105 first'; END IF;
END $check$;

-- 1) rarity CHECK: 기존 값(common/rare/legend/developer/tester) 보존 + 'event' 추가
DO $mig$
DECLARE r record;
BEGIN
 FOR r IN SELECT conname, pg_get_expr(conbin, conrelid) AS expr
   FROM pg_constraint
   WHERE conrelid='public.game_avatar_catalog'::regclass AND contype='c'
     AND pg_get_expr(conbin, conrelid) ~ '\mrarity\M'
 LOOP
   IF r.expr LIKE '%''event''%' THEN CONTINUE; END IF;
   IF r.expr ~ '\m(price|slot|min_level|active|id|sort|name)\M' THEN RAISE EXCEPTION 'Mixed rarity constraint: %', r.conname; END IF;
   EXECUTE format('ALTER TABLE public.game_avatar_catalog DROP CONSTRAINT %I', r.conname);
   EXECUTE format('ALTER TABLE public.game_avatar_catalog ADD CONSTRAINT %I CHECK ((%s) OR rarity = ''event'')', r.conname, r.expr);
 END LOOP;
END $mig$;

-- 2) 4종 아이템 등록 (기존 행을 덮어쓰지 않음)
INSERT INTO public.game_avatar_catalog(id,slot,name,price,rarity,min_level,active,sort) VALUES
('acc_bokjumeoni_2027','acc','복주머니',0,'event',1,true,300),
('bg_jeongmi_2027','bg','정미년 배경',0,'event',1,true,301),
('outfit_red_sheep_2027','outfit','붉은 양 슈트',0,'event',1,true,302),
('pet_yeong_2027','pet','2027 기념 펫',0,'event',1,true,303)
ON CONFLICT(id) DO NOTHING;

-- 3) 상점 조회 (105 원문 + event 제외)
CREATE OR REPLACE FUNCTION public.get_game_shop(p_profile_id uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE p public.game_profiles%ROWTYPE; v_avatar jsonb; v_items jsonb; v_owned jsonb; v_xp integer:=0; v_level integer:=1;
BEGIN
 SELECT * INTO p FROM public.game_profiles WHERE id=p_profile_id;
 IF NOT FOUND THEN RETURN jsonb_build_object('ok',false,'message','계정을 찾을 수 없습니다.'); END IF;
 INSERT INTO public.game_avatar_looks(profile_id) VALUES(p.id) ON CONFLICT DO NOTHING;
 INSERT INTO public.game_avatar_owned(profile_id,item_id) SELECT p.id,id FROM public.game_avatar_catalog WHERE price=0 AND rarity NOT IN ('developer','tester','event') ON CONFLICT DO NOTHING;
 SELECT public._gemu_sanitize_avatar(p.id, avatar) INTO v_avatar FROM public.game_avatar_looks WHERE profile_id=p.id;
 BEGIN EXECUTE 'select coalesce(xp,0)::integer from public.game_profiles where id=$1' INTO v_xp USING p.id; EXCEPTION WHEN undefined_column THEN v_xp:=0; END;
 v_level:=CASE WHEN v_xp<10 THEN 1 WHEN v_xp<25 THEN 2 WHEN v_xp<45 THEN 3 WHEN v_xp<70 THEN 4 WHEN v_xp<100 THEN 5 WHEN v_xp<140 THEN 6 WHEN v_xp<190 THEN 7 WHEN v_xp<250 THEN 8 ELSE least(30,8+((v_xp-250)/50)) END;
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',c.id,'slot',c.slot,'name',c.name,'price',c.price,'rarity',c.rarity,'min_level',c.min_level,'owned',o.item_id IS NOT NULL,'locked',(o.item_id IS NULL AND c.min_level>v_level)) ORDER BY c.slot,c.sort,c.id),'[]'::jsonb) INTO v_items FROM public.game_avatar_catalog c LEFT JOIN public.game_avatar_owned o ON o.profile_id=p.id AND o.item_id=c.id WHERE c.active AND ((c.price>0 AND c.rarity<>'event') OR o.item_id IS NOT NULL OR c.rarity IN ('developer','tester'));
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',c.id,'slot',c.slot) ORDER BY c.slot,c.sort,c.id),'[]'::jsonb) INTO v_owned FROM public.game_avatar_catalog c JOIN public.game_avatar_owned o ON o.profile_id=p.id AND o.item_id=c.id;
 RETURN jsonb_build_object('ok',true,'profile_id',p.id,'nickname',p.nickname,'coins',p.coins,'level',v_level,'avatar',v_avatar,'items',v_items,'wardrobe',v_owned);
END $$;

-- 4) 아바타 저장 (원문 + event 는 보유 시에만 장착·자동 지급 제외)
CREATE OR REPLACE FUNCTION public.save_game_avatar(p_profile_id uuid, p_avatar jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE v_slot text; v_id text; v_old jsonb; v_out jsonb := '{}'::jsonb; v_defaults jsonb := '{"face":"face_round","hair":"hair_short","hat":"hat_none","eyes":"eyes_round","mouth":"mouth_smile","outfit":"outfit_tee","acc":"acc_none","pet":"pet_none","aura":"aura_none","bg":"bg_circle"}'::jsonb;
BEGIN
 IF NOT EXISTS (SELECT 1 FROM public.game_profiles WHERE id=p_profile_id) THEN RETURN jsonb_build_object('ok',false,'message','계정을 찾을 수 없습니다.'); END IF;
 IF p_avatar IS NULL OR jsonb_typeof(p_avatar) <> 'object' THEN RETURN jsonb_build_object('ok',false,'message','잘못된 아바타 데이터입니다.'); END IF;
 p_avatar := public._gemu_sanitize_avatar(p_profile_id, p_avatar);
 SELECT public._gemu_sanitize_avatar(p_profile_id, avatar) INTO v_old FROM public.game_avatar_looks WHERE profile_id=p_profile_id;
 FOREACH v_slot IN ARRAY ARRAY['face','hair','hat','eyes','mouth','outfit','acc','pet','aura','bg'] LOOP
  v_id := coalesce(p_avatar->>v_slot,v_old->>v_slot,v_defaults->>v_slot);
  IF NOT EXISTS (SELECT 1 FROM public.game_avatar_catalog c WHERE c.id=v_id AND c.slot=v_slot AND ( EXISTS (SELECT 1 FROM public.game_avatar_owned o WHERE o.item_id=c.id AND o.profile_id=p_profile_id) OR (c.price=0 AND c.active AND c.rarity <> 'event'))) THEN
   RETURN jsonb_build_object('ok',false,'message','가지고 있지 않거나 분류가 맞지 않는 부품입니다.','slot',v_slot,'item_id',v_id);
  END IF;
  v_out := v_out || jsonb_build_object(v_slot,v_id);
 END LOOP;
 INSERT INTO public.game_avatar_owned(profile_id,item_id) SELECT p_profile_id,c.id FROM public.game_avatar_catalog c WHERE c.price=0 AND c.active AND c.rarity <> 'event' AND v_out->>c.slot=c.id ON CONFLICT DO NOTHING;
 INSERT INTO public.game_avatar_looks(profile_id,avatar,updated_at) VALUES(p_profile_id,v_out,now()) ON CONFLICT(profile_id) DO UPDATE SET avatar=excluded.avatar,updated_at=now();
 RETURN jsonb_build_object('ok',true,'avatar',v_out);
END $$;

-- 5) 상점 구매 (원문 + event 명시 차단)
CREATE OR REPLACE FUNCTION public.buy_game_avatar_item(p_profile_id uuid, p_item_id text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
declare p public.game_profiles%rowtype; it public.game_avatar_catalog%rowtype; v_xp integer:=0; v_level integer:=1;
begin
 select * into p from public.game_profiles where id=p_profile_id for update;
 if not found then return jsonb_build_object('ok',false,'message','계정을 찾을 수 없습니다.'); end if;
 select * into it from public.game_avatar_catalog where id=p_item_id and active and price>0 and rarity <> 'event';
 if not found then
  if exists(select 1 from public.game_avatar_catalog where id=p_item_id and rarity='event') then
   return jsonb_build_object('ok',false,'message','이벤트 한정 아이템이라 상점에서 살 수 없습니다.');
  end if;
  return jsonb_build_object('ok',false,'message','판매 중인 아이템이 아닙니다.');
 end if;
 if exists(select 1 from public.game_avatar_owned where profile_id=p.id and item_id=it.id) then return jsonb_build_object('ok',false,'message','이미 가지고 있는 아이템입니다.'); end if;
 begin execute 'select coalesce(xp,0)::integer from public.game_profiles where id=$1' into v_xp using p.id; exception when undefined_column then v_xp:=0; end;
 v_level:=case when v_xp<10 then 1 when v_xp<25 then 2 when v_xp<45 then 3 when v_xp<70 then 4 when v_xp<100 then 5 when v_xp<140 then 6 when v_xp<190 then 7 when v_xp<250 then 8 else least(30,8+((v_xp-250)/50)) end;
 if v_level<it.min_level then return jsonb_build_object('ok',false,'message','레벨이 부족합니다.','min_level',it.min_level); end if;
 if p.coins<it.price then return jsonb_build_object('ok',false,'message','코인이 부족합니다.'); end if;
 update public.game_profiles set coins=coins-it.price,updated_at=now() where id=p.id returning * into p;
 insert into public.game_avatar_owned(profile_id,item_id) values(p.id,it.id);
 return jsonb_build_object('ok',true,'item_id',it.id,'coins',p.coins);
end $$;

-- 6) 이벤트 창 판정 헬퍼 (서버 시각 기준, KST 2027-01-01 하루)
CREATE OR REPLACE FUNCTION public._gemu_newyear_2027_open(p_at timestamptz) RETURNS boolean LANGUAGE sql IMMUTABLE AS $$
 SELECT p_at >= timestamptz '2027-01-01 00:00:00+09' AND p_at < timestamptz '2027-01-02 00:00:00+09'
$$;
REVOKE ALL ON FUNCTION public._gemu_newyear_2027_open(timestamptz) FROM PUBLIC,anon,authenticated;

-- 7) 수령 상태 조회
CREATE OR REPLACE FUNCTION public.gemu_newyear_2027_status(p_token text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE
 v_uid uuid;
 v_ids text[] := ARRAY['acc_bokjumeoni_2027','bg_jeongmi_2027','outfit_red_sheep_2027','pet_yeong_2027'];
 v_owned text[]; v_now timestamptz := now();
BEGIN
 v_uid := public._gemu_bank_user(p_token);
 SELECT coalesce(array_agg(o.item_id ORDER BY o.item_id),'{}') INTO v_owned FROM public.game_avatar_owned o WHERE o.profile_id=v_uid AND o.item_id = ANY(v_ids);
 RETURN jsonb_build_object(
  'ok',true,
  'claimed', (SELECT count(*) FROM unnest(v_ids) x WHERE x = ANY(v_owned)) = 4,
  'owned', to_jsonb(v_owned),
  'missing', to_jsonb(ARRAY(SELECT x FROM unnest(v_ids) x WHERE NOT (x = ANY(v_owned)) ORDER BY x)),
  'in_window', public._gemu_newyear_2027_open(v_now),
  'window_start','2027-01-01T00:00:00+09:00',
  'window_end','2027-01-02T00:00:00+09:00',
  'server_now', to_char(v_now AT TIME ZONE 'Asia/Seoul','YYYY-MM-DD"T"HH24:MI:SS')
 );
END $$;

-- 8) 이벤트 전용 무료 지급 (코인 차감 0, 중복 수령 멱등)
CREATE OR REPLACE FUNCTION public.gemu_claim_newyear_2027(p_token text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE
 v_uid uuid;
 v_ids text[] := ARRAY['acc_bokjumeoni_2027','bg_jeongmi_2027','outfit_red_sheep_2027','pet_yeong_2027'];
 v_now timestamptz := now();
 v_before integer; v_after integer; v_granted integer;
BEGIN
 v_uid := public._gemu_bank_user(p_token);
 IF NOT public._gemu_newyear_2027_open(v_now) THEN
  RAISE EXCEPTION 'NOT_EVENT_WINDOW';
 END IF;
 SELECT count(*) INTO v_before FROM public.game_avatar_owned o WHERE o.profile_id=v_uid AND o.item_id = ANY(v_ids);
 IF v_before >= 4 THEN
  RETURN jsonb_build_object('ok',true,'already_claimed',true,'granted',0,'claimed',true,'owned_count',v_before,'items',to_jsonb(v_ids));
 END IF;
 INSERT INTO public.game_avatar_owned(profile_id,item_id)
 SELECT v_uid, x FROM unnest(v_ids) x ON CONFLICT DO NOTHING;
 GET DIAGNOSTICS v_granted = ROW_COUNT;
 SELECT count(*) INTO v_after FROM public.game_avatar_owned o WHERE o.profile_id=v_uid AND o.item_id = ANY(v_ids);
 RETURN jsonb_build_object('ok',true,'already_claimed',(v_granted=0),'granted',v_granted,'claimed',(v_after=4),'owned_count',v_after,'items',to_jsonb(v_ids));
END $$;

REVOKE ALL ON FUNCTION public.gemu_newyear_2027_status(text) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.gemu_claim_newyear_2027(text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.gemu_newyear_2027_status(text) TO anon,authenticated;
GRANT EXECUTE ON FUNCTION public.gemu_claim_newyear_2027(text) TO anon,authenticated;

NOTIFY pgrst,'reload schema';
COMMIT;
