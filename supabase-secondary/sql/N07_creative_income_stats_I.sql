-- 제2 DB 전용. N06 선행. 시간대별 최고 동접과 크리에이터 집계만 저장; 코인·버터 원장은 제1 DB.
BEGIN;
SET LOCAL lock_timeout='10s';
DO $$ BEGIN
 IF to_regclass('public.creative_daily_activity') IS NULL OR to_regprocedure('public.creative_play_tick(uuid,uuid,boolean,boolean)') IS NULL THEN RAISE EXCEPTION 'N06 먼저 적용'; END IF;
END $$;
CREATE TABLE IF NOT EXISTS public.creative_creator_hourly_peaks(
 creator_id uuid NOT NULL REFERENCES public.creative_creators(user_id), hour_start timestamptz NOT NULL, peak integer NOT NULL CHECK(peak>=0),
 PRIMARY KEY(creator_id,hour_start)
);
CREATE TABLE IF NOT EXISTS public.creative_game_hourly_peaks(
 project_id uuid NOT NULL REFERENCES public.creative_projects(id) ON DELETE CASCADE, hour_start timestamptz NOT NULL, peak integer NOT NULL CHECK(peak>=0),
 PRIMARY KEY(project_id,hour_start)
);
CREATE INDEX IF NOT EXISTS creative_income_firsts_idx ON public.creative_daily_activity(project_id,user_id,activity_date) WHERE qualified_plays>0;
DO $$ DECLARE n text; BEGIN
 FOREACH n IN ARRAY ARRAY['creative_creator_hourly_peaks','creative_game_hourly_peaks'] LOOP
  EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',n);
  EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY',n);
  EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC,anon,authenticated',n);
  EXECUTE format('GRANT SELECT,INSERT,UPDATE,DELETE ON public.%I TO service_role',n);
 END LOOP;
END $$;
CREATE OR REPLACE FUNCTION public.creative_record_hour_peak(p_project uuid)
RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,public AS $$
DECLARE owner uuid; t timestamptz; hr timestamptz; total integer; game_total integer;
BEGIN
 SELECT owner_id INTO owner FROM public.creative_projects WHERE id=p_project;
 IF owner IS NULL THEN RETURN; END IF;
 -- concurrent ticks for different players of the same creator are observed in commit order.
 PERFORM pg_advisory_xact_lock(hashtextextended('creative-hourly:'||owner::text,0));
 t:=clock_timestamp(); hr:=date_trunc('hour',t AT TIME ZONE 'Asia/Seoul') AT TIME ZONE 'Asia/Seoul';
 SELECT count(*)::int,count(*) FILTER(WHERE s.project_id=p_project)::int INTO total,game_total
 FROM public.creative_active_sessions s JOIN public.creative_projects p ON p.id=s.project_id
 WHERE p.owner_id=owner AND p.visibility='public' AND NOT p.hidden AND p.archived_at IS NULL AND p.published_version_id=s.version_id
 AND s.user_id<>owner AND s.active AND NOT s.ended AND s.last_tick>t-interval '90 seconds';
 IF total>0 THEN
  INSERT INTO public.creative_creator_hourly_peaks(creator_id,hour_start,peak) VALUES(owner,hr,total)
  ON CONFLICT(creator_id,hour_start) DO UPDATE SET peak=EXCLUDED.peak WHERE creative_creator_hourly_peaks.peak<EXCLUDED.peak;
 END IF;
 IF game_total>0 THEN
  INSERT INTO public.creative_game_hourly_peaks(project_id,hour_start,peak) VALUES(p_project,hr,game_total)
  ON CONFLICT(project_id,hour_start) DO UPDATE SET peak=EXCLUDED.peak WHERE creative_game_hourly_peaks.peak<EXCLUDED.peak;
 END IF;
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
 IF p_active AND NOT p_end THEN PERFORM public.creative_record_hour_peak(s.project_id); END IF;
 RETURN jsonb_build_object('ok',true,'credited',credit,'qualified',s.qualified OR qualifying=1,'seconds',s.credited_seconds+credit,'ended',p_end);
END $$;
-- One player/creator, no double-count across games. First qualifying day is based on N06 daily data.
CREATE OR REPLACE FUNCTION public.creative_income_metrics(p_uid uuid,p_day date)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path=pg_catalog,public AS $$
 WITH projects AS (SELECT id FROM public.creative_projects WHERE owner_id=p_uid),
 firsts AS (SELECT a.user_id,min(a.activity_date) first_day
  FROM public.creative_daily_activity a JOIN projects p ON p.id=a.project_id
  WHERE a.qualified_plays>0 AND a.activity_date<=p_day AND a.user_id<>p_uid GROUP BY a.user_id),
 today AS (SELECT a.user_id,sum(a.active_seconds) AS seconds,sum(a.qualified_plays) AS plays
  FROM public.creative_daily_activity a JOIN projects p ON p.id=a.project_id WHERE a.activity_date=p_day AND a.user_id<>p_uid GROUP BY a.user_id),
 cnt AS (SELECT count(*) cum,count(*) FILTER(WHERE first_day<p_day) prior FROM firsts),
 act AS (SELECT coalesce(sum(t.seconds),0) seconds,count(*) FILTER(WHERE t.plays>0) daily,count(*) FILTER(WHERE t.plays>0 AND f.first_day<p_day) returning_players FROM today t LEFT JOIN firsts f USING(user_id)),
 hours AS (SELECT h AS hr,coalesce(p.peak,0) AS peak FROM generate_series(0,23)h LEFT JOIN public.creative_creator_hourly_peaks p ON p.creator_id=p_uid AND p.hour_start=(p_day::timestamp+make_interval(hours=>h)) AT TIME ZONE 'Asia/Seoul')
 SELECT jsonb_build_object('creator_id',p_uid,'peak_sum',(SELECT sum(peak) FROM hours),'hourly_peaks',(SELECT jsonb_agg(peak ORDER BY hr) FROM hours),
 'cumulative_players',cnt.cum,'new_reward_players',CASE WHEN cnt.cum>=3 THEN cnt.cum-CASE WHEN cnt.prior>=3 THEN cnt.prior ELSE 0 END ELSE 0 END,
 'daily_players',act.daily,'active_seconds',act.seconds,'returning_players',act.returning_players) FROM cnt CROSS JOIN act
$$;
CREATE OR REPLACE FUNCTION public.creative_income_page(p_day date,p_after uuid,p_limit integer)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path=pg_catalog,public AS $$
 WITH picked AS(SELECT user_id FROM public.creative_creators WHERE (p_after IS NULL OR user_id>p_after) AND created_at < (p_day+1)::timestamp AT TIME ZONE 'Asia/Seoul' ORDER BY user_id LIMIT greatest(1,least(coalesce(p_limit,50),50))+1),
 page AS(SELECT user_id FROM picked ORDER BY user_id LIMIT greatest(1,least(coalesce(p_limit,50),50)))
 SELECT jsonb_build_object('rows',coalesce((SELECT jsonb_agg(public.creative_income_metrics(user_id,p_day)-'hourly_peaks' ORDER BY user_id) FROM page),'[]'::jsonb),'done',(SELECT count(*) FROM picked)<=greatest(1,least(coalesce(p_limit,50),50)))
$$;
CREATE OR REPLACE FUNCTION public.creative_income_game_details(p_uid uuid,p_day date)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path=pg_catalog,public AS $$
 SELECT coalesce(jsonb_agg(to_jsonb(x) ORDER BY x.title,x.id),'[]'::jsonb) FROM (
 SELECT p.id,p.title,
  coalesce((SELECT sum(a.active_seconds) FROM public.creative_daily_activity a WHERE a.project_id=p.id AND a.activity_date=p_day),0) AS active_seconds,
  (SELECT count(*) FROM public.creative_daily_activity a WHERE a.project_id=p.id AND a.activity_date=p_day AND a.qualified_plays>0) AS daily_players,
  coalesce((SELECT sum(a.qualified_plays) FROM public.creative_daily_activity a WHERE a.project_id=p.id AND a.activity_date=p_day),0) AS plays,
  (SELECT count(DISTINCT a.user_id) FROM public.creative_daily_activity a WHERE a.project_id=p.id AND a.activity_date<=p_day AND a.qualified_plays>0) AS cumulative_players,
  (SELECT count(*) FROM public.creative_daily_activity a WHERE a.project_id=p.id AND a.activity_date=p_day AND a.qualified_plays>0 AND EXISTS(SELECT 1 FROM public.creative_daily_activity b WHERE b.project_id=p.id AND b.user_id=a.user_id AND b.activity_date<p_day AND b.qualified_plays>0)) AS returning_players,
  coalesce((SELECT sum(h.peak) FROM public.creative_game_hourly_peaks h WHERE h.project_id=p.id AND h.hour_start >= p_day::timestamp AT TIME ZONE 'Asia/Seoul' AND h.hour_start < (p_day+1)::timestamp AT TIME ZONE 'Asia/Seoul'),0) AS peak_sum,
  public.creative_stats(p.id) AS all_stats
 FROM public.creative_projects p WHERE p.owner_id=p_uid
 )x
$$;
DO $$ DECLARE f record; BEGIN
 FOR f IN SELECT p.oid::regprocedure AS sig FROM pg_proc p WHERE p.pronamespace='public'::regnamespace AND p.proname IN ('creative_record_hour_peak','creative_play_tick','creative_income_metrics','creative_income_page','creative_income_game_details') LOOP
  EXECUTE 'REVOKE ALL ON FUNCTION '||f.sig||' FROM PUBLIC,anon,authenticated';
  EXECUTE 'GRANT EXECUTE ON FUNCTION '||f.sig||' TO service_role';
 END LOOP;
END $$;
NOTIFY pgrst,'reload schema';
COMMIT;
