create or replace function public.support_admin_list(p_admin_id uuid,p_status text default null)
returns jsonb language plpgsql security definer
set search_path to 'pg_catalog','public','support_private'
as $function$
declare v_result jsonb;
begin
  if not exists(select 1 from public.profiles where id=p_admin_id and role='admin') then raise exception 'Forbidden'; end if;
  select coalesce(jsonb_agg(jsonb_build_object('id',t.id,'subject',t.subject,'category',t.category,'description',t.description,
    'status',t.status,'submitter_name',t.submitter_name,'contact_email',t.contact_email,'assigned_to',t.assigned_to,
    'created_at',t.created_at,'updated_at',t.updated_at,'resolved_at',t.resolved_at) order by t.created_at desc),'[]'::jsonb)
  into v_result from support_private.support_tickets t where p_status is null or t.status=p_status;
  return v_result;
end;
$function$;

create or replace function public.support_admin_update_ticket(p_admin_id uuid,p_ticket_id uuid,p_status text,p_assigned_to uuid default null)
returns jsonb language plpgsql security definer
set search_path to 'pg_catalog','public','support_private'
as $function$
declare v_old_status text; v_ticket support_private.support_tickets%rowtype;
begin
  if not exists(select 1 from public.profiles where id=p_admin_id and role='admin') then raise exception 'Forbidden'; end if;
  if p_status not in ('eingegangen','offen','in_bearbeitung','rueckfrage','geloest','geschlossen') then raise exception 'Invalid status'; end if;
  select status into v_old_status from support_private.support_tickets where id=p_ticket_id for update;
  if not found then raise exception 'Ticket not found'; end if;
  update support_private.support_tickets set status=p_status,assigned_to=p_assigned_to,updated_at=now(),
    resolved_at=case when p_status in ('geloest','geschlossen') then coalesce(resolved_at,now()) else null end
  where id=p_ticket_id returning * into v_ticket;
  insert into support_private.support_history(ticket_id,action,old_value,new_value,changed_by)
  values(p_ticket_id,'ticket_updated',v_old_status,p_status,p_admin_id);
  return jsonb_build_object('id',v_ticket.id,'status',v_ticket.status,'updated_at',v_ticket.updated_at);
end;
$function$;

create or replace function public.support_admin_reply(p_admin_id uuid,p_ticket_id uuid,p_message text,p_internal boolean default false)
returns jsonb language plpgsql security definer
set search_path to 'pg_catalog','public','support_private'
as $function$
declare v_message support_private.support_messages%rowtype;
begin
  if not exists(select 1 from public.profiles where id=p_admin_id and role='admin') then raise exception 'Forbidden'; end if;
  if char_length(btrim(p_message))<1 or char_length(p_message)>8000 then raise exception 'Invalid message'; end if;
  if not exists(select 1 from support_private.support_tickets where id=p_ticket_id) then raise exception 'Ticket not found'; end if;
  insert into support_private.support_messages(ticket_id,message,sender_type,sender_user_id,is_internal)
  values(p_ticket_id,btrim(p_message),'admin',p_admin_id,p_internal) returning * into v_message;
  update support_private.support_tickets set updated_at=now() where id=p_ticket_id;
  insert into support_private.support_history(ticket_id,action,new_value,changed_by)
  values(p_ticket_id,case when p_internal then 'internal_note' else 'admin_reply' end,'message_added',p_admin_id);
  return jsonb_build_object('id',v_message.id,'created_at',v_message.created_at);
end;
$function$;

revoke all on function public.support_admin_list(uuid,text) from public,anon,authenticated;
revoke all on function public.support_admin_update_ticket(uuid,uuid,text,uuid) from public,anon,authenticated;
revoke all on function public.support_admin_reply(uuid,uuid,text,boolean) from public,anon,authenticated;
grant execute on function public.support_admin_list(uuid,text) to service_role;
grant execute on function public.support_admin_update_ticket(uuid,uuid,text,uuid) to service_role;
grant execute on function public.support_admin_reply(uuid,uuid,text,boolean) to service_role;