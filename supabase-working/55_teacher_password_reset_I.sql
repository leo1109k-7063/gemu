BEGIN;
-- Dedicated global throttle; no passwords or teacher codes stored.
CREATE TABLE IF NOT EXISTS public.password_reset_guard_20261209 (
  id integer PRIMARY KEY CHECK (id = 1),
  failures integer NOT NULL DEFAULT 0,
  locked_until timestamptz,
  window_started timestamptz NOT NULL DEFAULT now()
);
INSERT INTO public.password_reset_guard_20261209(id) VALUES (1) ON CONFLICT DO NOTHING;
CREATE TABLE IF NOT EXISTS public.password_reset_audit_20261209 (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  account_id uuid NOT NULL,
  reset_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.password_reset_guard_20261209 ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.password_reset_audit_20261209 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.password_reset_guard_20261209, public.password_reset_audit_20261209 FROM PUBLIC, anon, authenticated;
CREATE OR REPLACE FUNCTION public.teacher_reset_student_password_20261209(p_nickname text, p_code text, p_new_password text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions AS $fn$
DECLARE
  g public.password_reset_guard_20261209%ROWTYPE;
  target_id uuid;
BEGIN
  SELECT * INTO g FROM public.password_reset_guard_20261209 WHERE id = 1 FOR UPDATE;
  IF g.locked_until > now() THEN
    RETURN jsonb_build_object('ok',false,'message','재설정 요청이 잠겼습니다. 10분 뒤 다시 시도하세요.');
  END IF;
  IF g.window_started <= now() - interval '10 minutes' OR g.locked_until IS NOT NULL THEN
    UPDATE public.password_reset_guard_20261209 SET failures=0, locked_until=NULL, window_started=now() WHERE id=1 RETURNING * INTO g;
  END IF;
  IF p_code IS NULL OR length(p_code) > 128 OR public.teacher_code_valid(p_code) IS DISTINCT FROM true THEN
    UPDATE public.password_reset_guard_20261209 SET failures=g.failures+1, locked_until=CASE WHEN g.failures+1 >= 5 THEN now()+interval '10 minutes' ELSE NULL END WHERE id=1;
    RETURN jsonb_build_object('ok',false,'message','교사 코드가 올바르지 않습니다.');
  END IF;
  IF p_new_password IS NULL OR p_new_password !~ '^[A-Za-z0-9]{4,8}$' THEN
    RETURN jsonb_build_object('ok',false,'message','새 비밀번호는 영문·숫자 4~8자여야 합니다.');
  END IF;
  SELECT id INTO target_id FROM public.game_profiles WHERE lower(nickname)=lower(btrim(p_nickname)) AND is_teacher IS FALSE AND is_developer IS FALSE FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok',false,'message','재설정 가능한 일반 계정을 찾지 못했습니다.');
  END IF;
  UPDATE public.game_profiles SET password_hash=crypt(p_new_password,gen_salt('bf')), login_failed_attempts=0, login_locked_until=NULL WHERE id=target_id;
  INSERT INTO public.password_reset_audit_20261209(account_id) VALUES(target_id);
  RETURN jsonb_build_object('ok',true);
END;
$fn$;
REVOKE ALL ON FUNCTION public.teacher_reset_student_password_20261209(text,text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.teacher_reset_student_password_20261209(text,text,text) TO anon, authenticated;
NOTIFY pgrst, 'reload schema';
COMMIT;
