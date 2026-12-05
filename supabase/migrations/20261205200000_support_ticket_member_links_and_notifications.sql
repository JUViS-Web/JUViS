alter table support_private.support_tickets
  add column if not exists member_id uuid references public.members(id) on delete set null,
  add column if not exists member_name_snapshot text,
  add column if not exists requester_user_id uuid references auth.users(id) on delete set null;

create index if not exists support_tickets_member_id_idx on support_private.support_tickets(member_id);
create index if not exists support_tickets_requester_user_id_idx on support_private.support_tickets(requester_user_id);

create or replace function public.support_create_ticket(
  p_ticket_code_hash text,p_category text,p_subject text,p_description text,
  p_submitter_name text default null,p_contact_email text default null,
  p_member_id uuid default null,p_member_name text default null,p_requester_user_id uuid default null
) returns jsonb language plpgsql security definer
set search_path=pg_catalog,public,support_private
as $$
declare v_ticket support_private.support_tickets%rowtype;
begin
 if p_ticket_code_hash !~ '^[0-9a-f]{64}$' then raise exception 'Invalid ticket credential'; end if;
 if nullif(btrim(p_submitter_name),'') is null then raise exception 'Applicant name required'; end if;
 if p_member_id is not null and not exists(select 1 from public.members m where m.id=p_member_id and m.leave_date is null) then raise exception 'Invalid member'; end if;
 insert into support_private.support_tickets(ticket_code_hash,category,subject,description,submitter_name,contact_email,member_id,member_name_snapshot,requester_user_id)
 values(p_ticket_code_hash,p_category,btrim(p_subject),btrim(p_description),btrim(p_submitter_name),nullif(btrim(p_contact_email),''),p_member_id,nullif(btrim(p_member_name),''),p_requester_user_id)
 returning * into v_ticket;
 insert into support_private.support_history(ticket_id,action,new_value) values(v_ticket.id,'ticket_created','eingegangen');
 return jsonb_build_object('ticket_id',v_ticket.id,'status',v_ticket.status,'created_at',v_ticket.created_at);
end;
$$;
revoke all on function public.support_create_ticket(text,text,text,text,text,text,uuid,text,uuid) from public,anon,authenticated;
grant execute on function public.support_create_ticket(text,text,text,text,text,text,uuid,text,uuid) to service_role;

create or replace function public.support_admin_detail(p_admin_id uuid,p_ticket_id uuid)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public,support_private
as $$
declare v_ticket support_private.support_tickets%rowtype; v_messages jsonb; v_history jsonb;
begin
 if not exists(select 1 from public.profiles where id=p_admin_id and role='admin') then raise exception 'Forbidden'; end if;
 select * into v_ticket from support_private.support_tickets where id=p_ticket_id;
 if not found then raise exception 'Ticket not found'; end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',m.id,'message',m.message,'sender_type',m.sender_type,'sender_user_id',m.sender_user_id,'is_internal',m.is_internal,'created_at',m.created_at) order by m.created_at),'[]'::jsonb) into v_messages from support_private.support_messages m where m.ticket_id=p_ticket_id;
 select coalesce(jsonb_agg(jsonb_build_object('action',h.action,'old_value',h.old_value,'new_value',h.new_value,'changed_by',h.changed_by,'created_at',h.created_at) order by h.created_at desc),'[]'::jsonb) into v_history from support_private.support_history h where h.ticket_id=p_ticket_id;
 return jsonb_build_object('id',v_ticket.id,'subject',v_ticket.subject,'category',v_ticket.category,'description',v_ticket.description,'status',v_ticket.status,'submitter_name',v_ticket.submitter_name,'contact_email',v_ticket.contact_email,'member_id',v_ticket.member_id,'member_name',v_ticket.member_name_snapshot,'requester_user_id',v_ticket.requester_user_id,'assigned_to',v_ticket.assigned_to,'created_at',v_ticket.created_at,'updated_at',v_ticket.updated_at,'resolved_at',v_ticket.resolved_at,'messages',v_messages,'history',v_history);
end;
$$;
revoke all on function public.support_admin_detail(uuid,uuid) from public,anon,authenticated;
grant execute on function public.support_admin_detail(uuid,uuid) to service_role;

create or replace function public.support_admin_list(p_admin_id uuid,p_status text default null)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public,support_private
as $$
declare v_result jsonb;
begin
 if not exists(select 1 from public.profiles where id=p_admin_id and role='admin') then raise exception 'Forbidden'; end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',t.id,'subject',t.subject,'category',t.category,'description',t.description,'status',t.status,'submitter_name',t.submitter_name,'member_name',t.member_name_snapshot,'member_id',t.member_id,'requester_user_id',t.requester_user_id,'contact_email',t.contact_email,'assigned_to',t.assigned_to,'created_at',t.created_at,'updated_at',t.updated_at,'resolved_at',t.resolved_at) order by t.created_at desc),'[]'::jsonb) into v_result
 from support_private.support_tickets t where p_status is null or t.status=p_status;
 return v_result;
end;
$$;
revoke all on function public.support_admin_list(uuid,text) from public,anon,authenticated;
grant execute on function public.support_admin_list(uuid,text) to service_role;