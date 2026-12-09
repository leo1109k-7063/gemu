begin;
alter table public.game_suggestions add column if not exists reply text;
create or replace function public.get_public_game_suggestions() returns jsonb language sql security definer set search_path=public as $$
 select jsonb_build_object('ok',true,'suggestions',coalesce(jsonb_agg(to_jsonb(s) order by s.created_at desc,s.id desc),'[]'::jsonb)) from (select id,nickname,category,message,resolved,created_at,reply from public.game_suggestions order by created_at desc,id desc limit 500) s;
$$;
create or replace function public.teacher_get_suggestions(p_code text) returns jsonb language plpgsql security definer set search_path=public as $$
begin
 if public.teacher_code_valid(p_code) is distinct from true then return jsonb_build_object('ok',false,'message','교사 코드가 맞지 않습니다.'); end if;
 return (select jsonb_build_object('ok',true,'suggestions',coalesce(jsonb_agg(to_jsonb(s) order by s.created_at desc,s.id desc),'[]'::jsonb)) from (select id,nickname,category,message,resolved,created_at,resolved_at,reply from public.game_suggestions order by created_at desc,id desc limit 500) s);
end; $$;
create or replace function public.teacher_save_suggestion_reply(p_code text,p_suggestion_id bigint,p_resolved boolean,p_reply text) returns jsonb language plpgsql security definer set search_path=public as $$
begin
 if public.teacher_code_valid(p_code) is distinct from true then return jsonb_build_object('ok',false,'message','교사 코드가 맞지 않습니다.'); end if;
 if p_resolved is null or char_length(coalesce(p_reply,''))>1000 then return jsonb_build_object('ok',false,'message','답변은 최대 1000자입니다.'); end if;
 update public.game_suggestions set reply=nullif(btrim(coalesce(p_reply,'')),''),resolved=p_resolved,resolved_at=case when not p_resolved then null when resolved then coalesce(resolved_at,now()) else now() end where id=p_suggestion_id;
 if not found then return jsonb_build_object('ok',false,'message','건의사항을 찾을 수 없습니다.'); end if;
 return jsonb_build_object('ok',true);
end; $$;
revoke all on function public.get_public_game_suggestions(),public.teacher_save_suggestion_reply(text,bigint,boolean,text),public.teacher_get_suggestions(text) from public;
grant execute on function public.get_public_game_suggestions(),public.teacher_save_suggestion_reply(text,bigint,boolean,text),public.teacher_get_suggestions(text) to anon,authenticated;
notify pgrst,'reload schema';
commit;
