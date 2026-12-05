-- Public RPC wrappers are callable only with the service_role key.
-- Public clients must use the Edge Functions; the service key never reaches the browser.
create or replace function public.support_create_ticket(
  p_ticket_code_hash text,p_category text,p_subject text,p_description text,
  p_submitter_name text default null,p_contact_email text default null
) returns jsonb language plpgsql security definer
set search_path to 'pg_catalog','support_private'
as $function$
declare v_ticket support_private.support_tickets%rowtype;
begin
  if p_ticket_code_hash !~ '^[0-9a-f]{64}$' then raise exception 'Invalid ticket credential'; end if;
  insert into support_private.support_tickets(ticket_code_hash,category,subject,description,submitter_name,contact_email)
  values(p_ticket_code_hash,p_category,btrim(p_subject),btrim(p_description),nullif(btrim(p_submitter_name),''),nullif(btrim(p_contact_email),'')) returning * into v_ticket;
  insert into support_private.support_history(ticket_id,action,new_value) values(v_ticket.id,'ticket_created','eingegangen');
  return jsonb_build_object('ticket_id',v_ticket.id,'status',v_ticket.status,'created_at',v_ticket.created_at);
end;
$function$;

create or replace function public.support_get_ticket(p_ticket_code_hash text)
returns jsonb language plpgsql security definer
set search_path to 'pg_catalog','support_private'
as $function$
declare v_ticket support_private.support_tickets%rowtype; v_messages jsonb;
begin
  if p_ticket_code_hash !~ '^[0-9a-f]{64}$' then return null; end if;
  select * into v_ticket from support_private.support_tickets where ticket_code_hash=p_ticket_code_hash;
  if not found then return null; end if;
  select coalesce(jsonb_agg(jsonb_build_object('message',m.message,'sender_type',m.sender_type,'created_at',m.created_at) order by m.created_at),'[]'::jsonb)
  into v_messages from support_private.support_messages m where m.ticket_id=v_ticket.id and m.is_internal=false;
  return jsonb_build_object('ticket_id',v_ticket.id,'subject',v_ticket.subject,'description',v_ticket.description,
    'category',v_ticket.category,'status',v_ticket.status,'created_at',v_ticket.created_at,'updated_at',v_ticket.updated_at,
    'resolved_at',v_ticket.resolved_at,'messages',v_messages);
end;
$function$;

revoke all on function public.support_create_ticket(text,text,text,text,text,text) from public,anon,authenticated;
revoke all on function public.support_get_ticket(text) from public,anon,authenticated;
grant execute on function public.support_create_ticket(text,text,text,text,text,text) to service_role;
grant execute on function public.support_get_ticket(text) to service_role;