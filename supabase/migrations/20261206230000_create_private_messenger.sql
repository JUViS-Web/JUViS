create table public.chat_conversations (
 id uuid primary key default gen_random_uuid(),
 user_one uuid not null references public.profiles(id) on delete cascade,
 user_two uuid not null references public.profiles(id) on delete cascade,
 user_one_last_read_at timestamptz not null default now(),
 user_two_last_read_at timestamptz not null default now(),
 created_at timestamptz not null default now(),
 constraint chat_conversations_distinct_users check(user_one<>user_two),
 constraint chat_conversations_ordered_users check(user_one<user_two),
 constraint chat_conversations_unique_pair unique(user_one,user_two)
);
create table public.chat_messages (
 id uuid primary key default gen_random_uuid(),
 conversation_id uuid not null references public.chat_conversations(id) on delete cascade,
 sender_id uuid not null references public.profiles(id) on delete cascade,
 body text not null check(char_length(body) between 1 and 4000),
 created_at timestamptz not null default now()
);
create index chat_messages_conversation_created_idx on public.chat_messages(conversation_id,created_at);
alter table public.chat_conversations enable row level security;
alter table public.chat_messages enable row level security;
create policy "chat_conversations_read_members" on public.chat_conversations
 for select to authenticated using((select auth.uid())=user_one or (select auth.uid())=user_two);
create policy "chat_messages_read_members" on public.chat_messages
 for select to authenticated using(exists(select 1 from public.chat_conversations c where c.id=conversation_id and ((select auth.uid())=c.user_one or (select auth.uid())=c.user_two)));
create policy "chat_messages_insert_sender_member" on public.chat_messages
 for insert to authenticated with check(sender_id=(select auth.uid()) and exists(select 1 from public.chat_conversations c where c.id=conversation_id and ((select auth.uid())=c.user_one or (select auth.uid())=c.user_two)));
grant select on public.chat_conversations to authenticated;
grant select,insert on public.chat_messages to authenticated;

create or replace function public.chat_user_directory()
returns table(user_id uuid,display_name text,role text) language plpgsql security definer set search_path=''
as $$ begin
 if auth.uid() is null then raise exception 'Anmeldung erforderlich.'; end if;
 return query select p.id,coalesce(nullif(p.display_name,''),nullif(p.username,''),'JUVIS-Nutzer'),p.role
 from public.profiles p where p.id<>auth.uid()
 order by coalesce(nullif(p.display_name,''),nullif(p.username,''),'JUVIS-Nutzer');
end $$;
revoke all on function public.chat_user_directory() from public;
grant execute on function public.chat_user_directory() to authenticated;

create or replace function public.chat_start_direct_conversation(p_other_user_id uuid)
returns uuid language plpgsql security definer set search_path=''
as $$ declare v_me uuid:=auth.uid(); v_one uuid; v_two uuid; v_id uuid;
begin
 if v_me is null then raise exception 'Anmeldung erforderlich.'; end if;
 if p_other_user_id is null or p_other_user_id=v_me then raise exception 'Bitte wähle einen anderen Nutzer aus.'; end if;
 if not exists(select 1 from public.profiles p where p.id=p_other_user_id) then raise exception 'Dieser Nutzer wurde nicht gefunden.'; end if;
 v_one:=least(v_me,p_other_user_id); v_two:=greatest(v_me,p_other_user_id);
 insert into public.chat_conversations(user_one,user_two) values(v_one,v_two) on conflict(user_one,user_two) do nothing;
 select c.id into v_id from public.chat_conversations c where c.user_one=v_one and c.user_two=v_two;
 return v_id;
end $$;
revoke all on function public.chat_start_direct_conversation(uuid) from public;
grant execute on function public.chat_start_direct_conversation(uuid) to authenticated;

create or replace function public.chat_list_conversations()
returns table(conversation_id uuid,other_user_id uuid,other_user_name text,other_user_role text,last_message text,last_message_at timestamptz,unread_count bigint)
language plpgsql security definer set search_path=''
as $$ begin
 if auth.uid() is null then raise exception 'Anmeldung erforderlich.'; end if;
 return query select c.id,p.id,coalesce(nullif(p.display_name,''),nullif(p.username,''),'JUVIS-Nutzer'),p.role,lm.body,coalesce(lm.created_at,c.created_at),
 (select count(*) from public.chat_messages cm where cm.conversation_id=c.id and cm.sender_id<>auth.uid() and cm.created_at>case when c.user_one=auth.uid() then c.user_one_last_read_at else c.user_two_last_read_at end)
 from public.chat_conversations c
 join public.profiles p on p.id=case when c.user_one=auth.uid() then c.user_two else c.user_one end
 left join lateral(select m.body,m.created_at from public.chat_messages m where m.conversation_id=c.id order by m.created_at desc limit 1) lm on true
 where c.user_one=auth.uid() or c.user_two=auth.uid()
 order by coalesce(lm.created_at,c.created_at) desc;
end $$;
revoke all on function public.chat_list_conversations() from public;
grant execute on function public.chat_list_conversations() to authenticated;

create or replace function public.chat_mark_read(p_conversation_id uuid)
returns void language plpgsql security definer set search_path=''
as $$ begin
 if auth.uid() is null then raise exception 'Anmeldung erforderlich.'; end if;
 update public.chat_conversations c set
 user_one_last_read_at=case when c.user_one=auth.uid() then now() else c.user_one_last_read_at end,
 user_two_last_read_at=case when c.user_two=auth.uid() then now() else c.user_two_last_read_at end
 where c.id=p_conversation_id and (c.user_one=auth.uid() or c.user_two=auth.uid());
 if not found then raise exception 'Unterhaltung nicht gefunden.'; end if;
end $$;
revoke all on function public.chat_mark_read(uuid) from public;
grant execute on function public.chat_mark_read(uuid) to authenticated;

do $$ begin
 if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='chat_messages') then
 alter publication supabase_realtime add table public.chat_messages;
 end if;
end $$;