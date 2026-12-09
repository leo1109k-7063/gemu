-- 60 / 계정 일련번호 기반 오목 및 닉네임 변경 이력 (2026-12-09)
-- 1645 ZIP 기준. 53 인증, 22 온라인 오목, 48 온라인 XP 트리거 필요.
-- 기존 58_self_nickname_change_I.sql (별도 배포본)은 실행하지 마세요.
-- 백업 후 대국이 없는 시간에 실행. 데이터 삭제/보상 소급 없음.
BEGIN;
SET LOCAL lock_timeout='15s';
DO $check$
BEGIN
 IF to_regprocedure('public._gemu_bank_user(text)') IS NULL THEN RAISE EXCEPTION '53 인증 함수 없음'; END IF;
 PERFORM id,account_number,nickname,previous_nickname,previous_nickname_expires_at,created_at,password_hash,force_nickname_change,login_locked_until,login_failed_attempts,is_developer,coins,xp FROM public.game_profiles LIMIT 0;
 PERFORM id,black_nickname,white_nickname,winner_nickname,board,turn,status,created_at,updated_at FROM public.omok_online_games LIMIT 0;
 PERFORM id,nickname,created_at FROM public.omok_online_queue LIMIT 0;
 IF NOT EXISTS(SELECT 1 FROM pg_trigger WHERE tgrelid='public.omok_online_games'::regclass AND tgname='trg_pay_omok_online_xp_20261108' AND tgfoid=to_regprocedure('public.pay_omok_online_xp_20261108()') AND tgenabled IN ('O','A')) THEN
  RAISE EXCEPTION '48번 온라인 오목 XP 트리거가 확인되지 않습니다. 기존 보상 구조를 확인하세요.';
 END IF;
 IF to_regclass('public.omok_online_xp_claims_20261108') IS NULL THEN RAISE EXCEPTION '온라인 XP 중복 방지 테이블 없음'; END IF;
END;
$check$;
LOCK TABLE public.omok_online_queue,public.omok_online_games,public.game_profiles IN ACCESS EXCLUSIVE MODE;
DO $check$
BEGIN
 IF EXISTS(SELECT 1 FROM public.game_profiles WHERE account_number IS NULL) OR EXISTS(SELECT account_number FROM public.game_profiles GROUP BY account_number HAVING count(*)>1) THEN RAISE EXCEPTION '일련번호 누락 또는 중복: 먼저 확인 필요'; END IF;
END;$check$;
ALTER TABLE public.game_profiles ALTER COLUMN account_number SET NOT NULL;
CREATE TABLE IF NOT EXISTS public.game_nickname_history_20261209 (
 history_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 profile_id uuid NOT NULL, account_number bigint NOT NULL,
 old_nickname text NOT NULL,new_nickname text NOT NULL,
 changed_at timestamptz NOT NULL DEFAULT clock_timestamp(), source text NOT NULL
);
ALTER TABLE public.game_nickname_history_20261209 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.game_nickname_history_20261209 FROM PUBLIC,anon,authenticated;
CREATE INDEX IF NOT EXISTS game_nickname_history_no_idx ON public.game_nickname_history_20261209(account_number,history_id DESC);
-- 로그는 DB에서 기록: 본인 변경 외 교사 지정 후 로그인 시의 실제 변경도 포착.
CREATE OR REPLACE FUNCTION public._game_identity_guard_20261209() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $fn$
BEGIN
 IF NEW.account_number IS DISTINCT FROM OLD.account_number THEN RAISE EXCEPTION 'ACCOUNT_NUMBER_IMMUTABLE'; END IF;
 IF NEW.nickname IS DISTINCT FROM OLD.nickname THEN
  INSERT INTO public.game_nickname_history_20261209(profile_id,account_number,old_nickname,new_nickname,source)
  VALUES(OLD.id,OLD.account_number,OLD.nickname,NEW.nickname,CASE WHEN current_setting('gemu.nickname_change_source',true)='self' THEN 'self' WHEN coalesce(OLD.force_nickname_change,false) THEN 'teacher_forced' ELSE 'other' END);
 END IF;
 RETURN NEW;
END;$fn$;
DROP TRIGGER IF EXISTS game_identity_guard_20261209 ON public.game_profiles;
CREATE TRIGGER game_identity_guard_20261209 BEFORE UPDATE OF account_number,nickname ON public.game_profiles FOR EACH ROW EXECUTE FUNCTION public._game_identity_guard_20261209();
REVOKE ALL ON FUNCTION public._game_identity_guard_20261209() FROM PUBLIC,anon,authenticated;
-- Existing nickname values remain as historical snapshots; serials are the identities.
ALTER TABLE public.omok_online_games ADD COLUMN IF NOT EXISTS black_account_number bigint, ADD COLUMN IF NOT EXISTS white_account_number bigint, ADD COLUMN IF NOT EXISTS winner_account_number bigint;
ALTER TABLE public.omok_online_queue ADD COLUMN IF NOT EXISTS account_number bigint;
-- Migration uses only a unique candidate existing at game creation. Reused names with no surviving history cannot be proven.
CREATE OR REPLACE FUNCTION public._omok_legacy_no_20261209(p_name text,p_at timestamptz) RETURNS bigint
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public AS $fn$
 SELECT CASE WHEN count(*)=1 THEN min(account_number) END FROM public.game_profiles
 WHERE created_at<=p_at AND (lower(nickname)=lower(p_name) OR lower(previous_nickname)=lower(p_name));
$fn$;
REVOKE ALL ON FUNCTION public._omok_legacy_no_20261209(text,timestamptz) FROM PUBLIC,anon,authenticated;
CREATE TABLE IF NOT EXISTS public.omok_serial_migration_20261209 (
 game_id uuid PRIMARY KEY,black_name text,white_name text,winner_name text,
 black_no bigint,white_no bigint,winner_no bigint, migration_status text NOT NULL,
 migrated_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
ALTER TABLE public.omok_serial_migration_20261209 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.omok_serial_migration_20261209 FROM PUBLIC,anon,authenticated;
-- Audit snapshot of pre-patch games. Never re-map already-audited rows on rerun.
INSERT INTO public.omok_serial_migration_20261209(game_id,black_name,white_name,winner_name,black_no,white_no,winner_no,migration_status)
SELECT id,black_nickname,white_nickname,winner_nickname,b,w,
 CASE WHEN winner_nickname IS NULL THEN NULL WHEN lower(winner_nickname)=lower(black_nickname) THEN b WHEN lower(winner_nickname)=lower(white_nickname) THEN w END,
 CASE WHEN b IS NULL OR w IS NULL OR b=w OR (winner_nickname IS NOT NULL AND lower(winner_nickname) NOT IN (lower(black_nickname),lower(white_nickname))) OR (status='finished' AND winner_nickname IS NULL) THEN 'unresolved' ELSE 'inferred' END
FROM (SELECT g.*,public._omok_legacy_no_20261209(g.black_nickname,g.created_at) b,public._omok_legacy_no_20261209(g.white_nickname,g.created_at) w FROM public.omok_online_games g WHERE NOT EXISTS(SELECT 1 FROM public.omok_serial_migration_20261209 m WHERE m.game_id=g.id) AND black_account_number IS NULL AND white_account_number IS NULL) x
ON CONFLICT(game_id) DO NOTHING;
UPDATE public.omok_online_games g SET black_account_number=m.black_no,white_account_number=m.white_no,winner_account_number=m.winner_no
FROM public.omok_serial_migration_20261209 m WHERE g.id=m.game_id AND m.migration_status='inferred' AND g.black_account_number IS NULL AND g.white_account_number IS NULL;
-- Preserve all games. Old waiting entry is reset (not a played game); new matches use serials.
INSERT INTO public.omok_online_queue(id,nickname,account_number) VALUES(true,NULL,NULL) ON CONFLICT(id) DO NOTHING;
UPDATE public.omok_online_queue SET nickname=NULL,account_number=NULL,created_at=now() WHERE id=true;
CREATE INDEX IF NOT EXISTS omok_serial_black_idx ON public.omok_online_games(black_account_number,created_at DESC);
CREATE INDEX IF NOT EXISTS omok_serial_white_idx ON public.omok_online_games(white_account_number,created_at DESC);
CREATE OR REPLACE FUNCTION public._omok_serial_user_20261209(p_token text) RETURNS bigint
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $fn$
DECLARE u uuid:=public._gemu_bank_user(p_token); n bigint;
BEGIN SELECT account_number INTO n FROM public.game_profiles WHERE id=u; IF n IS NULL THEN RAISE EXCEPTION 'BANK_AUTH_REQUIRED'; END IF; RETURN n; END;$fn$;
REVOKE ALL ON FUNCTION public._omok_serial_user_20261209(text) FROM PUBLIC,anon,authenticated;
-- Current display names from serial, never as a permission check.
CREATE OR REPLACE FUNCTION public._omok_serial_view_20261209(g public.omok_online_games,n bigint) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public AS $fn$
 SELECT jsonb_build_object('ok',true,'game_id',g.id,'status',g.status,'board',g.board,'turn',CASE g.turn WHEN 1 THEN 'black' ELSE 'white' END,
 'color',CASE WHEN g.black_account_number=n THEN 'black' ELSE 'white' END,
 'black_account_number',g.black_account_number::text,'white_account_number',g.white_account_number::text,'winner_account_number',g.winner_account_number::text,
 'opponent_nickname',CASE WHEN g.black_account_number=n THEN coalesce(w.nickname,g.white_nickname) ELSE coalesce(b.nickname,g.black_nickname) END,
 'winner',CASE WHEN g.status='draw' THEN 'draw' WHEN g.winner_account_number=g.black_account_number THEN 'black' WHEN g.winner_account_number=g.white_account_number THEN 'white' END)
 FROM (SELECT 1) x LEFT JOIN public.game_profiles b ON b.account_number=g.black_account_number LEFT JOIN public.game_profiles w ON w.account_number=g.white_account_number;
$fn$;
REVOKE ALL ON FUNCTION public._omok_serial_view_20261209(public.omok_online_games,bigint) FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE FUNCTION public.omok_serial_join_20261209(p_token text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $fn$
DECLARE n bigint:=public._omok_serial_user_20261209(p_token); q public.omok_online_queue%ROWTYPE; g public.omok_online_games%ROWTYPE; bn text; wn text; v_board jsonb;
BEGIN
 SELECT * INTO q FROM public.omok_online_queue WHERE id=true FOR UPDATE;
 SELECT * INTO g FROM public.omok_online_games WHERE status='playing' AND (black_account_number=n OR white_account_number=n) ORDER BY created_at DESC LIMIT 1;
 IF FOUND THEN RETURN public._omok_serial_view_20261209(g,n); END IF;
 SELECT nickname INTO wn FROM public.game_profiles WHERE account_number=n;
 IF q.account_number IS NOT NULL AND q.account_number<>n AND q.created_at>clock_timestamp()-interval '30 seconds' THEN
  SELECT nickname INTO bn FROM public.game_profiles WHERE account_number=q.account_number;
  IF FOUND AND NOT EXISTS(SELECT 1 FROM public.omok_online_games WHERE status='playing' AND (black_account_number=q.account_number OR white_account_number=q.account_number)) THEN
   SELECT jsonb_agg(0 ORDER BY k) INTO v_board FROM generate_series(1,225) k;
   INSERT INTO public.omok_online_games(black_nickname,white_nickname,black_account_number,white_account_number,board)
   VALUES(bn,wn,q.account_number,n,v_board) RETURNING * INTO g;
   UPDATE public.omok_online_queue SET nickname=NULL,account_number=NULL,created_at=now() WHERE id=true;
   RETURN public._omok_serial_view_20261209(g,n);
  END IF;
 END IF;
 UPDATE public.omok_online_queue SET nickname=wn,account_number=n,created_at=clock_timestamp() WHERE id=true;
 RETURN jsonb_build_object('ok',true,'status','waiting');
END;$fn$;
CREATE OR REPLACE FUNCTION public.omok_serial_state_20261209(p_token text,p_game_id uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $fn$
DECLARE n bigint:=public._omok_serial_user_20261209(p_token); g public.omok_online_games%ROWTYPE;
BEGIN
 SELECT * INTO g FROM public.omok_online_games WHERE id=p_game_id AND (black_account_number=n OR white_account_number=n);
 IF NOT FOUND THEN RETURN jsonb_build_object('ok',false,'message','대국을 찾을 수 없습니다.'); END IF;
 RETURN public._omok_serial_view_20261209(g,n);
END;$fn$;
CREATE OR REPLACE FUNCTION public.omok_serial_leave_queue_20261209(p_token text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $fn$
DECLARE n bigint:=public._omok_serial_user_20261209(p_token);
BEGIN UPDATE public.omok_online_queue SET nickname=NULL,account_number=NULL,created_at=now() WHERE id=true AND account_number=n; RETURN jsonb_build_object('ok',true); END;$fn$;
create or replace function public.omok_serial_move_20261209(
  p_token text,
  p_game_id uuid,
  p_row integer,
  p_col integer
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  g public.omok_online_games%rowtype;
  n bigint := public._omok_serial_user_20261209(p_token);
  v_name text;
  v_player integer;
  v_next integer;
  v_idx integer;
  v_board jsonb;
  v_dr integer;
  v_dc integer;
  v_side integer;
  v_step integer;
  v_r integer;
  v_c integer;
  v_total integer;
  v_empty integer;
  v_win boolean := false;
  v_profile_id uuid;
begin
  if p_row is null or p_col is null
     or p_row not between 0 and 14
     or p_col not between 0 and 14 then
    return jsonb_build_object(
      'ok', false, 'message', '잘못된 위치입니다.'
    );
  end if;

  select * into g
  from public.omok_online_games
  where id = p_game_id
  for update;

  if not found or g.status <> 'playing' then
    return jsonb_build_object(
      'ok', false, 'message', '진행 중인 대국이 없습니다.'
    );
  end if;

  if g.black_account_number = n then
    v_player := 1;
  elsif g.white_account_number = n then
    v_player := 2;
  else
    return jsonb_build_object(
      'ok', false, 'message', '대국 참가자가 아닙니다.'
    );
  end if;

  if g.turn <> v_player then
    return jsonb_build_object(
      'ok', false, 'message', '상대방 차례입니다.'
    );
  end if;

  v_idx := p_row * 15 + p_col;

  if coalesce(g.board ->> v_idx, '0') <> '0' then
    return jsonb_build_object(
      'ok', false, 'message', '이미 돌이 놓인 자리입니다.'
    );
  end if;

  v_board := jsonb_set(
    g.board,
    array[v_idx::text],
    to_jsonb(v_player),
    false
  );

  -- 가로, 세로, 두 대각선에서 양방향 연속 돌 확인
  for v_dr, v_dc in
    select * from (values
      (0, 1), (1, 0), (1, 1), (1, -1)
    ) d(dr, dc)
  loop
    v_total := 1;

    for v_side in -1..1 by 2 loop
      for v_step in 1..4 loop
        v_r := p_row + v_dr * v_step * v_side;
        v_c := p_col + v_dc * v_step * v_side;

        if v_r < 0 or v_r > 14
           or v_c < 0 or v_c > 14 then
          exit;
        end if;

        if (v_board ->> (v_r * 15 + v_c))::integer = v_player then
          v_total := v_total + 1;
        else
          exit;
        end if;
      end loop;
    end loop;

    if v_total >= 5 then
      v_win := true;
      exit;
    end if;
  end loop;

  if v_win then
    -- Lock both participants in serial order before existing reward trigger runs.
    PERFORM 1 FROM public.game_profiles WHERE account_number IN (g.black_account_number,g.white_account_number) ORDER BY account_number FOR UPDATE;
    SELECT id,nickname INTO v_profile_id,v_name FROM public.game_profiles WHERE account_number=n;
    IF v_profile_id IS NULL THEN RAISE EXCEPTION 'PROFILE_NOT_FOUND'; END IF;
    update public.omok_online_games
    set board = v_board,
        status = 'finished',
        winner_nickname = v_name,
        winner_account_number = n,
        updated_at = now()
    where id = p_game_id;

    -- 보상 기록과 게임 상태 변경은 같은 트랜잭션
    update public.game_profiles
    set coins = coins + 5,
        xp = xp + 1,
        updated_at = now()
    where id = v_profile_id;

    insert into public.coin_transactions (
      profile_id, amount, reason
    )
    values (
      v_profile_id, 5, '게임 승리'
    );

    SELECT * INTO g FROM public.omok_online_games WHERE id=p_game_id;
    RETURN public._omok_serial_view_20261209(g,n);
  end if;

  select count(*) into v_empty
  from jsonb_array_elements_text(v_board) x(value)
  where x.value = '0';

  if v_empty = 0 then
    update public.omok_online_games
    set board = v_board,
        status = 'draw',
        updated_at = now()
    where id = p_game_id;

    SELECT * INTO g FROM public.omok_online_games WHERE id=p_game_id;
    RETURN public._omok_serial_view_20261209(g,n);
  end if;

  v_next := case when v_player = 1 then 2 else 1 end;

  update public.omok_online_games
  set board = v_board,
      turn = v_next,
      updated_at = now()
  where id = p_game_id;

  SELECT * INTO g FROM public.omok_online_games WHERE id=p_game_id;
  RETURN public._omok_serial_view_20261209(g,n);
end;
$$;

-- Existing 48 trigger still grants winner +4 XP and loser +1; base move grants +1 XP and 5 coins.
CREATE OR REPLACE FUNCTION public.pay_omok_online_xp_20261108() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $fn$
DECLARE v_claim uuid;
BEGIN
 IF OLD.status IS DISTINCT FROM NEW.status AND NEW.status='finished' AND NEW.winner_account_number IS NOT NULL THEN
  INSERT INTO public.omok_online_xp_claims_20261108(game_id) VALUES(NEW.id) ON CONFLICT(game_id) DO NOTHING RETURNING game_id INTO v_claim;
  IF v_claim IS NOT NULL THEN
   UPDATE public.game_profiles SET xp=xp+4,updated_at=now() WHERE account_number=NEW.winner_account_number;
   UPDATE public.game_profiles SET xp=xp+1,updated_at=now() WHERE account_number=CASE WHEN NEW.winner_account_number=NEW.black_account_number THEN NEW.white_account_number ELSE NEW.black_account_number END;
  END IF;
 END IF;
 RETURN NEW;
END;$fn$;
REVOKE ALL ON FUNCTION public.pay_omok_online_xp_20261108() FROM PUBLIC,anon,authenticated;
-- Retire all nickname-only legacy entry points (do not drop original functions).
DO $fn$ DECLARE r record; BEGIN
 FOR r IN SELECT p.oid::regprocedure AS sig FROM pg_proc p JOIN pg_namespace ns ON ns.oid=p.pronamespace WHERE ns.nspname='public' AND p.proname IN ('omok_online_join','omok_online_state','omok_online_move','omok_online_leave_queue') LOOP
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC,anon,authenticated',r.sig);
 END LOOP;
END;$fn$;
REVOKE ALL ON FUNCTION public.omok_serial_join_20261209(text),public.omok_serial_state_20261209(text,uuid),public.omok_serial_move_20261209(text,uuid,integer,integer),public.omok_serial_leave_queue_20261209(text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.omok_serial_join_20261209(text),public.omok_serial_state_20261209(text,uuid),public.omok_serial_move_20261209(text,uuid,integer,integer),public.omok_serial_leave_queue_20261209(text) TO anon,authenticated;
CREATE OR REPLACE FUNCTION public.self_nickname_status_20261209(p_token text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $fn$
DECLARE uid uuid:=public._gemu_bank_user(p_token); p public.game_profiles%ROWTYPE;
BEGIN
 IF uid IS NULL THEN RAISE EXCEPTION 'BANK_AUTH_REQUIRED'; END IF;
 SELECT * INTO p FROM public.game_profiles WHERE id=uid AND password_hash IS NOT NULL;
 IF NOT FOUND THEN RAISE EXCEPTION 'BANK_AUTH_REQUIRED'; END IF;
 RETURN jsonb_build_object('ok',true,'nickname',p.nickname,
 'can_change',NOT coalesce(p.force_nickname_change,false) AND NOT coalesce(p.previous_nickname_expires_at>clock_timestamp(),false),
 'next_change_at',p.previous_nickname_expires_at,'force_change',coalesce(p.force_nickname_change,false));
END;
$fn$;

CREATE OR REPLACE FUNCTION public.self_nickname_change_20261209(p_token text,p_current text,p_nickname text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,extensions AS $fn$
DECLARE uid uuid:=public._gemu_bank_user(p_token); p public.game_profiles%ROWTYPE;
 nick text:=btrim(coalesce(p_nickname,'')); t timestamptz; failures integer; old_name text; expires timestamptz;
BEGIN
 IF uid IS NULL THEN RAISE EXCEPTION 'BANK_AUTH_REQUIRED'; END IF;
 IF char_length(nick) NOT BETWEEN 1 AND 16 OR nick ~ '[[:cntrl:]]' THEN
  RETURN jsonb_build_object('ok',false,'message','닉네임은 제어문자 없이 1~16글자로 입력하세요.');
 END IF;
 -- Account identity is permanent; no game/queue rows need renaming.
 PERFORM pg_advisory_xact_lock(20261209,58);
 SELECT nickname INTO old_name FROM public.game_profiles WHERE id=uid AND password_hash IS NOT NULL;
 IF NOT FOUND THEN RAISE EXCEPTION 'BANK_AUTH_REQUIRED'; END IF;
 SELECT * INTO p FROM public.game_profiles WHERE id=uid FOR UPDATE;
 IF NOT FOUND OR p.password_hash IS NULL OR public._gemu_bank_user(p_token) IS DISTINCT FROM uid THEN
  RAISE EXCEPTION 'BANK_AUTH_REQUIRED';
 END IF;
 IF p.nickname IS DISTINCT FROM old_name THEN RETURN jsonb_build_object('ok',false,'message','계정명이 변경되었습니다. 다시 로그인하세요.'); END IF;
 t:=clock_timestamp();
 IF p.login_locked_until>t THEN RETURN jsonb_build_object('ok',false,'message','계정이 잠겨 있습니다. 10분 후 다시 시도하세요.'); END IF;
 IF p_current IS NULL OR p_current !~ '^[A-Za-z0-9]{4,8}$' OR p.password_hash IS DISTINCT FROM crypt(p_current,p.password_hash) THEN
  failures:=CASE WHEN p.login_locked_until IS NOT NULL AND p.login_locked_until<=t THEN 1 ELSE coalesce(p.login_failed_attempts,0)+1 END;
  UPDATE public.game_profiles SET login_failed_attempts=least(failures,5),login_locked_until=CASE WHEN failures>=5 THEN t+interval '10 minutes' END WHERE id=uid;
  RETURN jsonb_build_object('ok',false,'message','현재 비밀번호가 맞지 않습니다. 5회 오류 시 10분 잠금됩니다.');
 END IF;
 IF coalesce(p.force_nickname_change,false) THEN RETURN jsonb_build_object('ok',false,'message','교사 지정 닉네임 변경이 대기 중입니다. 다시 로그인하세요.'); END IF;
 IF p.previous_nickname_expires_at>t THEN RETURN jsonb_build_object('ok',false,'message','이전 닉네임 보호 기간인 72시간이 지난 후 변경할 수 있습니다.'); END IF;
 IF lower(nick)=lower(old_name) THEN RETURN jsonb_build_object('ok',false,'message','현재와 다른 닉네임을 입력하세요.'); END IF;
 IF EXISTS(SELECT 1 FROM public.game_profiles WHERE lower(nickname)=lower(nick)
 OR (lower(previous_nickname)=lower(nick) AND previous_nickname_expires_at>t)) THEN
  RETURN jsonb_build_object('ok',false,'message','이미 사용 중이거나 보호 기간 중인 닉네임입니다.');
 END IF;
 expires:=t+interval '72 hours';
 BEGIN
  -- 기존 이전 닉네임 고유 인덱스와 충돌할 수 있는 만료된 별칭만 정리합니다.
  UPDATE public.game_profiles SET previous_nickname=NULL,previous_nickname_expires_at=NULL
   WHERE id<>uid AND lower(previous_nickname)=lower(old_name) AND previous_nickname_expires_at<=t;
  PERFORM set_config('gemu.nickname_change_source','self',true);
  UPDATE public.game_profiles SET nickname=nick,previous_nickname=old_name,
   previous_nickname_expires_at=expires,login_failed_attempts=0,login_locked_until=NULL WHERE id=uid;
  PERFORM set_config('gemu.nickname_change_source','',true);
  IF EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='game_settings' AND column_name='teacher_shortcut_nickname') THEN
   EXECUTE 'UPDATE public.game_settings SET teacher_shortcut_nickname=$1 WHERE lower(teacher_shortcut_nickname)=lower($2)' USING nick,old_name;
  END IF;
 EXCEPTION WHEN unique_violation THEN
  RETURN jsonb_build_object('ok',false,'message','이미 사용 중인 닉네임입니다. 다른 이름을 입력하세요.');
 END;
 RETURN jsonb_build_object('ok',true,'nickname',nick,'next_change_at',expires);
END;
$fn$;
REVOKE ALL ON FUNCTION public.self_nickname_status_20261209(text),public.self_nickname_change_20261209(text,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.self_nickname_status_20261209(text),public.self_nickname_change_20261209(text,text,text) TO anon,authenticated;

-- Server-side developer role check on every request; no password/hash/session data is returned.
CREATE OR REPLACE FUNCTION public.developer_nickname_history_20261209(p_token text,p_account_number bigint DEFAULT NULL,p_before bigint DEFAULT NULL) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $fn$
DECLARE u uuid:=public._gemu_bank_user(p_token); v_rows jsonb; pending jsonb;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.game_profiles WHERE id=u AND is_developer IS TRUE) THEN RAISE EXCEPTION 'BANK_DEV_ONLY'; END IF;
 SELECT coalesce(jsonb_agg(to_jsonb(x) ORDER BY x.history_id DESC),'[]'::jsonb) INTO v_rows FROM (
 SELECT h.history_id::text AS cursor_id,h.history_id,h.account_number::text AS account_number,h.old_nickname,h.new_nickname,h.changed_at,h.source
 FROM public.game_nickname_history_20261209 h WHERE (p_account_number IS NULL OR h.account_number=p_account_number) AND (p_before IS NULL OR h.history_id<p_before) ORDER BY h.history_id DESC LIMIT 50) x;
 SELECT coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) INTO pending FROM (SELECT game_id,black_name,white_name,winner_name,black_no::text,white_no::text,winner_no::text FROM public.omok_serial_migration_20261209 WHERE migration_status='unresolved' ORDER BY game_id LIMIT 50) x;
 RETURN jsonb_build_object('ok',true,'rows',v_rows,'unresolved',pending,'unresolved_count',(SELECT count(*) FROM public.omok_serial_migration_20261209 WHERE migration_status='unresolved'),'inferred_count',(SELECT count(*) FROM public.omok_serial_migration_20261209 WHERE migration_status='inferred'));
END;$fn$;
REVOKE ALL ON FUNCTION public.developer_nickname_history_20261209(text,bigint,bigint) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.developer_nickname_history_20261209(text,bigint,bigint) TO anon,authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
SELECT migration_status,count(*) FROM public.omok_serial_migration_20261209 GROUP BY migration_status;
