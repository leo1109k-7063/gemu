-- 57 / 아케이드 주간·전체 랭킹 (2026-12-09)
-- 운영 DB에 추가만 하는 패치. 기존 게임 보상/코인/XP/권한은 수정하지 않음.
-- 53 은행 인증 및 기존 아바타 상점 RPC가 필요합니다.
BEGIN;
DO $check$
BEGIN
  IF to_regprocedure('public._gemu_bank_user(text)') IS NULL
     OR to_regprocedure('public.get_game_shop(uuid)') IS NULL THEN
    RAISE EXCEPTION '기존 은행 인증(53) 및 get_game_shop(uuid) RPC를 확인하세요.';
  END IF;
  PERFORM id, nickname, account_number, xp, coins, is_developer, is_teacher, password_hash
    FROM public.game_profiles LIMIT 0;
END;
$check$;

CREATE TABLE IF NOT EXISTS public.arcade_rank_install_20261209 (
  singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),
  started_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
INSERT INTO public.arcade_rank_install_20261209(singleton) VALUES(true)
ON CONFLICT(singleton) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.arcade_weekly_xp_20261209 (
  week_start date NOT NULL,
  profile_id uuid NOT NULL REFERENCES public.game_profiles(id) ON DELETE CASCADE,
  xp_delta bigint NOT NULL DEFAULT 0,
  PRIMARY KEY(week_start, profile_id)
);
ALTER TABLE public.arcade_rank_install_20261209 ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.arcade_weekly_xp_20261209 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.arcade_rank_install_20261209, public.arcade_weekly_xp_20261209 FROM PUBLIC, anon, authenticated;

-- 각 주의 순증 XP: 기존 XP의 초기화 없이, 이후 변경분만 기록.
-- 동일 트랜잭션에서 집계하므로 보상 지급이 롤백되면 기록도 롤백됩니다.
CREATE OR REPLACE FUNCTION public._arcade_rank_track_xp_20261209()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,public AS $fn$
DECLARE
  v_delta bigint;
  v_week date := date_trunc('week',clock_timestamp() AT TIME ZONE 'Asia/Seoul')::date;
BEGIN
  IF TG_OP = 'INSERT' THEN
    v_delta := coalesce(NEW.xp,0)::bigint;
  ELSE
    v_delta := coalesce(NEW.xp,0)::bigint - coalesce(OLD.xp,0)::bigint;
  END IF;
  IF v_delta <> 0 THEN
    INSERT INTO public.arcade_weekly_xp_20261209 AS w(week_start,profile_id,xp_delta)
    VALUES(v_week,NEW.id,v_delta)
    ON CONFLICT(week_start,profile_id) DO UPDATE SET xp_delta=w.xp_delta+EXCLUDED.xp_delta;
  END IF;
  RETURN NEW;
END;
$fn$;
REVOKE ALL ON FUNCTION public._arcade_rank_track_xp_20261209() FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS arcade_rank_xp_insert_20261209 ON public.game_profiles;
CREATE TRIGGER arcade_rank_xp_insert_20261209 AFTER INSERT ON public.game_profiles
FOR EACH ROW EXECUTE FUNCTION public._arcade_rank_track_xp_20261209();
DROP TRIGGER IF EXISTS arcade_rank_xp_update_20261209 ON public.game_profiles;
CREATE TRIGGER arcade_rank_xp_update_20261209 AFTER UPDATE ON public.game_profiles
FOR EACH ROW WHEN (OLD.xp IS DISTINCT FROM NEW.xp)
EXECUTE FUNCTION public._arcade_rank_track_xp_20261209();

-- me.html의 Math.round(10 + (level-1)*40/29) 누적 레벨과 동일.
-- 기존 상점/교사 레벨 함수는 변경하지 않음.
CREATE OR REPLACE FUNCTION public._arcade_rank_level_20261209(p_xp bigint)
RETURNS integer LANGUAGE plpgsql IMMUTABLE SET search_path=pg_catalog AS $fn$
DECLARE v_level integer:=1; v_left bigint:=greatest(0,coalesce(p_xp,0)); v_need integer;
BEGIN
  WHILE v_level < 30 LOOP
    v_need := round(10 + (v_level-1)*40::numeric/29)::integer;
    EXIT WHEN v_left < v_need;
    v_left := v_left-v_need;
    v_level := v_level+1;
  END LOOP;
  RETURN v_level;
END;
$fn$;
REVOKE ALL ON FUNCTION public._arcade_rank_level_20261209(bigint) FROM PUBLIC,anon,authenticated;

-- 로그인 검증 후 순위에 필요한 필드만 반환. 토큰, UUID, 비밀번호 등은 반환하지 않음.
-- get_game_shop은 현재 마이페이지/상점에서 사용하는 아바타 원본입니다.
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
