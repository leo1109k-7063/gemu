BEGIN;
-- 53번 로그인 인증 및 60번 계정 일련번호 적용 DB 전용.
CREATE TABLE IF NOT EXISTS public.game_tester_roles (
  profile_id uuid PRIMARY KEY REFERENCES public.game_profiles(id) ON DELETE CASCADE,
  granted_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.game_tester_roles ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.game_tester_roles FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.gemu_tester_status_20261209(p_token text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE uid uuid; dev boolean; tester boolean;
BEGIN
  uid := public._gemu_bank_user(p_token);
  SELECT coalesce(is_developer,false) INTO dev FROM public.game_profiles WHERE id=uid;
  SELECT EXISTS(SELECT 1 FROM public.game_tester_roles WHERE profile_id=uid) INTO tester;
  RETURN jsonb_build_object('ok',true,'is_developer',dev,'is_tester',tester,'allowed',coalesce(dev,false) OR tester);
END; $$;

CREATE OR REPLACE FUNCTION public.gemu_tester_list_20261209(p_token text,p_query text DEFAULT '',p_after bigint DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE uid uuid; result jsonb;
BEGIN
  uid := public._gemu_bank_user(p_token);
  IF NOT EXISTS(SELECT 1 FROM public.game_profiles WHERE id=uid AND is_developer IS TRUE) THEN RAISE EXCEPTION 'TESTER_DEV_ONLY'; END IF;
  SELECT coalesce(jsonb_agg(to_jsonb(x) ORDER BY x.sort_no),'[]'::jsonb) INTO result
  FROM (SELECT p.id,p.account_number::text AS account_number,p.account_number AS sort_no,p.nickname,coalesce(p.is_developer,false) AS is_developer,(t.profile_id IS NOT NULL) AS is_tester
        FROM public.game_profiles p LEFT JOIN public.game_tester_roles t ON t.profile_id=p.id
        WHERE (p_after IS NULL OR p.account_number>p_after)
          AND (coalesce(p_query,'')='' OR strpos(lower(p.nickname),lower(p_query))>0 OR p.account_number::text=p_query)
        ORDER BY p.account_number LIMIT 50) x;
  RETURN jsonb_build_object('ok',true,'rows',result);
END; $$;

CREATE OR REPLACE FUNCTION public.gemu_tester_set_20261209(p_token text,p_target uuid,p_enabled boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE uid uuid;
BEGIN
  uid := public._gemu_bank_user(p_token);
  IF NOT EXISTS(SELECT 1 FROM public.game_profiles WHERE id=uid AND is_developer IS TRUE) THEN RAISE EXCEPTION 'TESTER_DEV_ONLY'; END IF;
  IF p_enabled IS NULL OR NOT EXISTS(SELECT 1 FROM public.game_profiles WHERE id=p_target) THEN RAISE EXCEPTION 'TESTER_INVALID_TARGET'; END IF;
  IF p_enabled THEN
    INSERT INTO public.game_tester_roles(profile_id) VALUES(p_target) ON CONFLICT DO NOTHING;
  ELSE
    DELETE FROM public.game_tester_roles WHERE profile_id=p_target;
  END IF;
  RETURN jsonb_build_object('ok',true,'is_tester',p_enabled);
END; $$;
REVOKE ALL ON FUNCTION public.gemu_tester_status_20261209(text), public.gemu_tester_list_20261209(text,text,bigint), public.gemu_tester_set_20261209(text,uuid,boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.gemu_tester_status_20261209(text), public.gemu_tester_list_20261209(text,text,bigint), public.gemu_tester_set_20261209(text,uuid,boolean) TO anon,authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
