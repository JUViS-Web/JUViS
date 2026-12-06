create or replace function private.get_poll_results(p_poll_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_poll public.polls%rowtype;
  v_role text;
  v_result jsonb;
begin
  if auth.uid() is null then raise exception 'Anmeldung erforderlich.'; end if;
  select * into v_poll from public.polls where id = p_poll_id;
  if not found then raise exception 'Umfrage nicht gefunden.'; end if;
  select role into v_role from public.profiles where id = auth.uid();
  if v_role not in ('admin','jf_wart','jf_stellvertreter','jugendsprecher','stv_jugendsprecher') then
    raise exception 'Keine Berechtigung zur Ergebniseinsicht.';
  end if;
  select jsonb_build_object(
    'participation_count',(select count(*) from public.poll_participation where poll_id=p_poll_id),
    'options',coalesce((
      select jsonb_agg(jsonb_build_object(
        'id',o.id,'label',o.label,'votes',(select count(*) from public.poll_votes v where v.poll_id=p_poll_id and v.option_id=o.id),
        'voters',case when v_poll.anonymity_mode='identified' then coalesce((
          select jsonb_agg(coalesce(nullif(pr.display_name,''),nullif(concat_ws(' ',m.first_name,m.last_name),''),'Mitglied') order by coalesce(pr.display_name,concat_ws(' ',m.first_name,m.last_name)))
          from public.poll_votes v
          join public.profiles pr on pr.id=v.voter_id
          left join public.members m on m.auth_user_id=pr.id
          where v.poll_id=p_poll_id and v.option_id=o.id and v.voter_id is not null
        ),'[]'::jsonb) else '[]'::jsonb end
      ) order by o.sort_order)
      from public.poll_options o where o.poll_id=p_poll_id
    ),'[]'::jsonb)
  ) into v_result;
  return v_result;
end;
$$;
