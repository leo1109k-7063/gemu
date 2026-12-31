-- N05 / 제2 서버 전용. Creative Studio 초기 프로젝트/버전/파일/계정 저장.
-- Storage bucket creative-games 는 PRIVATE. client 직접 접근 금지. 기존 N01~04 변경 없음.
BEGIN;
SET LOCAL lock_timeout='10s';
DO $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM storage.buckets WHERE id='creative-games' AND NOT public) THEN
  RAISE EXCEPTION 'creative-games 비공개 Storage 버킷을 먼저 생성하세요';
 END IF;
END $$;
-- 기존 Storage permissive 정책이 있더라도 창작 버킷의 공개 클라이언트 접근을 차단.
-- 다른 버킷에는 항상 true이므로 기존 정책에 영향 없음. service_role은 RLS bypass.
DROP POLICY IF EXISTS gemu_creative_private_objects ON storage.objects;
CREATE POLICY gemu_creative_private_objects ON storage.objects AS RESTRICTIVE
 FOR ALL TO anon,authenticated USING(bucket_id<>'creative-games') WITH CHECK(bucket_id<>'creative-games');
DROP POLICY IF EXISTS gemu_creative_private_bucket ON storage.buckets;
CREATE POLICY gemu_creative_private_bucket ON storage.buckets AS RESTRICTIVE
 FOR ALL TO anon,authenticated USING(id<>'creative-games') WITH CHECK(id<>'creative-games');
CREATE TABLE IF NOT EXISTS public.creative_creators (
 user_id uuid PRIMARY KEY, account_number text NOT NULL, nickname text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.creative_projects (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 owner_id uuid NOT NULL REFERENCES public.creative_creators(user_id),
 title text NOT NULL CHECK(char_length(title) BETWEEN 1 AND 80),
 description text NOT NULL DEFAULT '' CHECK(char_length(description)<=1000),
 visibility text NOT NULL DEFAULT 'private' CHECK(visibility IN ('private','public')),
 published_version_id uuid,
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.creative_versions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 project_id uuid NOT NULL REFERENCES public.creative_projects(id) ON DELETE CASCADE,
 version_no integer NOT NULL CHECK(version_no>0),
 entrypoint text NOT NULL,
 status text NOT NULL DEFAULT 'staging' CHECK(status IN ('staging','ready','discarded')),
 total_bytes bigint NOT NULL CHECK(total_bytes BETWEEN 1 AND 52428800),
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(project_id,version_no)
);
CREATE TABLE IF NOT EXISTS public.creative_files (
 version_id uuid NOT NULL REFERENCES public.creative_versions(id) ON DELETE CASCADE,
 path text NOT NULL CHECK(char_length(path) BETWEEN 1 AND 200),
 size_bytes integer NOT NULL CHECK(size_bytes BETWEEN 0 AND 8388608),
 sha256 text NOT NULL CHECK(sha256 ~ '^[0-9a-f]{64}$'),
 uploaded boolean NOT NULL DEFAULT false,
 PRIMARY KEY(version_id,path)
);
CREATE TABLE IF NOT EXISTS public.creative_saves (
 project_id uuid NOT NULL REFERENCES public.creative_projects(id) ON DELETE CASCADE,
 user_id uuid NOT NULL,
 key text NOT NULL CHECK(key ~ '^[A-Za-z0-9_.-]{1,64}$'),
 value jsonb NOT NULL CHECK(octet_length(value::text)<=65536),
 updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(project_id,user_id,key)
);
CREATE INDEX IF NOT EXISTS creative_projects_owner_idx ON public.creative_projects(owner_id,created_at DESC);
CREATE INDEX IF NOT EXISTS creative_projects_public_idx ON public.creative_projects(updated_at DESC) WHERE visibility='public';
CREATE INDEX IF NOT EXISTS creative_versions_project_idx ON public.creative_versions(project_id,version_no DESC);
DO $$ DECLARE n text; BEGIN
 FOREACH n IN ARRAY ARRAY['creative_creators','creative_projects','creative_versions','creative_files','creative_saves'] LOOP
  EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',n);
  EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY',n);
  EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC,anon,authenticated',n);
  EXECUTE format('GRANT SELECT,INSERT,UPDATE,DELETE ON public.%I TO service_role',n);
 END LOOP;
END $$;
-- 원자적 신규 프로젝트 생성 / 5개 제한. Creator 지위는 최초 프로젝트 생성 시 기록.
CREATE OR REPLACE FUNCTION public.creative_create_project(p_uid uuid,p_no text,p_nick text,p_title text,p_description text)
RETURNS public.creative_projects LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,public AS $$
DECLARE r public.creative_projects;
BEGIN
 PERFORM pg_advisory_xact_lock(hashtextextended('creative-owner:'||p_uid::text,0));
 IF (SELECT count(*) FROM public.creative_projects WHERE owner_id=p_uid)>=5 THEN RAISE EXCEPTION 'PROJECT_LIMIT'; END IF;
 INSERT INTO public.creative_creators(user_id,account_number,nickname) VALUES(p_uid,p_no,p_nick)
 ON CONFLICT(user_id) DO UPDATE SET nickname=EXCLUDED.nickname,account_number=EXCLUDED.account_number;
 INSERT INTO public.creative_projects(owner_id,title,description) VALUES(p_uid,p_title,p_description) RETURNING * INTO r;
 RETURN r;
END $$;
CREATE OR REPLACE FUNCTION public.creative_create_version(p_uid uuid,p_project uuid,p_entry text,p_manifest jsonb)
RETURNS public.creative_versions LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,public AS $$
DECLARE r public.creative_versions; v_total bigint; v_no integer; v_count integer;
BEGIN
 PERFORM pg_advisory_xact_lock(hashtextextended('creative-global-storage-quota',0));
 PERFORM pg_advisory_xact_lock(hashtextextended('creative-version:'||p_project::text,0));
 IF NOT EXISTS(SELECT 1 FROM public.creative_projects WHERE id=p_project AND owner_id=p_uid) THEN RAISE EXCEPTION 'NOT_OWNER'; END IF;
 IF (SELECT count(*) FROM public.creative_versions WHERE project_id=p_project AND status<>'discarded')>=5 THEN RAISE EXCEPTION 'VERSION_LIMIT'; END IF;
 IF jsonb_typeof(p_manifest) IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'BAD_MANIFEST'; END IF;
 SELECT count(*),sum(size_bytes) INTO v_count,v_total FROM jsonb_to_recordset(p_manifest) AS f(path text,size_bytes integer,sha256 text);
 IF v_count NOT BETWEEN 1 AND 256 OR v_total IS NULL OR v_total NOT BETWEEN 1 AND 52428800 THEN RAISE EXCEPTION 'FILE_LIMIT'; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_to_recordset(p_manifest) AS f(path text,size_bytes integer,sha256 text)
   WHERE path IS NULL OR path !~ '^[a-zA-Z0-9_ .@+/-]{1,200}$' OR path ~ '(^|/)\.{1,2}(/|$)' OR path LIKE '/%' OR path LIKE '%//%' OR path LIKE '%/'
   OR size_bytes IS NULL OR size_bytes NOT BETWEEN 0 AND 8388608 OR sha256 IS NULL OR sha256 !~ '^[0-9a-f]{64}$')
 THEN RAISE EXCEPTION 'BAD_MANIFEST'; END IF;
 -- 초기 운영 상한(예약/업로드 중 버전 포함): 전체 300 MiB, 회원 100 MiB.
 IF (SELECT coalesce(sum(total_bytes),0) FROM public.creative_versions WHERE status<>'discarded') + v_total > 314572800 THEN RAISE EXCEPTION 'STORAGE_GLOBAL_LIMIT'; END IF;
 IF (SELECT coalesce(sum(v.total_bytes),0) FROM public.creative_versions v JOIN public.creative_projects p ON p.id=v.project_id WHERE p.owner_id=p_uid AND v.status<>'discarded') + v_total > 104857600 THEN RAISE EXCEPTION 'STORAGE_USER_LIMIT'; END IF;
 IF NOT EXISTS(SELECT 1 FROM jsonb_to_recordset(p_manifest) AS f(path text,size_bytes integer,sha256 text) WHERE path=p_entry AND lower(path) LIKE '%.html') THEN RAISE EXCEPTION 'BAD_ENTRY'; END IF;
 SELECT coalesce(max(version_no),0)+1 INTO v_no FROM public.creative_versions WHERE project_id=p_project;
 INSERT INTO public.creative_versions(project_id,version_no,entrypoint,total_bytes) VALUES(p_project,v_no,p_entry,v_total) RETURNING * INTO r;
 INSERT INTO public.creative_files(version_id,path,size_bytes,sha256)
 SELECT r.id,path,size_bytes,sha256 FROM jsonb_to_recordset(p_manifest) AS f(path text,size_bytes integer,sha256 text);
 RETURN r;
END $$;
CREATE OR REPLACE FUNCTION public.creative_finalize_version(p_uid uuid,p_version uuid)
RETURNS public.creative_versions LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,public AS $$
DECLARE r public.creative_versions;
BEGIN
 SELECT v.* INTO r FROM public.creative_versions v JOIN public.creative_projects p ON p.id=v.project_id WHERE v.id=p_version AND p.owner_id=p_uid FOR UPDATE OF v;
 IF NOT FOUND THEN RAISE EXCEPTION 'NOT_OWNER'; END IF;
 IF r.status='ready' THEN RETURN r; END IF;
 IF r.status<>'staging' OR EXISTS(SELECT 1 FROM public.creative_files WHERE version_id=r.id AND NOT uploaded) THEN RAISE EXCEPTION 'UPLOAD_INCOMPLETE'; END IF;
 UPDATE public.creative_versions SET status='ready' WHERE id=r.id RETURNING * INTO r;
 RETURN r;
END $$;
-- 저장 항목당 64 KiB, 게임/계정당 16 항목 + 전체 256 KiB 제한, 레이스 방지.
CREATE OR REPLACE FUNCTION public.creative_save_value(p_uid uuid,p_project uuid,p_key text,p_value jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,public AS $$
DECLARE n integer; b bigint;
BEGIN
 PERFORM pg_advisory_xact_lock(hashtextextended('creative-save:'||p_uid::text||':'||p_project::text,0));
 IF NOT EXISTS(SELECT 1 FROM public.creative_projects WHERE id=p_project AND (owner_id=p_uid OR visibility='public')) THEN RAISE EXCEPTION 'GAME_FORBIDDEN'; END IF;
 p_value := coalesce(p_value,'null'::jsonb);
 IF p_key !~ '^[A-Za-z0-9_.-]{1,64}$' OR octet_length(p_value::text)>65536 THEN RAISE EXCEPTION 'SAVE_LIMIT'; END IF;
 SELECT count(*),coalesce(sum(octet_length(value::text)),0) INTO n,b FROM public.creative_saves WHERE user_id=p_uid AND project_id=p_project AND key<>p_key;
 IF n>=16 OR b+octet_length(p_value::text)>262144 THEN RAISE EXCEPTION 'SAVE_LIMIT'; END IF;
 IF EXISTS(SELECT 1 FROM public.creative_saves WHERE user_id=p_uid AND project_id=p_project AND key=p_key AND value=p_value) THEN RETURN jsonb_build_object('ok',true); END IF;
 IF EXISTS(SELECT 1 FROM public.creative_saves WHERE user_id=p_uid AND project_id=p_project AND key=p_key AND updated_at > now() - interval '1 second') THEN RAISE EXCEPTION 'SAVE_TOO_FAST'; END IF;
 INSERT INTO public.creative_saves(project_id,user_id,key,value) VALUES(p_project,p_uid,p_key,p_value)
 ON CONFLICT(project_id,user_id,key) DO UPDATE SET value=EXCLUDED.value,updated_at=now();
 RETURN jsonb_build_object('ok',true);
END $$;
REVOKE ALL ON FUNCTION public.creative_create_project(uuid,text,text,text,text),public.creative_create_version(uuid,uuid,text,jsonb),public.creative_finalize_version(uuid,uuid),public.creative_save_value(uuid,uuid,text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.creative_create_project(uuid,text,text,text,text),public.creative_create_version(uuid,uuid,text,jsonb),public.creative_finalize_version(uuid,uuid),public.creative_save_value(uuid,uuid,text,jsonb) TO service_role;
NOTIFY pgrst,'reload schema';
COMMIT;
