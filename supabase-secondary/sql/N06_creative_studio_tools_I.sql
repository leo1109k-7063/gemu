-- N06 / 제2 Supabase 전용. N05 선행. 수익/후원/경제 원장 미포함.
BEGIN;
SET LOCAL lock_timeout='10s';
DO $$ BEGIN
 IF to_regclass('public.creative_projects') IS NULL OR to_regclass('public.creative_saves') IS NULL THEN RAISE EXCEPTION 'N05 먼저 적용'; END IF;
END $$;
ALTER TABLE public.creative_projects ADD COLUMN IF NOT EXISTS has_thumbnail boolean NOT NULL DEFAULT false;
ALTER TABLE public.creative_projects ADD COLUMN IF NOT EXISTS genre text NOT NULL DEFAULT '기타';
ALTER TABLE public.creative_projects ADD COLUMN IF NOT EXISTS hidden boolean NOT NULL DEFAULT false;
ALTER TABLE public.creative_projects ADD COLUMN IF NOT EXISTS archived_at timestamptz;
ALTER TABLE public.creative_projects ADD COLUMN IF NOT EXISTS published_at timestamptz;
UPDATE public.creative_projects SET published_at=updated_at WHERE visibility='public' AND published_version_id IS NOT NULL AND published_at IS NULL;
ALTER TABLE public.creative_creators ADD COLUMN IF NOT EXISTS bio text NOT NULL DEFAULT '';
ALTER TABLE public.creative_files ADD COLUMN IF NOT EXISTS uploading_at timestamptz;
ALTER TABLE public.creative_versions DROP CONSTRAINT IF EXISTS creative_versions_status_check;
ALTER TABLE public.creative_versions ADD CONSTRAINT creative_versions_status_check CHECK(status IN ('staging','ready','deleting','discarded'));
CREATE TABLE IF NOT EXISTS public.creative_integrations(
 version_id uuid PRIMARY KEY REFERENCES public.creative_versions(id) ON DELETE CASCADE,
 config jsonb NOT NULL CHECK(jsonb_typeof(config)='object' AND octet_length(config::text)<=32768),
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.creative_active_sessions(
 user_id uuid PRIMARY KEY, session_id uuid UNIQUE NOT NULL DEFAULT gen_random_uuid(),
 project_id uuid NOT NULL REFERENCES public.creative_projects(id) ON DELETE CASCADE,
 version_id uuid NOT NULL REFERENCES public.creative_versions(id),
 started_at timestamptz NOT NULL DEFAULT now(), last_tick timestamptz NOT NULL DEFAULT now(),
 active boolean NOT NULL DEFAULT false, ended boolean NOT NULL DEFAULT false,
 credited_seconds integer NOT NULL DEFAULT 0 CHECK(credited_seconds>=0),
 qualified boolean NOT NULL DEFAULT false
);
CREATE INDEX IF NOT EXISTS creative_active_sessions_project_idx ON public.creative_active_sessions(project_id,last_tick) WHERE active AND NOT ended;
CREATE TABLE IF NOT EXISTS public.creative_player_totals(
 project_id uuid NOT NULL REFERENCES public.creative_projects(id) ON DELETE CASCADE,
 user_id uuid NOT NULL, active_seconds bigint NOT NULL DEFAULT 0 CHECK(active_seconds>=0),
 qualified_plays bigint NOT NULL DEFAULT 0 CHECK(qualified_plays>=0),
 first_played timestamptz NOT NULL DEFAULT now(), last_played timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(project_id,user_id)
);
CREATE TABLE IF NOT EXISTS public.creative_daily_activity(
 project_id uuid NOT NULL REFERENCES public.creative_projects(id) ON DELETE CASCADE,
 activity_date date NOT NULL, user_id uuid NOT NULL,
 active_seconds bigint NOT NULL DEFAULT 0 CHECK(active_seconds>=0),
 qualified_plays bigint NOT NULL DEFAULT 0 CHECK(qualified_plays>=0),
 PRIMARY KEY(project_id,activity_date,user_id)
);
CREATE TABLE IF NOT EXISTS public.creative_ratings (
 project_id uuid NOT NULL REFERENCES public.creative_projects(id) ON DELETE CASCADE,
 user_id uuid NOT NULL, score smallint NOT NULL CHECK(score BETWEEN 1 AND 5),
 updated_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(project_id,user_id)
);
CREATE TABLE IF NOT EXISTS public.creative_test_invites(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), project_id uuid NOT NULL REFERENCES public.creative_projects(id) ON DELETE CASCADE,
 version_id uuid NOT NULL REFERENCES public.creative_versions(id), code_hash text UNIQUE NOT NULL CHECK(code_hash~'^[0-9a-f]{64}$'),
 expires_at timestamptz NOT NULL, revoked boolean NOT NULL DEFAULT false, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS creative_test_invites_project_idx ON public.creative_test_invites(project_id,created_at DESC);
CREATE TABLE IF NOT EXISTS public.creative_test_grants(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), invite_id uuid NOT NULL REFERENCES public.creative_test_invites(id) ON DELETE CASCADE,
 user_id uuid NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(invite_id,user_id)
);
CREATE INDEX IF NOT EXISTS creative_test_grants_user_idx ON public.creative_test_grants(user_id);
CREATE TABLE IF NOT EXISTS public.creative_reports(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), project_id uuid NOT NULL REFERENCES public.creative_projects(id) ON DELETE CASCADE,
 reporter_id uuid NOT NULL, reason text NOT NULL CHECK(char_length(reason) BETWEEN 3 AND 500),
 state text NOT NULL DEFAULT 'open' CHECK(state IN ('open','resolved')), created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(project_id,reporter_id)
);
CREATE INDEX IF NOT EXISTS creative_reports_open_idx ON public.creative_reports(created_at DESC) WHERE state='open';
DO $$ DECLARE n text; BEGIN
 FOREACH n IN ARRAY ARRAY['creative_integrations','creative_active_sessions','creative_player_totals','creative_daily_activity','creative_ratings','creative_test_invites','creative_test_grants','creative_reports'] LOOP
  EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',n);
  EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY',n);
  EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC,anon,authenticated',n);
  EXECUTE format('GRANT SELECT,INSERT,UPDATE,DELETE ON public.%I TO service_role',n);
 END LOOP;
END $$;
-- Public and owner preview, plus active test grant; test access shares own saves.
CREATE OR REPLACE FUNCTION public.creative_has_access(p_uid uuid,p_project uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path=pg_catalog,public AS $$
 SELECT EXISTS(SELECT 1 FROM public.creative_projects p WHERE p.id=p_project AND p.archived_at IS NULL AND
 (p.owner_id=p_uid OR (NOT p.hidden AND ((p.visibility='public' AND p.published_version_id IS NOT NULL)
 OR EXISTS(SELECT 1 FROM public.creative_test_grants g JOIN public.creative_test_invites i ON i.id=g.invite_id
 JOIN public.creative_versions v ON v.id=i.version_id
 WHERE g.user_id=p_uid AND i.project_id=p.id AND NOT i.revoked AND i.expires_at>now() AND v.status='ready')))))
$$;
-- Save preserves N05 format and limits, adds tester access and hidden/archived checks.
CREATE OR REPLACE FUNCTION public.creative_save_value(p_uid uuid,p_project uuid,p_key text,p_value jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,public AS $$
DECLARE n integer; b bigint;
BEGIN
 PERFORM pg_advisory_xact_lock(hashtextextended('creative-save:'||p_uid::text||':'||p_project::text,0));
 IF NOT public.creative_has_access(p_uid,p_project) THEN RAISE EXCEPTION 'GAME_FORBIDDEN'; END IF;
 p_value:=coalesce(p_value,'null'::jsonb);
 IF p_key !~ '^[A-Za-z0-9_.-]{1,64}$' OR octet_length(p_value::text)>65536 THEN RAISE EXCEPTION 'SAVE_LIMIT'; END IF;
 SELECT count(*),coalesce(sum(octet_length(value::text)),0) INTO n,b FROM public.creative_saves WHERE user_id=p_uid AND project_id=p_project AND key<>p_key;
 IF n>=16 OR b+octet_length(p_value::text)>262144 THEN RAISE EXCEPTION 'SAVE_LIMIT'; END IF;
 IF EXISTS(SELECT 1 FROM public.creative_saves WHERE user_id=p_uid AND project_id=p_project AND key=p_key AND value=p_value) THEN RETURN jsonb_build_object('ok',true); END IF;
 IF EXISTS(SELECT 1 FROM public.creative_saves WHERE user_id=p_uid AND project_id=p_project AND key=p_key AND updated_at>now()-interval '1 second') THEN RAISE EXCEPTION 'SAVE_TOO_FAST'; END IF;
 INSERT INTO public.creative_saves(project_id,user_id,key,value) VALUES(p_project,p_uid,p_key,p_value)
 ON CONFLICT(project_id,user_id,key) DO UPDATE SET value=EXCLUDED.value,updated_at=now();
 RETURN jsonb_build_object('ok',true);
END $$;
-- Creator project archive/restore (saves retained); archived projects don't count toward 5 active projects.
CREATE OR REPLACE FUNCTION public.creative_create_project(p_uid uuid,p_no text,p_nick text,p_title text,p_description text)
RETURNS public.creative_projects LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,public AS $$
DECLARE r public.creative_projects;
BEGIN
 PERFORM pg_advisory_xact_lock(hashtextextended('creative-owner:'||p_uid::text,0));
 IF (SELECT count(*) FROM public.creative_projects WHERE owner_id=p_uid AND archived_at IS NULL)>=5 OR
 (SELECT count(*) FROM public.creative_projects WHERE owner_id=p_uid)>=20 THEN RAISE EXCEPTION 'PROJECT_LIMIT'; END IF;
 INSERT INTO public.creative_creators(user_id,account_number,nickname) VALUES(p_uid,p_no,p_nick)
 ON CONFLICT(user_id) DO UPDATE SET nickname=EXCLUDED.nickname,account_number=EXCLUDED.account_number;
 INSERT INTO public.creative_projects(owner_id,title,description) VALUES(p_uid,p_title,p_description) RETURNING * INTO r;
 RETURN r;
END $$;
CREATE OR REPLACE FUNCTION public.creative_archive_project(p_uid uuid,p_project uuid,p_archive boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,public AS $$
DECLARE p public.creative_projects;
BEGIN
 PERFORM pg_advisory_xact_lock(hashtextextended('creative-owner:'||p_uid::text,0));
 SELECT * INTO p FROM public.creative_projects WHERE id=p_project AND owner_id=p_uid FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'NOT_OWNER'; END IF;
 IF NOT p_archive AND p.archived_at IS NOT NULL AND (SELECT count(*) FROM public.creative_projects WHERE owner_id=p_uid AND archived_at IS NULL)>=5 THEN RAISE EXCEPTION 'PROJECT_LIMIT'; END IF;
 UPDATE public.creative_projects SET archived_at=CASE WHEN p_archive THEN coalesce(archived_at,now()) ELSE NULL END,visibility='private',updated_at=now() WHERE id=p.id;
 RETURN jsonb_build_object('ok',true);
END $$;
CREATE OR REPLACE FUNCTION public.creative_publish_version(p_uid uuid,p_project uuid,p_version uuid,p_public boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,public AS $$
DECLARE p public.creative_projects; v public.creative_versions;
BEGIN
 SELECT * INTO p FROM public.creative_projects WHERE id=p_project AND owner_id=p_uid FOR UPDATE;
 IF NOT FOUND OR p.archived_at IS NOT NULL THEN RAISE EXCEPTION 'NOT_OWNER'; END IF;
 IF p_public THEN
  IF p.hidden THEN RAISE EXCEPTION 'GAME_HIDDEN'; END IF;
  SELECT * INTO v FROM public.creative_versions WHERE id=p_version AND project_id=p_project FOR UPDATE;
  IF NOT FOUND OR v.status<>'ready' THEN RAISE EXCEPTION 'VERSION_NOT_READY'; END IF;
  UPDATE public.creative_projects SET visibility='public',published_version_id=p_version,published_at=coalesce(published_at,now()),updated_at=now() WHERE id=p_project;
 ELSE
  UPDATE public.creative_projects SET visibility='private',updated_at=now() WHERE id=p_project;
 END IF;
 RETURN jsonb_build_object('ok',true);
END $$;
-- Upload lease: version deletion must not race file upload. Retry lease expires after 10 min.
CREATE OR REPLACE FUNCTION public.creative_claim_upload(p_uid uuid,p_version uuid,p_path text)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,public AS $$
DECLARE v public.creative_versions; f public.creative_files;
BEGIN
 SELECT vv.* INTO v FROM public.creative_versions vv JOIN public.creative_projects p ON p.id=vv.project_id WHERE vv.id=p_version AND p.owner_id=p_uid AND p.archived_at IS NULL FOR UPDATE OF vv;
 IF NOT FOUND OR v.status<>'staging' THEN RAISE EXCEPTION 'UPLOAD_CLOSED'; END IF;
 SELECT * INTO f FROM public.creative_files WHERE version_id=p_version AND path=p_path FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'FILE_NOT_FOUND'; END IF;
 IF f.uploaded THEN RETURN jsonb_build_object('already',true); END IF;
 IF f.uploading_at>now()-interval '10 minutes' THEN RAISE EXCEPTION 'UPLOAD_BUSY'; END IF;
 UPDATE public.creative_files SET uploading_at=now() WHERE version_id=p_version AND path=p_path;
 RETURN jsonb_build_object('already',false,'size_bytes',f.size_bytes,'sha256',f.sha256);
END $$;
CREATE OR REPLACE FUNCTION public.creative_finish_upload(p_uid uuid,p_version uuid,p_path text)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,public AS $$
DECLARE v public.creative_versions;
BEGIN
 SELECT vv.* INTO v FROM public.creative_versions vv JOIN public.creative_projects p ON p.id=vv.project_id WHERE vv.id=p_version AND p.owner_id=p_uid FOR UPDATE OF vv;
 IF NOT FOUND OR v.status<>'staging' THEN RAISE EXCEPTION 'UPLOAD_CLOSED'; END IF;
 UPDATE public.creative_files SET uploaded=true,uploading_at=NULL WHERE version_id=p_version AND path=p_path;
 IF NOT FOUND THEN RAISE EXCEPTION 'FILE_NOT_FOUND'; END IF;
 RETURN jsonb_build_object('ok',true);
END $$;
CREATE OR REPLACE FUNCTION public.creative_delete_version_begin(p_uid uuid,p_version uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,public AS $$
DECLARE p public.creative_projects; v public.creative_versions; pid uuid;
BEGIN
 SELECT project_id INTO pid FROM public.creative_versions WHERE id=p_version;
 SELECT * INTO p FROM public.creative_projects WHERE id=pid AND owner_id=p_uid FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'NOT_OWNER'; END IF;
 SELECT * INTO v FROM public.creative_versions WHERE id=p_version FOR UPDATE;
 IF v.status='discarded' THEN RETURN jsonb_build_object('done',true,'project',pid); END IF;
 IF p.visibility='public' AND p.published_version_id=p_version THEN RAISE EXCEPTION 'VERSION_PUBLISHED'; END IF;
 IF EXISTS(SELECT 1 FROM public.creative_files WHERE version_id=p_version AND NOT uploaded AND uploading_at>now()-interval '10 minutes') THEN RAISE EXCEPTION 'UPLOAD_BUSY'; END IF;
 UPDATE public.creative_versions SET status='deleting' WHERE id=p_version;
 UPDATE public.creative_projects SET published_version_id=NULL WHERE id=pid AND published_version_id=p_version;
 UPDATE public.creative_test_invites SET revoked=true WHERE version_id=p_version;
 RETURN jsonb_build_object('done',false,'project',pid);
END $$;
CREATE OR REPLACE FUNCTION public.creative_delete_version_finish(p_uid uuid,p_version uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,public AS $$
DECLARE v public.creative_versions;
BEGIN
 SELECT vv.* INTO v FROM public.creative_versions vv JOIN public.creative_projects p ON p.id=vv.project_id WHERE vv.id=p_version AND p.owner_id=p_uid FOR UPDATE OF vv;
 IF NOT FOUND THEN RAISE EXCEPTION 'NOT_OWNER'; END IF;
 IF v.status='discarded' THEN RETURN jsonb_build_object('ok',true); END IF;
 IF v.status<>'deleting' THEN RAISE EXCEPTION 'VERSION_NOT_READY'; END IF;
 DELETE FROM public.creative_files WHERE version_id=p_version;
 DELETE FROM public.creative_integrations WHERE version_id=p_version;
 UPDATE public.creative_versions SET status='discarded' WHERE id=p_version;
 RETURN jsonb_build_object('ok',true);
END $$;
CREATE OR REPLACE FUNCTION public.creative_redeem_invite(p_uid uuid,p_hash text)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,public AS $$
DECLARE i public.creative_test_invites; g uuid;
BEGIN
 SELECT ii.* INTO i FROM public.creative_test_invites ii JOIN public.creative_projects p ON p.id=ii.project_id JOIN public.creative_versions v ON v.id=ii.version_id
 WHERE ii.code_hash=p_hash AND NOT ii.revoked AND ii.expires_at>now() AND NOT p.hidden AND p.archived_at IS NULL AND v.status='ready' FOR UPDATE OF ii;
 IF NOT FOUND THEN RAISE EXCEPTION 'INVITE_INVALID'; END IF;
 -- 한 초대당 최대 30명.
 IF NOT EXISTS(SELECT 1 FROM public.creative_test_grants WHERE invite_id=i.id AND user_id=p_uid)
 AND (SELECT count(*) FROM public.creative_test_grants WHERE invite_id=i.id)>=30 THEN RAISE EXCEPTION 'INVITE_FULL'; END IF;
 INSERT INTO public.creative_test_grants(invite_id,user_id) VALUES(i.id,p_uid) ON CONFLICT(invite_id,user_id) DO UPDATE SET user_id=EXCLUDED.user_id RETURNING id INTO g;
 RETURN jsonb_build_object('project',i.project_id,'version',i.version_id,'grant',g);
END $$;
-- One ongoing public play session per account. Owner/preview/test sessions never qualify.
CREATE OR REPLACE FUNCTION public.creative_play_start(p_uid uuid,p_project uuid,p_version uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,public AS $$
DECLARE sid uuid:=gen_random_uuid();
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.creative_projects WHERE id=p_project AND owner_id<>p_uid AND visibility='public' AND NOT hidden AND archived_at IS NULL AND published_version_id=p_version) THEN RETURN jsonb_build_object('session',NULL); END IF;
 INSERT INTO public.creative_active_sessions(user_id,session_id,project_id,version_id) VALUES(p_uid,sid,p_project,p_version)
 ON CONFLICT(user_id) DO UPDATE SET session_id=sid,project_id=p_project,version_id=p_version,started_at=now(),last_tick=now(),active=false,ended=false,credited_seconds=0,qualified=false;
 RETURN jsonb_build_object('session',sid);
END $$;
CREATE OR REPLACE FUNCTION public.creative_play_tick(p_uid uuid,p_session uuid,p_active boolean,p_end boolean DEFAULT false)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,public AS $$
DECLARE s public.creative_active_sessions; t timestamptz:=clock_timestamp(); elapsed int; credit int:=0; qualifying int:=0; d date; prev_d date; start_t timestamptz; part int:=0;
BEGIN
 SELECT * INTO s FROM public.creative_active_sessions WHERE user_id=p_uid AND session_id=p_session FOR UPDATE;
 IF NOT FOUND OR s.ended THEN RETURN jsonb_build_object('ok',true,'ended',true,'credited',0); END IF;
 IF NOT EXISTS(SELECT 1 FROM public.creative_projects WHERE id=s.project_id AND visibility='public' AND NOT hidden AND archived_at IS NULL AND published_version_id=s.version_id AND owner_id<>p_uid) THEN
  UPDATE public.creative_active_sessions SET ended=true,active=false WHERE user_id=p_uid;
  RETURN jsonb_build_object('ok',true,'ended',true,'credited',0);
 END IF;
 elapsed:=greatest(0,floor(extract(epoch FROM t-s.last_tick))::int);
 IF elapsed<15 AND NOT p_end THEN RETURN jsonb_build_object('ok',true,'credited',0,'qualified',s.qualified,'seconds',s.credited_seconds); END IF;
 IF s.active AND p_active AND elapsed<=90 THEN credit:=least(60,elapsed); END IF;
 IF p_end THEN credit:=0; END IF;
 IF NOT s.qualified AND s.credited_seconds+credit>=60 THEN qualifying:=1; END IF;
 UPDATE public.creative_active_sessions SET last_tick=t,active=p_active AND NOT p_end,ended=p_end,credited_seconds=credited_seconds+credit,qualified=qualified OR qualifying=1 WHERE user_id=p_uid;
 IF credit>0 THEN
  INSERT INTO public.creative_player_totals(project_id,user_id,active_seconds,qualified_plays,first_played,last_played)
  VALUES(s.project_id,p_uid,credit,qualifying,t,t) ON CONFLICT(project_id,user_id) DO UPDATE SET active_seconds=creative_player_totals.active_seconds+EXCLUDED.active_seconds,qualified_plays=creative_player_totals.qualified_plays+EXCLUDED.qualified_plays,last_played=t;
  d:=(t AT TIME ZONE 'Asia/Seoul')::date; start_t:=t-make_interval(secs=>credit); prev_d:=(start_t AT TIME ZONE 'Asia/Seoul')::date;
  IF prev_d<>d THEN
   part:=least(credit,greatest(0,floor(extract(epoch FROM (d::timestamp AT TIME ZONE 'Asia/Seoul')-start_t))::int));
   IF part>0 THEN
    INSERT INTO public.creative_daily_activity(project_id,activity_date,user_id,active_seconds,qualified_plays) VALUES(s.project_id,prev_d,p_uid,part,0)
    ON CONFLICT(project_id,activity_date,user_id) DO UPDATE SET active_seconds=creative_daily_activity.active_seconds+EXCLUDED.active_seconds;
   END IF;
  END IF;
  INSERT INTO public.creative_daily_activity(project_id,activity_date,user_id,active_seconds,qualified_plays) VALUES(s.project_id,d,p_uid,credit-part,qualifying)
  ON CONFLICT(project_id,activity_date,user_id) DO UPDATE SET active_seconds=creative_daily_activity.active_seconds+EXCLUDED.active_seconds,qualified_plays=creative_daily_activity.qualified_plays+EXCLUDED.qualified_plays;
 END IF;
 RETURN jsonb_build_object('ok',true,'credited',credit,'qualified',s.qualified OR qualifying=1,'seconds',s.credited_seconds+credit,'ended',p_end);
END $$;
CREATE OR REPLACE FUNCTION public.creative_rate(p_uid uuid,p_project uuid,p_score smallint)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,public AS $$
BEGIN
 IF p_score NOT BETWEEN 1 AND 5 THEN RAISE EXCEPTION 'BAD_RATING'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.creative_projects WHERE id=p_project AND visibility='public' AND NOT hidden AND archived_at IS NULL AND owner_id<>p_uid AND published_version_id IS NOT NULL)
 OR NOT EXISTS(SELECT 1 FROM public.creative_player_totals WHERE project_id=p_project AND user_id=p_uid AND active_seconds>=120 AND qualified_plays>0) THEN RAISE EXCEPTION 'RATING_NOT_ELIGIBLE'; END IF;
 INSERT INTO public.creative_ratings(project_id,user_id,score) VALUES(p_project,p_uid,p_score)
 ON CONFLICT(project_id,user_id) DO UPDATE SET score=EXCLUDED.score,updated_at=now();
 RETURN jsonb_build_object('ok',true);
END $$;
CREATE OR REPLACE FUNCTION public.creative_stats(p_project uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path=pg_catalog,public AS $$
 SELECT jsonb_build_object('players',a.players,'plays',a.plays,'seconds',a.seconds,'returning',a.returning_players,'live',l.live,'rating',r.rating,'rating_count',r.rating_count)
 FROM (SELECT count(*) FILTER(WHERE qualified_plays>0) players,coalesce(sum(qualified_plays),0) plays,coalesce(sum(active_seconds),0) seconds,count(*) FILTER(WHERE qualified_plays>1) AS returning_players FROM public.creative_player_totals WHERE project_id=p_project) a
 CROSS JOIN (SELECT count(*) live FROM public.creative_active_sessions s JOIN public.creative_projects p ON p.id=s.project_id WHERE s.project_id=p_project AND s.active AND NOT s.ended AND s.last_tick>now()-interval '90 seconds' AND p.visibility='public' AND NOT p.hidden AND p.archived_at IS NULL AND p.published_version_id=s.version_id) l
 CROSS JOIN (SELECT coalesce(round(avg(score),2),0) rating,count(*) rating_count FROM public.creative_ratings WHERE project_id=p_project) r
$$;
CREATE OR REPLACE FUNCTION public.creative_catalog(p_query text,p_sort text,p_genre text,p_creator text,p_offset integer,p_limit integer)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path=pg_catalog,public AS $$
 WITH candidates AS (
 SELECT p.id,p.title,p.description,p.genre,p.has_thumbnail,p.published_at,p.updated_at,c.nickname AS creator,c.account_number AS creator_no,public.creative_stats(p.id) AS stats
 FROM public.creative_projects p JOIN public.creative_creators c ON c.user_id=p.owner_id
 WHERE p.visibility='public' AND p.published_version_id IS NOT NULL AND NOT p.hidden AND p.archived_at IS NULL
 AND (coalesce(p_query,'')='' OR strpos(lower(p.title||' '||p.description||' '||c.nickname),lower(left(p_query,80)))>0)
 AND (coalesce(p_genre,'')='' OR p.genre=p_genre) AND (coalesce(p_creator,'')='' OR c.account_number=p_creator)
 ), ranked AS (
 SELECT *,row_number() OVER(ORDER BY
 CASE WHEN p_sort='popular' THEN (stats->>'plays')::numeric END DESC NULLS LAST,
 CASE WHEN p_sort='rating' THEN (stats->>'rating')::numeric END DESC NULLS LAST,
 CASE WHEN p_sort='rating' THEN (stats->>'rating_count')::numeric END DESC NULLS LAST,
 CASE WHEN p_sort='live' THEN (stats->>'live')::numeric END DESC NULLS LAST,
 CASE WHEN p_sort='time' THEN (stats->>'seconds')::numeric END DESC NULLS LAST,
 published_at DESC NULLS LAST,id) AS ordinal FROM candidates
 ), page AS (SELECT * FROM ranked ORDER BY ordinal
 OFFSET greatest(0,least(coalesce(p_offset,0),10000)) LIMIT greatest(1,least(coalesce(p_limit,24),50))
 ) SELECT jsonb_build_object('games',coalesce((SELECT jsonb_agg(to_jsonb(page)-'ordinal' ORDER BY ordinal) FROM page),'[]'::jsonb),'total',(SELECT count(*) FROM candidates))
$$;
CREATE OR REPLACE FUNCTION public.creative_daily_summary(p_project uuid,p_days integer)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path=pg_catalog,public AS $$
 SELECT coalesce(jsonb_agg(to_jsonb(x) ORDER BY x.activity_date),'[]'::jsonb) FROM (
 SELECT activity_date,coalesce(sum(active_seconds),0) AS seconds,coalesce(sum(qualified_plays),0) AS plays,count(*) FILTER(WHERE qualified_plays>0) AS players
 FROM public.creative_daily_activity WHERE project_id=p_project AND activity_date >= (now() AT TIME ZONE 'Asia/Seoul')::date-(greatest(1,least(coalesce(p_days,14),90))-1)
 GROUP BY activity_date
 ) x
$$;
-- RPC permissions: explicit deny public and direct browser roles.
DO $$ DECLARE f record; BEGIN
 FOR f IN SELECT p.oid::regprocedure AS sig FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname IN
 ('creative_has_access','creative_save_value','creative_create_project','creative_archive_project','creative_publish_version','creative_claim_upload','creative_finish_upload','creative_delete_version_begin','creative_delete_version_finish','creative_redeem_invite','creative_play_start','creative_play_tick','creative_rate','creative_stats','creative_catalog','creative_daily_summary')
 LOOP EXECUTE 'REVOKE ALL ON FUNCTION '||f.sig||' FROM PUBLIC,anon,authenticated'; EXECUTE 'GRANT EXECUTE ON FUNCTION '||f.sig||' TO service_role'; END LOOP;
END $$;
NOTIFY pgrst,'reload schema';
COMMIT;
