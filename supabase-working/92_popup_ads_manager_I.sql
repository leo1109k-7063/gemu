-- 게임놀이터 92 / 개발자 탭 팝업 광고 등록·관리
-- 은우 요청 "개발자 탭에서 팝업 광고 등록할 수 있게 해"
-- 선행: 53(은행 토큰 _gemu_bank_user) · 63(game_tester_roles) · 84(교사·개발자 권한 판별) · 90(is_tester_or_above 기준)
--  · game_popup_ads : 홈·카지노·증권·은행에 뜨는 동적 팝업 광고. RLS 켜고 anon/authenticated 직접 접근 차단, SECURITY DEFINER RPC로만 접근.
--  · gemu_list_active_popup_ads(p_page, p_token) : 활성·기간 내·해당 페이지 광고를 priority DESC, created_at DESC로 반환 + is_tester_or_above.
--  · gemu_dev_popup_ads_list / gemu_dev_popup_ad_save / gemu_dev_popup_ad_toggle / gemu_dev_popup_ad_delete : 개발자(game_profiles.is_developer) 전용.
--      save의 URL(media_url·cta_url·trap_url)은 https://, http:// 또는 안전한 상대경로(assets/…, ./…, /… — // 제외)만 허용.
--      pages는 home·casino·stock·bank만 남기고 빈 배열이면 거부. bump_hide_ver=true면 hide_key_ver + 1.
--  · 기존 stock-promo.js · gambling-promo.js · 84·86·90·91은 건드리지 않는다. 재실행 안전(CREATE TABLE IF NOT EXISTS + CREATE OR REPLACE).
BEGIN;
SELECT pg_advisory_xact_lock(691210,1);

/* ---------- 0. 선행 확인 ---------- */
DO $$ BEGIN
  IF to_regclass('public.game_profiles') IS NULL THEN RAISE EXCEPTION '기본 게임 테이블이 없습니다'; END IF;
  IF to_regprocedure('public._gemu_bank_user(text)') IS NULL THEN RAISE EXCEPTION '53번 은행 SQL 먼저 실행'; END IF;
  IF to_regclass('public.game_tester_roles') IS NULL THEN RAISE EXCEPTION '63번 테스터 SQL 먼저 실행'; END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                  WHERE table_schema='public' AND table_name='game_profiles' AND column_name='is_developer') THEN
    RAISE EXCEPTION 'game_profiles.is_developer 컬럼이 없습니다';
  END IF;
END $$;

/* ---------- 1. 팝업 광고 표 ---------- */
CREATE TABLE IF NOT EXISTS public.game_popup_ads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL CHECK (length(btrim(title)) BETWEEN 1 AND 120),
  badge text,
  subtitle text,
  bullets jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(bullets) = 'array'),
  theme text NOT NULL DEFAULT 'blue' CHECK (theme IN ('blue','gray','dark','green','amber','red')),
  media_type text NOT NULL DEFAULT 'none' CHECK (media_type IN ('none','image','video')),
  media_url text,
  cta_label text,
  cta_url text,
  pages text[] NOT NULL DEFAULT array['home']::text[]
    CHECK (cardinality(pages) > 0 AND pages <@ ARRAY['home','casino','stock','bank']::text[]),
  priority int NOT NULL DEFAULT 15 CHECK (priority BETWEEN -1000 AND 1000),
  hide_mode text NOT NULL DEFAULT 'day' CHECK (hide_mode IN ('none','day','always')),
  active boolean NOT NULL DEFAULT true,
  start_at timestamptz,
  end_at timestamptz,
  is_dark_pattern boolean NOT NULL DEFAULT false,
  trap_url text,
  watch_seconds int NOT NULL DEFAULT 0 CHECK (watch_seconds >= 0 AND watch_seconds <= 600),
  skip_for_privileged boolean NOT NULL DEFAULT true,
  hide_key_ver int NOT NULL DEFAULT 1 CHECK (hide_key_ver >= 1),
  created_by uuid REFERENCES public.game_profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS game_popup_ads_active_idx ON public.game_popup_ads(active, priority DESC, created_at DESC);
ALTER TABLE public.game_popup_ads ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.game_popup_ads FROM PUBLIC, anon, authenticated;

/* ---------- 2. 내부 도우미 ---------- */
-- 개발자 확인: 은행 토큰으로 계정을 찾고 game_profiles.is_developer 가 참인지 본다 (75번 _acx_admin_check 와 같은 기준).
CREATE OR REPLACE FUNCTION public._popup_ad_require_dev(p_token text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE v uuid := public._gemu_bank_user(p_token);
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.game_profiles WHERE id=v AND is_developer IS TRUE) THEN
    RAISE EXCEPTION 'POPUP_AD_DEV_ONLY';
  END IF;
  RETURN v;
END $$;

-- 테스터 이상 판별: 90번 gemu_gambling_pledge_status 와 같은 기준(is_developer OR is_teacher OR game_tester_roles).
-- 토큰이 없거나 만료·잘못돼도 예외를 내지 않고 false.
CREATE OR REPLACE FUNCTION public._popup_ads_is_tester_or_above(p_token text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE u uuid; v_dev boolean := false; v_teacher boolean := false; v_tester boolean := false;
BEGIN
  IF p_token IS NULL OR p_token = '' THEN RETURN false; END IF;
  BEGIN
    u := public._gemu_bank_user(p_token);
  EXCEPTION WHEN OTHERS THEN
    RETURN false;
  END;
  SELECT coalesce(is_developer,false), coalesce(is_teacher,false) INTO v_dev, v_teacher
    FROM public.game_profiles WHERE id=u;
  v_tester := EXISTS (SELECT 1 FROM public.game_tester_roles WHERE profile_id=u);
  RETURN (v_dev OR v_teacher OR v_tester);
END $$;

-- URL 안전성: 빈 값은 NULL, https://·http:// 또는 assets/…, ./…, /…(// 제외)만 허용. 그 외(javascript: 등) 거부.
CREATE OR REPLACE FUNCTION public._popup_ad_safe_url(p_url text)
RETURNS text LANGUAGE plpgsql IMMUTABLE SET search_path=pg_catalog,public AS $$
DECLARE t text := btrim(coalesce(p_url,''));
BEGIN
  IF t = '' THEN RETURN NULL; END IF;
  IF length(t) > 2000 THEN RAISE EXCEPTION 'POPUP_AD_BAD_URL'; END IF;
  IF t ~ '[[:space:][:cntrl:]]' THEN RAISE EXCEPTION 'POPUP_AD_BAD_URL'; END IF;
  IF t ~* '^https?://[^/?#]+' THEN RETURN t; END IF;
  IF left(t,2) = '//' THEN RAISE EXCEPTION 'POPUP_AD_BAD_URL'; END IF;
  IF t LIKE 'assets/%' OR t LIKE './%' OR t LIKE '/%' THEN
    IF position(E'\\' in t) > 0 OR position('..' in t) > 0 THEN RAISE EXCEPTION 'POPUP_AD_BAD_URL'; END IF;
    RETURN t;
  END IF;
  RAISE EXCEPTION 'POPUP_AD_BAD_URL';
END $$;

REVOKE ALL ON FUNCTION public._popup_ad_require_dev(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public._popup_ads_is_tester_or_above(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public._popup_ad_safe_url(text) FROM PUBLIC, anon, authenticated;

/* ---------- 3. 활성 팝업 광고 조회 (anon/authenticated 허용) ---------- */
CREATE OR REPLACE FUNCTION public.gemu_list_active_popup_ads(p_page text, p_token text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE v_page text := lower(btrim(coalesce(p_page,'')));
DECLARE v_priv boolean := false;
DECLARE v_ads jsonb := '[]'::jsonb;
BEGIN
  IF v_page NOT IN ('home','casino','stock','bank') THEN
    RETURN jsonb_build_object('ok', true, 'page', v_page, 'is_tester_or_above', false, 'ads', '[]'::jsonb);
  END IF;
  v_priv := public._popup_ads_is_tester_or_above(p_token);
  SELECT coalesce(jsonb_agg(to_jsonb(a) ORDER BY a.priority DESC, a.created_at DESC, a.id), '[]'::jsonb)
    INTO v_ads
    FROM public.game_popup_ads a
   WHERE a.active IS TRUE
     AND v_page = ANY(a.pages)
     AND (a.start_at IS NULL OR a.start_at <= now())
     AND (a.end_at IS NULL OR a.end_at >= now());
  RETURN jsonb_build_object('ok', true, 'page', v_page, 'is_tester_or_above', v_priv, 'ads', v_ads);
END $$;
REVOKE ALL ON FUNCTION public.gemu_list_active_popup_ads(text,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.gemu_list_active_popup_ads(text,text) TO anon, authenticated;

/* ---------- 4. 개발자 전용 목록 ---------- */
CREATE OR REPLACE FUNCTION public.gemu_dev_popup_ads_list(p_token text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE v_uid uuid := public._popup_ad_require_dev(p_token);
DECLARE v_ads jsonb := '[]'::jsonb;
DECLARE v_priv boolean := false;
BEGIN
  v_priv := public._popup_ads_is_tester_or_above(p_token);
  SELECT coalesce(jsonb_agg(to_jsonb(a) ORDER BY a.priority DESC, a.created_at DESC, a.id), '[]'::jsonb)
    INTO v_ads FROM public.game_popup_ads a;
  RETURN jsonb_build_object('ok', true, 'ads', v_ads, 'is_tester_or_above', v_priv);
END $$;
REVOKE ALL ON FUNCTION public.gemu_dev_popup_ads_list(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.gemu_dev_popup_ads_list(text) TO anon, authenticated;

/* ---------- 5. 개발자 전용 등록/수정 ---------- */
CREATE OR REPLACE FUNCTION public.gemu_dev_popup_ad_save(p_token text, p_ad jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE
  v_uid uuid := public._popup_ad_require_dev(p_token);
  v_id uuid; v_row public.game_popup_ads%ROWTYPE; v_created boolean := false;
  v_title text; v_badge text; v_subtitle text; v_bullets text[] := '{}'; v_theme text; v_media_type text;
  v_media_url text; v_cta_label text; v_cta_url text; v_pages text[]; v_priority int; v_hide_mode text;
  v_active boolean; v_start timestamptz; v_end timestamptz; v_dark boolean; v_trap_url text;
  v_watch int; v_skip boolean; v_bump boolean;
BEGIN
  IF p_ad IS NULL OR jsonb_typeof(p_ad) <> 'object' THEN RAISE EXCEPTION 'POPUP_AD_BAD_FIELD'; END IF;

  -- 값 파싱(형식 오류는 전부 POPUP_AD_BAD_FIELD)
  BEGIN
    v_id := nullif(btrim(coalesce(p_ad->>'id','')),'')::uuid;
    v_priority := coalesce((p_ad->>'priority')::int, 15);
    v_watch := coalesce((p_ad->>'watch_seconds')::int, 0);
    v_start := nullif(btrim(coalesce(p_ad->>'start_at','')),'')::timestamptz;
    v_end := nullif(btrim(coalesce(p_ad->>'end_at','')),'')::timestamptz;
    v_active := coalesce((p_ad->>'active')::boolean, true);
    v_dark := coalesce((p_ad->>'is_dark_pattern')::boolean, false);
    v_skip := coalesce((p_ad->>'skip_for_privileged')::boolean, true);
    v_bump := coalesce((p_ad->>'bump_hide_ver')::boolean, false);
  EXCEPTION WHEN others THEN
    RAISE EXCEPTION 'POPUP_AD_BAD_FIELD';
  END;

  v_title := btrim(coalesce(p_ad->>'title',''));
  IF length(v_title) NOT BETWEEN 1 AND 120 THEN RAISE EXCEPTION 'POPUP_AD_TITLE_REQUIRED'; END IF;

  v_badge := nullif(btrim(coalesce(p_ad->>'badge','')),'');
  IF v_badge IS NOT NULL AND length(v_badge) > 80 THEN RAISE EXCEPTION 'POPUP_AD_BAD_FIELD'; END IF;
  v_subtitle := nullif(btrim(coalesce(p_ad->>'subtitle','')),'');
  IF v_subtitle IS NOT NULL AND length(v_subtitle) > 300 THEN RAISE EXCEPTION 'POPUP_AD_BAD_FIELD'; END IF;

  IF p_ad ? 'bullets' AND p_ad->'bullets' IS NOT NULL AND jsonb_typeof(p_ad->'bullets') <> 'null' THEN
    IF jsonb_typeof(p_ad->'bullets') <> 'array' THEN RAISE EXCEPTION 'POPUP_AD_BAD_BULLETS'; END IF;
    SELECT coalesce(array_agg(left(btrim(x),200) ORDER BY ord), '{}')
      INTO v_bullets
      FROM (SELECT x, ord FROM jsonb_array_elements_text(p_ad->'bullets') WITH ORDINALITY AS t(x,ord)
             WHERE btrim(x) <> '' ORDER BY ord LIMIT 12) q;
  END IF;

  v_theme := coalesce(nullif(btrim(coalesce(p_ad->>'theme','')),''), 'blue');
  IF v_theme NOT IN ('blue','gray','dark','green','amber','red') THEN RAISE EXCEPTION 'POPUP_AD_BAD_FIELD'; END IF;

  v_media_type := coalesce(nullif(btrim(coalesce(p_ad->>'media_type','')),''), 'none');
  IF v_media_type NOT IN ('none','image','video') THEN RAISE EXCEPTION 'POPUP_AD_BAD_FIELD'; END IF;

  v_media_url := public._popup_ad_safe_url(p_ad->>'media_url');
  IF v_media_type = 'none' THEN
    v_media_url := NULL;
  ELSIF v_media_url IS NULL THEN
    RAISE EXCEPTION 'POPUP_AD_MEDIA_URL_REQUIRED';
  END IF;

  v_cta_label := nullif(btrim(coalesce(p_ad->>'cta_label','')),'');
  IF v_cta_label IS NOT NULL AND length(v_cta_label) > 60 THEN RAISE EXCEPTION 'POPUP_AD_BAD_FIELD'; END IF;
  v_cta_url := public._popup_ad_safe_url(p_ad->>'cta_url');

  -- 노출 페이지: 허용된 값만 남긴다. 빈 배열이면 거부.
  IF p_ad ? 'pages' AND p_ad->'pages' IS NOT NULL AND jsonb_typeof(p_ad->'pages') <> 'null' THEN
    IF jsonb_typeof(p_ad->'pages') <> 'array' THEN RAISE EXCEPTION 'POPUP_AD_BAD_PAGES'; END IF;
    SELECT array_agg(x ORDER BY first_ord) INTO v_pages
      FROM (SELECT x, min(ord) AS first_ord
              FROM jsonb_array_elements_text(p_ad->'pages') WITH ORDINALITY AS t(x,ord)
             WHERE x IN ('home','casino','stock','bank')
             GROUP BY x) q;
  END IF;
  IF v_pages IS NULL OR cardinality(v_pages) = 0 THEN RAISE EXCEPTION 'POPUP_AD_BAD_PAGES'; END IF;

  IF v_priority NOT BETWEEN -1000 AND 1000 THEN RAISE EXCEPTION 'POPUP_AD_BAD_FIELD'; END IF;

  v_hide_mode := coalesce(nullif(btrim(coalesce(p_ad->>'hide_mode','')),''), 'day');
  IF v_hide_mode NOT IN ('none','day','always') THEN RAISE EXCEPTION 'POPUP_AD_BAD_FIELD'; END IF;

  IF v_start IS NOT NULL AND v_end IS NOT NULL AND v_end <= v_start THEN RAISE EXCEPTION 'POPUP_AD_BAD_PERIOD'; END IF;

  IF v_watch NOT BETWEEN 0 AND 600 THEN RAISE EXCEPTION 'POPUP_AD_BAD_FIELD'; END IF;

  v_trap_url := public._popup_ad_safe_url(p_ad->>'trap_url');
  IF NOT v_dark THEN v_trap_url := NULL; END IF;

  IF v_id IS NOT NULL THEN
    SELECT * INTO v_row FROM public.game_popup_ads WHERE id = v_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'POPUP_AD_NOT_FOUND'; END IF;
    UPDATE public.game_popup_ads SET
      title = v_title, badge = v_badge, subtitle = v_subtitle, bullets = to_jsonb(v_bullets),
      theme = v_theme, media_type = v_media_type, media_url = v_media_url,
      cta_label = v_cta_label, cta_url = v_cta_url, pages = v_pages, priority = v_priority,
      hide_mode = v_hide_mode, active = v_active, start_at = v_start, end_at = v_end,
      is_dark_pattern = v_dark, trap_url = v_trap_url, watch_seconds = v_watch,
      skip_for_privileged = v_skip,
      hide_key_ver = CASE WHEN v_bump THEN hide_key_ver + 1 ELSE hide_key_ver END,
      updated_at = now()
    WHERE id = v_id
    RETURNING * INTO v_row;
    v_created := false;
  ELSE
    INSERT INTO public.game_popup_ads (
      title, badge, subtitle, bullets, theme, media_type, media_url, cta_label, cta_url,
      pages, priority, hide_mode, active, start_at, end_at, is_dark_pattern, trap_url,
      watch_seconds, skip_for_privileged, hide_key_ver, created_by
    ) VALUES (
      v_title, v_badge, v_subtitle, to_jsonb(v_bullets), v_theme, v_media_type, v_media_url,
      v_cta_label, v_cta_url, v_pages, v_priority, v_hide_mode, v_active, v_start, v_end,
      v_dark, v_trap_url, v_watch, v_skip, 1, v_uid
    )
    RETURNING * INTO v_row;
    v_created := true;
  END IF;

  RETURN jsonb_build_object('ok', true, 'created', v_created, 'ad', to_jsonb(v_row));
END $$;
REVOKE ALL ON FUNCTION public.gemu_dev_popup_ad_save(text,jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.gemu_dev_popup_ad_save(text,jsonb) TO anon, authenticated;

/* ---------- 6. 개발자 전용 활성/비활성 ---------- */
CREATE OR REPLACE FUNCTION public.gemu_dev_popup_ad_toggle(p_token text, p_id uuid, p_active boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE v_uid uuid := public._popup_ad_require_dev(p_token);
DECLARE v_row public.game_popup_ads%ROWTYPE;
BEGIN
  IF p_id IS NULL OR p_active IS NULL THEN RAISE EXCEPTION 'POPUP_AD_BAD_FIELD'; END IF;
  UPDATE public.game_popup_ads SET active = p_active, updated_at = now() WHERE id = p_id RETURNING * INTO v_row;
  IF NOT FOUND THEN RAISE EXCEPTION 'POPUP_AD_NOT_FOUND'; END IF;
  RETURN jsonb_build_object('ok', true, 'ad', to_jsonb(v_row));
END $$;
REVOKE ALL ON FUNCTION public.gemu_dev_popup_ad_toggle(text,uuid,boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.gemu_dev_popup_ad_toggle(text,uuid,boolean) TO anon, authenticated;

/* ---------- 7. 개발자 전용 삭제 ---------- */
CREATE OR REPLACE FUNCTION public.gemu_dev_popup_ad_delete(p_token text, p_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE v_uid uuid := public._popup_ad_require_dev(p_token);
DECLARE v_row public.game_popup_ads%ROWTYPE;
BEGIN
  IF p_id IS NULL THEN RAISE EXCEPTION 'POPUP_AD_BAD_FIELD'; END IF;
  DELETE FROM public.game_popup_ads WHERE id = p_id RETURNING * INTO v_row;
  IF NOT FOUND THEN RAISE EXCEPTION 'POPUP_AD_NOT_FOUND'; END IF;
  RETURN jsonb_build_object('ok', true, 'deleted', true, 'id', v_row.id);
END $$;
REVOKE ALL ON FUNCTION public.gemu_dev_popup_ad_delete(text,uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.gemu_dev_popup_ad_delete(text,uuid) TO anon, authenticated;

NOTIFY pgrst, 'reload schema';

-- 확인용: 적용 직후 상태
SELECT p.proname,
       has_function_privilege('anon', p.oid, 'EXECUTE') AS anon_exec,
       has_function_privilege('authenticated', p.oid, 'EXECUTE') AS auth_exec
  FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
 WHERE n.nspname='public'
   AND p.proname IN ('gemu_list_active_popup_ads','gemu_dev_popup_ads_list','gemu_dev_popup_ad_save',
                     'gemu_dev_popup_ad_toggle','gemu_dev_popup_ad_delete',
                     '_popup_ad_require_dev','_popup_ads_is_tester_or_above','_popup_ad_safe_url')
 ORDER BY 1;
COMMIT;
