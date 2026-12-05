create or replace function public.support_get_ticket_recipient(p_ticket_id uuid)
returns uuid language plpgsql security definer
set search_path=pg_catalog,public,support_private
as $$
declare v_user_id uuid;
begin
 select m.auth_user_id into v_user_id from support_private.support_tickets t
 join public.members m on m.id=t.member_id where t.id=p_ticket_id;
 return v_user_id;
end;
$$;
revoke all on function public.support_get_ticket_recipient(uuid) from public,anon,authenticated;
grant execute on function public.support_get_ticket_recipient(uuid) to service_role;