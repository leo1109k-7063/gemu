BEGIN;
CREATE TABLE IF NOT EXISTS public.game_test_entries(id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, kind text NOT NULL CHECK(kind IN ('bug','urgent','task','lab')), author uuid NOT NULL REFERENCES public.game_profiles(id) ON DELETE CASCADE, title text NOT NULL, body text NOT NULL, photo text, link text, state text NOT NULL DEFAULT 'open', created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS public.game_test_task_results(task_id bigint REFERENCES public.game_test_entries(id) ON DELETE CASCADE, author uuid REFERENCES public.game_profiles(id) ON DELETE CASCADE, body text NOT NULL, updated_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(task_id,author));
CREATE TABLE IF NOT EXISTS public.game_test_debug(profile_id uuid REFERENCES public.game_profiles(id) ON DELETE CASCADE, game text NOT NULL CHECK(game IN ('rummikub','onecard','blackjack','battleship')), PRIMARY KEY(profile_id,game));
ALTER TABLE public.game_test_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.game_test_task_results ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.game_test_debug ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.game_test_entries,public.game_test_task_results,public.game_test_debug FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE FUNCTION public.gemu_test_center_20261209(p_token text,p_action text,p_data jsonb DEFAULT '{}') RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE u uuid; dev boolean; k text; t text; b text; ph text; l text; n bigint; g text; rows jsonb; results jsonb;
BEGIN
 u:=public._gemu_bank_user(p_token);
 SELECT coalesce(is_developer,false) INTO dev FROM public.game_profiles WHERE id=u;
 IF u IS NULL OR NOT (coalesce(dev,false) OR EXISTS(SELECT 1 FROM public.game_tester_roles WHERE profile_id=u)) THEN RAISE EXCEPTION 'TESTER_ONLY'; END IF;
 IF p_action='debug_status' THEN
 RETURN jsonb_build_object('ok',true,'developer',dev,'debug',coalesce((SELECT jsonb_agg(game) FROM public.game_test_debug WHERE profile_id=u),'[]'));
 ELSIF p_action='list' THEN
 SELECT coalesce(jsonb_agg(to_jsonb(q) ORDER BY q.id DESC),'[]') INTO rows FROM (SELECT e.id,e.kind,e.title,e.body,e.link,e.state,e.created_at,(e.photo IS NOT NULL) AS has_photo,p.nickname,p.account_number::text AS account_number FROM public.game_test_entries e JOIN public.game_profiles p ON p.id=e.author WHERE dev OR e.kind IN ('task','lab') OR e.author=u ORDER BY e.id DESC LIMIT 200) q;
 SELECT coalesce(jsonb_agg(to_jsonb(q)),'[]') INTO results FROM (SELECT r.task_id,r.body,r.updated_at,p.nickname,p.account_number::text AS account_number FROM public.game_test_task_results r JOIN public.game_profiles p ON p.id=r.author WHERE dev OR r.author=u ORDER BY r.updated_at DESC LIMIT 500) q;
 RETURN jsonb_build_object('ok',true,'developer',dev,'rows',rows,'results',results,'debug',coalesce((SELECT jsonb_agg(game) FROM public.game_test_debug WHERE profile_id=u),'[]'));
 ELSIF p_action='photo' THEN
 SELECT photo INTO ph FROM public.game_test_entries WHERE id=(p_data->>'id')::bigint AND (dev OR author=u);
 RETURN jsonb_build_object('ok',true,'photo',ph);
 ELSIF p_action='create' THEN
 k:=p_data->>'kind'; t:=btrim(coalesce(p_data->>'title','')); b:=btrim(coalesce(p_data->>'body','')); ph:=nullif(p_data->>'photo',''); l:=nullif(p_data->>'link','');
 IF k IS NULL OR k NOT IN ('bug','urgent','task','lab') OR (k IN ('task','lab') AND NOT dev) OR length(t) NOT BETWEEN 1 AND 120 OR length(b) NOT BETWEEN 1 AND 6000 THEN RAISE EXCEPTION 'INVALID_ENTRY'; END IF;
 IF ph IS NOT NULL AND (k<>'bug' OR length(ph)>2800000 OR ph !~ '^data:image/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$') THEN RAISE EXCEPTION 'INVALID_PHOTO'; END IF;
 IF k='lab' AND (l IS NULL OR l !~ '^[A-Za-z0-9_-]+(/[A-Za-z0-9_-]+)*\.html$') THEN RAISE EXCEPTION 'INVALID_LINK'; END IF;
 INSERT INTO public.game_test_entries(kind,author,title,body,photo,link) VALUES(k,u,t,b,ph,CASE WHEN k='lab' THEN l END);
 ELSIF p_action='state' THEN
 IF NOT dev OR coalesce(p_data->>'state','') NOT IN ('open','review','done','closed') THEN RAISE EXCEPTION 'TESTER_DEV_ONLY'; END IF;
 UPDATE public.game_test_entries SET state=p_data->>'state' WHERE id=(p_data->>'id')::bigint;
 ELSIF p_action='result' THEN
 n:=(p_data->>'id')::bigint; b:=btrim(coalesce(p_data->>'body',''));
 IF length(b) NOT BETWEEN 1 AND 6000 OR NOT EXISTS(SELECT 1 FROM public.game_test_entries WHERE id=n AND kind='task' AND state='open') THEN RAISE EXCEPTION 'INVALID_TASK'; END IF;
 INSERT INTO public.game_test_task_results(task_id,author,body) VALUES(n,u,b) ON CONFLICT(task_id,author) DO UPDATE SET body=excluded.body,updated_at=now();
 ELSIF p_action='debug' THEN
 g:=p_data->>'game'; IF g IS NULL OR g NOT IN ('rummikub','onecard','blackjack','battleship') THEN RAISE EXCEPTION 'INVALID_GAME'; END IF;
 -- Keep reward checks and mode changes serialized on profile row.
 PERFORM 1 FROM public.game_profiles WHERE id=u FOR UPDATE;
 IF p_data->>'enabled'='true' THEN INSERT INTO public.game_test_debug VALUES(u,g) ON CONFLICT DO NOTHING;
 ELSIF p_data->>'enabled'='false' THEN DELETE FROM public.game_test_debug WHERE profile_id=u AND game=g;
 ELSE RAISE EXCEPTION 'INVALID_MODE'; END IF;
 ELSE RAISE EXCEPTION 'INVALID_ACTION'; END IF;
 RETURN jsonb_build_object('ok',true);
END $$;
REVOKE ALL ON FUNCTION public.gemu_test_center_20261209(text,text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.gemu_test_center_20261209(text,text,jsonb) TO anon,authenticated;
CREATE OR REPLACE FUNCTION public.gemu_test_reward_blocked(p_nickname text,p_game text) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE u uuid; dev boolean;
BEGIN
 SELECT id,coalesce(is_developer,false) INTO u,dev FROM public.game_profiles WHERE lower(nickname)=lower(btrim(p_nickname)) FOR UPDATE;
 RETURN NOT coalesce(dev,false) AND EXISTS(SELECT 1 FROM public.game_test_debug WHERE profile_id=u AND game=p_game);
END $$;
REVOKE ALL ON FUNCTION public.gemu_test_reward_blocked(text,text) FROM PUBLIC,anon,authenticated;
-- Preserve live reward definitions. Inject guard at first PL/pgSQL BEGIN, fail atomically if signature/body differs.
DO $$ DECLARE r record; def text; patched text; guard text; BEGIN
 FOR r IN SELECT * FROM (VALUES ('public.award_game_win(text,text,uuid)','p_game_name'),('public.claim_game_xp_20261108(text,text,text,text,text,integer)','p_game'),('public.claim_classic_game_reward(text,text,text,text,text)','p_game')) AS x(sig,arg) LOOP
 def:=pg_get_functiondef(r.sig::regprocedure);
 IF strpos(def,'public.gemu_test_reward_blocked(')>0 THEN CONTINUE; END IF;
 guard:=format(E'\\1\n IF public.gemu_test_reward_blocked(p_nickname,%s) THEN RETURN jsonb_build_object(''ok'',false,''message'',''테스터 디버그 모드: 보상 없음''); END IF;\n',r.arg);
 -- Bodies created from the dashboard keep CRLF line endings, so allow a trailing CR.
 patched:=regexp_replace(def,E'(?im)^([ \\t]*begin)[ \\t]*\\r?$',guard,1,1);
 IF patched=def THEN RAISE EXCEPTION 'Reward function format mismatch: %',r.sig; END IF;
 EXECUTE patched;
 END LOOP;
END $$;
NOTIFY pgrst,'reload schema';
COMMIT;
