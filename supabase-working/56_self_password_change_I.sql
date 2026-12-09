BEGIN;
-- Requires bank authentication (53) and existing password hash/login lock columns.
CREATE TABLE IF NOT EXISTS public.self_password_history_20261209 (
 profile_id uuid PRIMARY KEY REFERENCES public.game_profiles(id) ON DELETE CASCADE,
 changed_at timestamptz NOT NULL,
 next_change_at timestamptz NOT NULL,
 previous_hash text,
 recovery_until timestamptz NOT NULL,
 recovery_failures integer NOT NULL DEFAULT 0,
 recovery_locked_until timestamptz
);
ALTER TABLE public.self_password_history_20261209 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.self_password_history_20261209 FROM PUBLIC, anon, authenticated;
-- Any password change outside this workflow (including teacher reset) cancels recovery.
CREATE OR REPLACE FUNCTION public._self_password_invalidate_20261209() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
BEGIN
 UPDATE public.self_password_history_20261209 SET previous_hash=NULL WHERE profile_id=NEW.id;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS self_password_invalidate_20261209 ON public.game_profiles;
CREATE TRIGGER self_password_invalidate_20261209 AFTER UPDATE OF password_hash ON public.game_profiles
FOR EACH ROW WHEN (OLD.password_hash IS DISTINCT FROM NEW.password_hash)
EXECUTE FUNCTION public._self_password_invalidate_20261209();
REVOKE ALL ON FUNCTION public._self_password_invalidate_20261209() FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE FUNCTION public.self_password_status_20261209(p_token text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE uid uuid:=public._gemu_bank_user(p_token); h public.self_password_history_20261209%ROWTYPE;
BEGIN
 IF uid IS NULL THEN RAISE EXCEPTION 'BANK_AUTH_REQUIRED'; END IF;
 SELECT * INTO h FROM public.self_password_history_20261209 WHERE profile_id=uid;
 RETURN jsonb_build_object('ok',true,'can_change',coalesce(h.next_change_at<=clock_timestamp(),true),'next_change_at',h.next_change_at,'recovery_until',CASE WHEN h.previous_hash IS NOT NULL AND h.recovery_until>clock_timestamp() THEN h.recovery_until END);
END $$;
CREATE OR REPLACE FUNCTION public.self_password_change_20261209(p_token text,p_current text,p_new text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,extensions AS $$
DECLARE uid uuid:=public._gemu_bank_user(p_token); p public.game_profiles%ROWTYPE; h public.self_password_history_20261209%ROWTYPE; t timestamptz; nxt timestamptz; failures integer;
BEGIN
 IF uid IS NULL THEN RAISE EXCEPTION 'BANK_AUTH_REQUIRED'; END IF;
 SELECT * INTO p FROM public.game_profiles WHERE id=uid FOR UPDATE;
 IF NOT FOUND OR p.password_hash IS NULL THEN RAISE EXCEPTION 'BANK_AUTH_REQUIRED'; END IF;
 -- Recheck token after acquiring the account lock.
 IF public._gemu_bank_user(p_token) IS DISTINCT FROM uid THEN RAISE EXCEPTION 'BANK_AUTH_REQUIRED'; END IF;
 t:=clock_timestamp();
 IF p.login_locked_until>t THEN RETURN jsonb_build_object('ok',false,'message','10분 잠금 중입니다. 잠금 해제 후 다시 시도하세요.'); END IF;
 IF p_current IS NULL OR p_current !~ '^[A-Za-z0-9]{4,8}$' OR p.password_hash IS DISTINCT FROM crypt(p_current,p.password_hash) THEN
  failures:=CASE WHEN p.login_locked_until IS NOT NULL AND p.login_locked_until<=t THEN 1 ELSE coalesce(p.login_failed_attempts,0)+1 END;
  UPDATE public.game_profiles SET login_failed_attempts=least(failures,5),login_locked_until=CASE WHEN failures>=5 THEN t+interval '10 minutes' END WHERE id=uid;
  RETURN jsonb_build_object('ok',false,'message','현재 비밀번호가 맞지 않습니다. 5회 오류 시 10분 잠금됩니다.');
 END IF;
 SELECT * INTO h FROM public.self_password_history_20261209 WHERE profile_id=uid;
 IF h.next_change_at>t THEN RETURN jsonb_build_object('ok',false,'message','한 달에 한 번만 변경할 수 있습니다.','next_change_at',h.next_change_at); END IF;
 IF p_new IS NULL OR p_new !~ '^[A-Za-z0-9]{4,8}$' OR p_new=p_current THEN RETURN jsonb_build_object('ok',false,'message','현재와 다른 영문·숫자 4~8자를 입력하세요.'); END IF;
 nxt:=((t AT TIME ZONE 'Asia/Seoul')+interval '1 month') AT TIME ZONE 'Asia/Seoul';
 UPDATE public.game_profiles SET password_hash=crypt(p_new,gen_salt('bf')),login_failed_attempts=0,login_locked_until=NULL WHERE id=uid;
 INSERT INTO public.self_password_history_20261209(profile_id,changed_at,next_change_at,previous_hash,recovery_until,recovery_failures,recovery_locked_until)
 VALUES(uid,t,nxt,p.password_hash,t+interval '24 hours',0,NULL)
 ON CONFLICT(profile_id) DO UPDATE SET changed_at=excluded.changed_at,next_change_at=excluded.next_change_at,previous_hash=excluded.previous_hash,recovery_until=excluded.recovery_until,recovery_failures=0,recovery_locked_until=NULL;
 RETURN jsonb_build_object('ok',true,'next_change_at',nxt,'recovery_until',t+interval '24 hours');
END $$;
-- Explicit recovery, not ordinary login. Proof of prior password required.
CREATE OR REPLACE FUNCTION public.self_password_restore_20261209(p_nickname text,p_previous text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,extensions AS $$
DECLARE p public.game_profiles%ROWTYPE; h public.self_password_history_20261209%ROWTYPE; t timestamptz; failures integer; denied jsonb:=jsonb_build_object('ok',false,'message','복구할 수 없습니다. 닉네임, 이전 비밀번호, 24시간 제한 또는 잠금 상태를 확인하세요.');
BEGIN
 IF p_nickname IS NULL OR char_length(p_nickname)>16 OR p_previous IS NULL OR p_previous !~ '^[A-Za-z0-9]{4,8}$' THEN RETURN denied; END IF;
 SELECT * INTO p FROM public.game_profiles WHERE lower(nickname)=lower(btrim(p_nickname)) FOR UPDATE;
 IF NOT FOUND THEN RETURN denied; END IF;
 SELECT * INTO h FROM public.self_password_history_20261209 WHERE profile_id=p.id FOR UPDATE;
 t:=clock_timestamp();
 IF NOT FOUND OR h.previous_hash IS NULL OR h.recovery_until<=t OR h.recovery_locked_until>t OR p.login_locked_until>t THEN RETURN denied; END IF;
 IF h.previous_hash IS DISTINCT FROM crypt(p_previous,h.previous_hash) THEN
  failures:=CASE WHEN h.recovery_locked_until IS NOT NULL AND h.recovery_locked_until<=t THEN 1 ELSE h.recovery_failures+1 END;
  UPDATE public.self_password_history_20261209 SET recovery_failures=least(failures,5),recovery_locked_until=CASE WHEN failures>=5 THEN t+interval '10 minutes' END WHERE profile_id=p.id;
  RETURN denied;
 END IF;
 UPDATE public.game_profiles SET password_hash=crypt(p_previous,gen_salt('bf')),login_failed_attempts=0,login_locked_until=NULL WHERE id=p.id;
 -- Trigger consumes previous_hash; cooldown remains intact.
 RETURN jsonb_build_object('ok',true,'next_change_at',h.next_change_at);
END $$;
REVOKE ALL ON FUNCTION public.self_password_status_20261209(text),public.self_password_change_20261209(text,text,text),public.self_password_restore_20261209(text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.self_password_status_20261209(text),public.self_password_change_20261209(text,text,text),public.self_password_restore_20261209(text,text) TO anon,authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
