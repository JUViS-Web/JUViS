-- Deep links for direct and group chat push notifications.
create or replace function private.queue_chat_push()
returns trigger language plpgsql security definer set search_path=''
as $$
declare v_title text; v_sender text; v_url text;
begin
 select coalesce(nullif(p.display_name,''),nullif(p.username,''),'JUVIS-Nutzer')
 into v_sender from public.profiles p where p.id=new.sender_id;

 if tg_table_name='chat_messages' then
  select './?page=messenger&chat_type=direct&chat_id='||new.conversation_id::text into v_url;
  insert into public.push_notification_queue(recipient_user_id,category,title,body,url,dedupe_key)
  select recipient_id,'chat_new','Neue Chatnachricht',
    left(coalesce(v_sender,'JUVIS-Nutzer')||': '||new.body,180),v_url,
    'chat-direct-'||new.id::text||'-'||recipient_id::text
  from (
    select case when c.user_one=new.sender_id then c.user_two else c.user_one end recipient_id
    from public.chat_conversations c
    where c.id=new.conversation_id and (c.user_one=new.sender_id or c.user_two=new.sender_id)
  ) recipients;
 else
  select g.title into v_title from public.chat_groups g where g.id=new.group_id;
  v_url := './?page=messenger&chat_type=group&chat_id='||new.group_id::text;
  insert into public.push_notification_queue(recipient_user_id,category,title,body,url,dedupe_key)
  select gm.user_id,'chat_new','Neue Nachricht: '||coalesce(v_title,'Gruppe'),
    left(coalesce(v_sender,'JUVIS-Nutzer')||': '||new.body,180),v_url,
    'chat-group-'||new.id::text||'-'||gm.user_id::text
  from public.chat_group_members gm
  where gm.group_id=new.group_id and gm.user_id<>new.sender_id;
 end if;
 return new;
end $$;
revoke all on function private.queue_chat_push() from public,anon,authenticated;
