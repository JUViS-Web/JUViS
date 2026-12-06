-- JUVIS Messenger: Gruppen, Mitgliedschaften, Live-Nachrichten und Push-Queue
create table if not exists public.chat_groups (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 1 and 80),
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
create table if not exists public.chat_group_members (
  group_id uuid not null references public.chat_groups(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  added_by uuid not null references auth.users(id),
  joined_at timestamptz not null default now(),
  last_read_at timestamptz not null default now(),
  primary key(group_id,user_id)
);
create table if not exists public.chat_group_messages (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.chat_groups(id) on delete cascade,
  sender_id uuid not null references auth.users(id) on delete cascade,
  body text not null check(char_length(btrim(body)) between 1 and 4000),
  created_at timestamptz not null default now()
);
create index if not exists chat_group_messages_group_created_idx on public.chat_group_messages(group_id,created_at);
create index if not exists chat_group_members_user_idx on public.chat_group_members(user_id,group_id);

alter table public.chat_groups enable row level security;
alter table public.chat_group_members enable row level security;
alter table public.chat_group_messages enable row level security;
grant select on public.chat_groups,public.chat_group_members,public.chat_group_messages to authenticated;
grant insert on public.chat_group_messages to authenticated;
revoke all on public.chat_groups,public.chat_group_members from anon,authenticated;
grant select on public.chat_groups,public.chat_group_members to authenticated;

create or replace function private.is_chat_group_member(p_group_id uuid)
returns boolean language sql stable security definer set search_path=''
as $$ select exists(select 1 from public.chat_group_members gm where gm.group_id=p_group_id and gm.user_id=auth.uid()) $$;
revoke all on function private.is_chat_group_member(uuid) from public,anon;
grant execute on function private.is_chat_group_member(uuid) to authenticated;

drop policy if exists chat_groups_read_members on public.chat_groups;
create policy chat_groups_read_members on public.chat_groups for select to authenticated using(private.is_chat_group_member(chat_groups.id));
drop policy if exists chat_group_members_read_members on public.chat_group_members;
create policy chat_group_members_read_members on public.chat_group_members for select to authenticated using(private.is_chat_group_member(chat_group_members.group_id));
drop policy if exists chat_group_messages_read_members on public.chat_group_messages;
create policy chat_group_messages_read_members on public.chat_group_messages for select to authenticated using(private.is_chat_group_member(chat_group_messages.group_id));
drop policy if exists chat_group_messages_insert_members on public.chat_group_messages;
create policy chat_group_messages_insert_members on public.chat_group_messages for insert to authenticated
with check(sender_id=(select auth.uid()) and private.is_chat_group_member(chat_group_messages.group_id));

create or replace function private.chat_create_group(p_title text,p_member_ids uuid[])
returns uuid language plpgsql security definer set search_path=''
as $$
declare v_me uuid:=auth.uid(); v_group uuid; v_ids uuid[];
begin
 if v_me is null then raise exception 'Anmeldung erforderlich.'; end if;
 if p_title is null or char_length(btrim(p_title)) not between 1 and 80 then raise exception 'Der Gruppenname muss 1 bis 80 Zeichen lang sein.'; end if;
 select array_agg(distinct x) into v_ids from unnest(coalesce(p_member_ids,'{}'::uuid[])) x where x is not null and x<>v_me;
 if coalesce(cardinality(v_ids),0)<2 then raise exception 'Eine Gruppe benötigt mindestens drei Personen einschließlich dir.'; end if;
 if cardinality(v_ids)>49 then raise exception 'Eine Gruppe darf höchstens 50 Personen haben.'; end if;
 if exists(select 1 from unnest(v_ids) x left join public.profiles p on p.id=x where p.id is null) then raise exception 'Mindestens ein ausgewählter Nutzer wurde nicht gefunden.'; end if;
 insert into public.chat_groups(title,created_by) values(btrim(p_title),v_me) returning id into v_group;
 insert into public.chat_group_members(group_id,user_id,added_by) values(v_group,v_me,v_me);
 insert into public.chat_group_members(group_id,user_id,added_by) select v_group,x,v_me from unnest(v_ids) x;
 return v_group;
end $$;

create or replace function private.chat_list_groups()
returns table(group_id uuid,title text,last_message text,last_message_at timestamptz,unread_count bigint,member_count bigint)
language plpgsql security definer set search_path=''
as $$
begin
 if auth.uid() is null then raise exception 'Anmeldung erforderlich.'; end if;
 return query
 select g.id,g.title,lm.body,coalesce(lm.created_at,g.created_at),
 (select count(*) from public.chat_group_messages m where m.group_id=g.id and m.sender_id<>auth.uid() and m.created_at>gm.last_read_at),
 (select count(*) from public.chat_group_members x where x.group_id=g.id)
 from public.chat_groups g join public.chat_group_members gm on gm.group_id=g.id and gm.user_id=auth.uid()
 left join lateral(select m.body,m.created_at from public.chat_group_messages m where m.group_id=g.id order by m.created_at desc limit 1) lm on true
 order by coalesce(lm.created_at,g.created_at) desc;
end $$;
create or replace function private.chat_mark_group_read(p_group_id uuid)
returns void language plpgsql security definer set search_path=''
as $$
begin
 if auth.uid() is null then raise exception 'Anmeldung erforderlich.'; end if;
 update public.chat_group_members set last_read_at=now() where group_id=p_group_id and user_id=auth.uid();
 if not found then raise exception 'Gruppe nicht gefunden.'; end if;
end $$;

create or replace function public.chat_create_group(p_title text,p_member_ids uuid[])
returns uuid language sql set search_path='' as $$ select private.chat_create_group(p_title,p_member_ids) $$;
create or replace function public.chat_list_groups()
returns table(group_id uuid,title text,last_message text,last_message_at timestamptz,unread_count bigint,member_count bigint)
language sql set search_path='' as $$ select * from private.chat_list_groups() $$;
create or replace function public.chat_mark_group_read(p_group_id uuid)
returns void language sql set search_path='' as $$ select private.chat_mark_group_read(p_group_id) $$;
revoke all on function private.chat_create_group(text,uuid[]) from public,anon;
revoke all on function private.chat_list_groups() from public,anon;
revoke all on function private.chat_mark_group_read(uuid) from public,anon;
grant usage on schema private to authenticated;
grant execute on function private.chat_create_group(text,uuid[]) to authenticated;
grant execute on function private.chat_list_groups() to authenticated;
grant execute on function private.chat_mark_group_read(uuid) to authenticated;
revoke all on function public.chat_create_group(text,uuid[]) from public,anon;
revoke all on function public.chat_list_groups() from public,anon;
revoke all on function public.chat_mark_group_read(uuid) from public,anon;
grant execute on function public.chat_create_group(text,uuid[]) to authenticated;
grant execute on function public.chat_list_groups() to authenticated;
grant execute on function public.chat_mark_group_read(uuid) to authenticated;

create or replace function private.queue_chat_push()
returns trigger language plpgsql security definer set search_path=''
as $$
declare v_title text; v_sender text;
begin
 select coalesce(nullif(p.display_name,''),nullif(p.username,''),'JUVIS-Nutzer') into v_sender from public.profiles p where p.id=new.sender_id;
 if tg_table_name='chat_messages' then
  insert into public.push_notification_queue(recipient_user_id,category,title,body,url,dedupe_key)
  select recipient_id,'chat_new','Neue Chatnachricht',left(coalesce(v_sender,'JUVIS-Nutzer')||': '||new.body,180),'./?page=messenger','chat-direct-'||new.id::text||'-'||recipient_id::text
  from (select case when c.user_one=new.sender_id then c.user_two else c.user_one end recipient_id from public.chat_conversations c where c.id=new.conversation_id and (c.user_one=new.sender_id or c.user_two=new.sender_id)) recipients;
 else
  select g.title into v_title from public.chat_groups g where g.id=new.group_id;
  insert into public.push_notification_queue(recipient_user_id,category,title,body,url,dedupe_key)
  select gm.user_id,'chat_new','Neue Nachricht: '||coalesce(v_title,'Gruppe'),left(coalesce(v_sender,'JUVIS-Nutzer')||': '||new.body,180),'./?page=messenger','chat-group-'||new.id::text||'-'||gm.user_id::text
  from public.chat_group_members gm where gm.group_id=new.group_id and gm.user_id<>new.sender_id;
 end if;
 return new;
end $$;
revoke all on function private.queue_chat_push() from public,anon,authenticated;
drop trigger if exists chat_direct_message_push on public.chat_messages;
create trigger chat_direct_message_push after insert on public.chat_messages for each row execute function private.queue_chat_push();
drop trigger if exists chat_group_message_push on public.chat_group_messages;
create trigger chat_group_message_push after insert on public.chat_group_messages for each row execute function private.queue_chat_push();

do $$ begin
 if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='chat_group_messages') then
  alter publication supabase_realtime add table public.chat_group_messages;
 end if;
end $$;

-- Group creator can add and remove members after creation.
create or replace function private.chat_get_group_members(p_group_id uuid)
returns table(user_id uuid,display_name text,role text,can_manage boolean)
language plpgsql security definer set search_path=''
as $$
begin
 if auth.uid() is null or not private.is_chat_group_member(p_group_id) then raise exception 'Kein Zugriff auf diese Gruppe.'; end if;
 return query
 select p.id,coalesce(nullif(p.display_name,''),nullif(p.username,''),'JUVIS-Nutzer'),p.role,(g.created_by=auth.uid())
 from public.chat_group_members gm join public.profiles p on p.id=gm.user_id
 join public.chat_groups g on g.id=gm.group_id where gm.group_id=p_group_id
 order by coalesce(nullif(p.display_name,''),nullif(p.username,''),'JUVIS-Nutzer');
end $$;
create or replace function private.chat_set_group_members(p_group_id uuid,p_member_ids uuid[])
returns void language plpgsql security definer set search_path=''
as $$
declare v_me uuid:=auth.uid(); v_ids uuid[];
begin
 if v_me is null then raise exception 'Anmeldung erforderlich.'; end if;
 if not exists(select 1 from public.chat_groups g where g.id=p_group_id and g.created_by=v_me) then
  raise exception 'Nur der Gruppenersteller darf die Mitglieder verwalten.';
 end if;
 select array_agg(distinct x) into v_ids from unnest(coalesce(p_member_ids,'{}'::uuid[])) x where x is not null and x<>v_me;
 if coalesce(cardinality(v_ids),0)>49 then raise exception 'Eine Gruppe darf höchstens 50 Personen haben.'; end if;
 if exists(select 1 from unnest(coalesce(v_ids,'{}'::uuid[])) x left join public.profiles p on p.id=x where p.id is null) then
  raise exception 'Mindestens ein ausgewählter Nutzer wurde nicht gefunden.';
 end if;
 delete from public.chat_group_members gm where gm.group_id=p_group_id and gm.user_id<>v_me
  and not (gm.user_id=any(coalesce(v_ids,'{}'::uuid[])));
 insert into public.chat_group_members(group_id,user_id,added_by)
 select p_group_id,x,v_me from unnest(coalesce(v_ids,'{}'::uuid[])) x on conflict(group_id,user_id) do nothing;
end $$;
create or replace function public.chat_get_group_members(p_group_id uuid)
returns table(user_id uuid,display_name text,role text,can_manage boolean)
language sql set search_path='' as $$ select * from private.chat_get_group_members(p_group_id) $$;
create or replace function public.chat_set_group_members(p_group_id uuid,p_member_ids uuid[])
returns void language sql set search_path='' as $$ select private.chat_set_group_members(p_group_id,p_member_ids) $$;
revoke all on function private.chat_get_group_members(uuid) from public,anon;
revoke all on function private.chat_set_group_members(uuid,uuid[]) from public,anon;
grant execute on function private.chat_get_group_members(uuid) to authenticated;
grant execute on function private.chat_set_group_members(uuid,uuid[]) to authenticated;
revoke all on function public.chat_get_group_members(uuid) from public,anon;
revoke all on function public.chat_set_group_members(uuid,uuid[]) from public,anon;
grant execute on function public.chat_get_group_members(uuid) to authenticated;
grant execute on function public.chat_set_group_members(uuid,uuid[]) to authenticated;
