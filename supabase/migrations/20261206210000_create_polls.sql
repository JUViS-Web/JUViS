-- JUVIS Umfragen: getrennte Teilnahme- und Antworttabellen für anonyme Abstimmungen.
create schema if not exists private;
grant usage on schema private to authenticated;

create table if not exists public.polls (
  id uuid primary key default gen_random_uuid(),
  created_by uuid not null references auth.users(id) on delete restrict,
  question text not null check (char_length(question) between 1 and 240),
  description text,
  selection_type text not null check (selection_type in ('single','multiple')),
  anonymity_mode text not null check (anonymity_mode in ('anonymous','identified')),
  closes_at timestamptz,
  is_closed boolean not null default false,
  created_at timestamptz not null default now()
);
create table if not exists public.poll_options (
  id uuid primary key default gen_random_uuid(),
  poll_id uuid not null references public.polls(id) on delete cascade,
  label text not null check (char_length(label) between 1 and 160),
  sort_order integer not null default 0
);
create table if not exists public.poll_participation (
  id uuid primary key default gen_random_uuid(),
  poll_id uuid not null references public.polls(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (poll_id,user_id)
);
create table if not exists public.poll_votes (
  id uuid primary key default gen_random_uuid(),
  poll_id uuid not null references public.polls(id) on delete cascade,
  option_id uuid not null references public.poll_options(id) on delete cascade,
  voter_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create unique index if not exists poll_votes_identified_unique
  on public.poll_votes(poll_id,voter_id,option_id) where voter_id is not null;
create index if not exists poll_votes_poll_idx on public.poll_votes(poll_id);
create index if not exists poll_options_poll_idx on public.poll_options(poll_id,sort_order);

alter table public.polls enable row level security;
alter table public.poll_options enable row level security;
alter table public.poll_participation enable row level security;
alter table public.poll_votes enable row level security;

drop policy if exists "polls_read_for_authenticated" on public.polls;
create policy "polls_read_for_authenticated" on public.polls
for select to authenticated using (true);
drop policy if exists "polls_create_for_poll_managers" on public.polls;
create policy "polls_create_for_poll_managers" on public.polls
for insert to authenticated with check (
  created_by = auth.uid() and exists (
    select 1 from public.profiles p where p.id = auth.uid()
    and p.role in ('admin','jf_wart','jf_stellvertreter','jugendsprecher','stv_jugendsprecher')
  )
);
drop policy if exists "polls_update_for_poll_managers" on public.polls;
create policy "polls_update_for_poll_managers" on public.polls
for update to authenticated using (
  exists (select 1 from public.profiles p where p.id = auth.uid()
    and p.role in ('admin','jf_wart','jf_stellvertreter','jugendsprecher','stv_jugendsprecher'))
) with check (true);
drop policy if exists "polls_delete_for_poll_managers" on public.polls;
create policy "polls_delete_for_poll_managers" on public.polls
for delete to authenticated using (
  exists (select 1 from public.profiles p where p.id = auth.uid()
    and p.role in ('admin','jf_wart','jf_stellvertreter','jugendsprecher','stv_jugendsprecher'))
);
drop policy if exists "poll_options_read" on public.poll_options;
create policy "poll_options_read" on public.poll_options
for select to authenticated using (true);
drop policy if exists "poll_options_manage" on public.poll_options;
create policy "poll_options_manage" on public.poll_options
for all to authenticated using (
  exists (select 1 from public.polls po where po.id = poll_id and po.created_by = auth.uid())
  or exists (select 1 from public.profiles p where p.id = auth.uid()
    and p.role in ('admin','jf_wart','jf_stellvertreter'))
) with check (
  exists (select 1 from public.polls po where po.id = poll_id and po.created_by = auth.uid())
  or exists (select 1 from public.profiles p where p.id = auth.uid()
    and p.role in ('admin','jf_wart','jf_stellvertreter'))
);
-- No direct client access to participation or vote rows. RPC functions below are the only interface.
revoke all on public.poll_participation from anon, authenticated;
revoke all on public.poll_votes from anon, authenticated;
grant select on public.polls, public.poll_options to authenticated;
grant insert, update, delete on public.polls, public.poll_options to authenticated;

create or replace function private.submit_poll_vote(p_poll_id uuid, p_option_ids uuid[])
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_poll public.polls%rowtype;
  v_role text;
  v_count integer;
  v_distinct integer;
begin
  if auth.uid() is null then raise exception 'Anmeldung erforderlich.'; end if;
  select role into v_role from public.profiles where id=auth.uid();
  if v_role not in ('member','sonstige_funktion') then raise exception 'Du bist nicht zur Abstimmung berechtigt.'; end if;
  select * into v_poll from public.polls where id = p_poll_id for update;
  if not found then raise exception 'Umfrage nicht gefunden.'; end if;
  if v_poll.is_closed or (v_poll.closes_at is not null and v_poll.closes_at <= now()) then
    raise exception 'Diese Umfrage ist bereits beendet.';
  end if;
  v_count := coalesce(array_length(p_option_ids,1),0);
  select count(distinct x) into v_distinct from unnest(p_option_ids) x;
  if v_count < 1 or v_count > 10 or v_distinct <> v_count then
    raise exception 'Bitte wähle gültige Antwortmöglichkeiten.';
  end if;
  if v_poll.selection_type = 'single' and v_count <> 1 then
    raise exception 'Bei dieser Umfrage ist genau eine Antwort erlaubt.';
  end if;
  if (select count(*) from public.poll_options where poll_id = p_poll_id and id = any(p_option_ids)) <> v_count then
    raise exception 'Eine oder mehrere Antworten sind ungültig.';
  end if;
  insert into public.poll_participation(poll_id,user_id) values (p_poll_id,auth.uid());
  if v_poll.anonymity_mode = 'anonymous' then
    insert into public.poll_votes(poll_id,option_id,voter_id)
    select p_poll_id, x, null from unnest(p_option_ids) x;
  else
    insert into public.poll_votes(poll_id,option_id,voter_id)
    select p_poll_id, x, auth.uid() from unnest(p_option_ids) x;
  end if;
end;
$$;
revoke all on function private.submit_poll_vote(uuid,uuid[]) from public;
grant execute on function private.submit_poll_vote(uuid,uuid[]) to authenticated;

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
revoke all on function private.get_poll_results(uuid) from public;
grant execute on function private.get_poll_results(uuid) to authenticated;

create or replace function private.has_poll_voted(p_poll_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.poll_participation
    where poll_id=p_poll_id and user_id=auth.uid()
  );
$$;
revoke all on function private.has_poll_voted(uuid) from public;
grant execute on function private.has_poll_voted(uuid) to authenticated;

-- Public, SECURITY INVOKER wrappers are the only RPC endpoints exposed through PostgREST.
create or replace function public.submit_poll_vote(p_poll_id uuid, p_option_ids uuid[])
returns void
language sql
security invoker
set search_path = public, private
as $$ select private.submit_poll_vote(p_poll_id,p_option_ids); $$;
revoke all on function public.submit_poll_vote(uuid,uuid[]) from public, anon;
grant execute on function public.submit_poll_vote(uuid,uuid[]) to authenticated;

create or replace function public.get_poll_results(p_poll_id uuid)
returns jsonb
language sql
security invoker
set search_path = public, private
as $$ select private.get_poll_results(p_poll_id); $$;
revoke all on function public.get_poll_results(uuid) from public, anon;
grant execute on function public.get_poll_results(uuid) to authenticated;

create or replace function public.has_poll_voted(p_poll_id uuid)
returns boolean
language sql
security invoker
set search_path = public, private
as $$ select private.has_poll_voted(p_poll_id); $$;
revoke all on function public.has_poll_voted(uuid) from public, anon;
grant execute on function public.has_poll_voted(uuid) to authenticated;
