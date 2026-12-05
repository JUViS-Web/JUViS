create or replace function public.support_admin_detail(p_admin_id uuid,p_ticket_id uuid)
returns jsonb language plpgsql security definer
set search_path to 'pg_catalog','public','support_private'
as $function$
declare v_ticket support_private.support_tickets%rowtype; v_messages jsonb; v_history jsonb;
begin
  if not exists(select 1 from public.profiles where id=p_admin_id and role='admin') then raise exception 'Forbidden'; end if;
  select * into v_ticket from support_private.support_tickets where id=p_ticket_id;
  if not found then raise exception 'Ticket not found'; end if;
  select coalesce(jsonb_agg(jsonb_build_object('id',m.id,'message',m.message,'sender_type',m.sender_type,
    'sender_user_id',m.sender_user_id,'is_internal',m.is_internal,'created_at',m.created_at) order by m.created_at),'[]'::jsonb)
  into v_messages from support_private.support_messages m where m.ticket_id=p_ticket_id;
  select coalesce(jsonb_agg(jsonb_build_object('action',h.action,'old_value',h.old_value,'new_value',h.new_value,
    'changed_by',h.changed_by,'created_at',h.created_at) order by h.created_at desc),'[]'::jsonb)
  into v_history from support_private.support_history h where h.ticket_id=p_ticket_id;
  return jsonb_build_object('id',v_ticket.id,'subject',v_ticket.subject,'category',v_ticket.category,
    'description',v_ticket.description,'status',v_ticket.status,'submitter_name',v_ticket.submitter_name,
    'contact_email',v_ticket.contact_email,'assigned_to',v_ticket.assigned_to,'created_at',v_ticket.created_at,
    'updated_at',v_ticket.updated_at,'resolved_at',v_ticket.resolved_at,'messages',v_messages,'history',v_history);
end;
$function$;
revoke all on function public.support_admin_detail(uuid,uuid) from public,anon,authenticated;
grant execute on function public.support_admin_detail(uuid,uuid) to service_role;