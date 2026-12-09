-- 64 / 랭킹 Tester 권한 표시. 63번 적용 후 실행.
BEGIN;
DO $$ BEGIN
 IF to_regclass('public.game_tester_roles') IS NULL OR to_regprocedure('public.get_arcade_rank_20261209(text,text,integer)') IS NULL THEN RAISE EXCEPTION '랭킹 및 63번 테스터 패치를 먼저 적용하세요.'; END IF;
END $$;
CREATE OR REPLACE FUNCTION public.get_arcade_rank_20261209(p_token text,p_scope text,p_page integer DEFAULT 1)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,public AS $fn$
DECLARE
  v_user uuid := public._gemu_bank_user(p_token);
  v_week date := date_trunc('week',statement_timestamp() AT TIME ZONE 'Asia/Seoul')::date;
  v_started timestamptz;
  v_count bigint; v_mine bigint; v_page integer; v_pages integer;
  v_snapshot jsonb; v_rows jsonb := '[]'::jsonb; v_shop jsonb; r record;
  v_size constant integer := 30;
BEGIN
  IF v_user IS NULL OR NOT EXISTS(SELECT 1 FROM public.game_profiles WHERE id=v_user AND password_hash IS NOT NULL) THEN
    RAISE EXCEPTION 'RANK_AUTH_REQUIRED';
  END IF;
  IF p_scope IS NULL OR p_scope NOT IN ('weekly','all') THEN RAISE EXCEPTION 'RANK_BAD_SCOPE'; END IF;
  SELECT started_at INTO v_started FROM public.arcade_rank_install_20261209 WHERE singleton;
  -- 한 번 계산한 순위 스냅샷을 JSON에 보관하여 페이지/내 순위 간 일관성 유지.
  -- 순위가 같은 XP, 코인인 경우 낮은 계정 번호를 먼저 배치합니다.
  WITH scores AS (
    SELECT p.id,p.account_number,p.nickname,p.is_developer,p.is_teacher,
      coalesce(p.xp,0)::bigint AS total_xp,coalesce(p.coins,0)::bigint AS coins,
      CASE WHEN p_scope='weekly' THEN coalesce(w.xp_delta,0) ELSE coalesce(p.xp,0)::bigint END AS score
    FROM public.game_profiles p
    LEFT JOIN public.arcade_weekly_xp_20261209 w ON w.profile_id=p.id AND w.week_start=v_week
    WHERE p.password_hash IS NOT NULL
  ), ranked AS (
    SELECT *,row_number() OVER(ORDER BY score DESC,coins DESC,account_number ASC NULLS LAST,id ASC) AS rank
    FROM scores
  )
  , meta AS (
    SELECT count(*) AS n,max(rank) FILTER(WHERE id=v_user) AS mine,
      greatest(1,ceil(count(*)::numeric/v_size)::integer) AS pages FROM ranked
  ), bounds AS (
    SELECT *,least(pages,greatest(1,coalesce(p_page,1))) AS page FROM meta
  )
  SELECT b.n,b.mine,b.pages,b.page,
    coalesce((SELECT jsonb_agg(to_jsonb(q) ORDER BY q.rank) FROM ranked q
      WHERE q.rank > (b.page-1)::bigint*v_size AND q.rank <= b.page::bigint*v_size),'[]'::jsonb)
  INTO v_count,v_mine,v_pages,v_page,v_snapshot FROM bounds b;
  FOR r IN SELECT * FROM jsonb_to_recordset(v_snapshot) AS q(
    id uuid,account_number bigint,nickname text,is_developer boolean,is_teacher boolean,
    total_xp bigint,coins bigint,score bigint,rank bigint) ORDER BY rank
  LOOP
    v_shop := public.get_game_shop(r.id)::jsonb;
    IF v_shop IS NULL OR v_shop->>'ok' IS DISTINCT FROM 'true' THEN
      RAISE EXCEPTION 'RANK_AVATAR_UNAVAILABLE';
    END IF;
    v_rows := v_rows || jsonb_build_array(jsonb_build_object(
      'rank',r.rank,'nickname',r.nickname,'account_number',r.account_number::text,
      'is_developer',coalesce(r.is_developer,false),'is_teacher',coalesce(r.is_teacher,false),
      'is_tester',EXISTS(SELECT 1 FROM public.game_tester_roles t WHERE t.profile_id=r.id),
      'xp',r.score,'total_xp',r.total_xp,'coins',r.coins,
      'level',public._arcade_rank_level_20261209(r.total_xp),
      'avatar',coalesce(v_shop->'avatar','{}'::jsonb),'me',r.id=v_user));
  END LOOP;
  RETURN jsonb_build_object('ok',true,'scope',p_scope,'week_start',v_week,'week_end',v_week+6,
    'started_at',v_started,'page',v_page,'pages',v_pages,'count',v_count,'my_rank',v_mine,'rows',v_rows);
END;
$fn$;
REVOKE ALL ON FUNCTION public.get_arcade_rank_20261209(text,text,integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.get_arcade_rank_20261209(text,text,integer) TO anon,authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
