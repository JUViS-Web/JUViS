-- Keep privileged database functions outside the exposed public API schema.
-- Public RPCs run as invokers and delegate only to authenticated private functions.
create or replace function private.chat_user_directory()
returns table(user_id uuid,display_name text,role text) language plpgsql security definer set search_path=''
as $$ begin
 if auth.uid() is null then raise exception 'Anmeldung erforderlich.'; end if;
 return query select p.id,coalesce(nullif(p.display_name,''),nullif(p.username,''),'JUVIS-Nutzer'),p.role
 from public.profiles p where p.id<>auth.uid()
 order by coalesce(nullif(p.display_name,''),nullif(p.username,''),'JUVIS-Nutzer');
end $$;
create or replace function private.chat_start_direct_conversation(p_other_user_id uuid)
returns uuid language plpgsql security definer set search_path=''
as $$ declare v_me uuid:=auth.uid(); v_one uuid; v_two uuid; v_id uuid;
begin
 if v_me is null then raise exception 'Anmeldung erforderlich.'; end if;
 if p_other_user_id is null or p_other_user_id=v_me then raise exception 'Bitte wähle einen anderen Nutzer aus.'; end if;
 if not exists(select 1 from public.profiles p where p.id=p_other_user_id) then raise exception 'Dieser Nutzer wurde nicht gefunden.'; end if;
 v_one:=least(v_me,p_other_user_id); v_two:=greatest(v_me,p_other_user_id);
 insert into public.chat_conversations(user_one,user_two) values(v_one,v_two) on conflict(user_one,user_two) do nothing;
 select c.id into v_id from public.chat_conversations c where c.user_one=v_one and c.user_two=v_two;
 update public.chat_conversations c set
 user_one_last_read_at=case when v_me=v_one then now() else c.user_one_last_read_at end,
 user_two_last_read_at=case when v_me=v_two then now() else c.user_two_last_read_at end where c.id=v_id;
 return v_id;
end $$;
create or replace function private.chat_list_conversations()
returns table(conversation_id uuid,other_user_id uuid,other_user_name text,other_user_role text,last_message text,last_message_at timestamptz,unread_count bigint)
language plpgsql security definer set search_path=''
as $$ begin
 if auth.uid() is null then raise exception 'Anmeldung erforderlich.'; end if;
 return query select c.id,p.id,coalesce(nullif(p.display_name,''),nullif(p.username,''),'JUVIS-Nutzer'),p.role,lm.body,coalesce(lm.created_at,c.created_at),
 (select count(*) from public.chat_messages cm where cm.conversation_id=c.id and cm.sender_id<>auth.uid() and cm.created_at>case when c.user_one=auth.uid() then c.user_one_last_read_at else c.user_two_last_read_at end)
 from public.chat_conversations c join public.profiles p on p.id=case when c.user_one=auth.uid() then c.user_two else c.user_one end
 left join lateral(select m.body,m.created_at from public.chat_messages m where m.conversation_id=c.id order by m.created_at desc limit 1) lm on true
 where c.user_one=auth.uid() or c.user_two=auth.uid() order by coalesce(lm.created_at,c.created_at) desc;
end $$;
create or replace function private.chat_mark_read(p_conversation_id uuid)
returns void language plpgsql security definer set search_path=''
as $$ begin
 if auth.uid() is null then raise exception 'Anmeldung erforderlich.'; end if;
 update public.chat_conversations c set
 user_one_last_read_at=case when c.user_one=auth.uid() then now() else c.user_one_last_read_at end,
 user_two_last_read_at=case when c.user_two=auth.uid() then now() else c.user_two_last_read_at end
 where c.id=p_conversation_id and (c.user_one=auth.uid() or c.user_two=auth.uid());
 if not found then raise exception 'Unterhaltung nicht gefunden.'; end if;
end $$;
grant usage on schema private to authenticated;
revoke all on function private.chat_user_directory() from public,anon;
revoke all on function private.chat_start_direct_conversation(uuid) from public,anon;
revoke all on function private.chat_list_conversations() from public,anon;
revoke all on function private.chat_mark_read(uuid) from public,anon;
grant execute on function private.chat_user_directory() to authenticated;
grant execute on function private.chat_start_direct_conversation(uuid) to authenticated;
grant execute on function private.chat_list_conversations() to authenticated;
grant execute on function private.chat_mark_read(uuid) to authenticated;
create or replace function public.chat_user_directory() returns table(user_id uuid,display_name text,role text)
language sql security invoker set search_path='' as $$ select * from private.chat_user_directory() $$;
create or replace function public.chat_start_direct_conversation(p_other_user_id uuid) returns uuid
language sql security invoker set search_path='' as $$ select private.chat_start_direct_conversation(p_other_user_id) $$;
create or replace function public.chat_list_conversations()
returns table(conversation_id uuid,other_user_id uuid,other_user_name text,other_user_role text,last_message text,last_message_at timestamptz,unread_count bigint)
language sql security invoker set search_path='' as $$ select * from private.chat_list_conversations() $$;
create or replace function public.chat_mark_read(p_conversation_id uuid) returns void
language plpgsql security invoker set search_path='' as $$ begin perform private.chat_mark_read(p_conversation_id); end $$;
revoke all on function public.chat_user_directory() from public,anon;
revoke all on function public.chat_start_direct_conversation(uuid) from public,anon;
revoke all on function public.chat_list_conversations() from public,anon;
revoke all on function public.chat_mark_read(uuid) from public,anon;
grant execute on function public.chat_user_directory() to authenticated;
grant execute on function public.chat_start_direct_conversation(uuid) to authenticated;
grant execute on function public.chat_list_conversations() to authenticated;
grant execute on function public.chat_mark_read(uuid) to authenticated;