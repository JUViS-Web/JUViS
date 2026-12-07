-- JUVIS: member-submitted clothing issue reports
create table if not exists public.clothing_reports (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members(id) on delete cascade,
  clothing_id uuid not null references public.clothing(id) on delete cascade,
  reason text not null check (reason in ('too_small','lost')),
  description text,
  status text not null default 'new' check (status in ('new','in_progress','completed')),
  resolution_note text,
  created_by uuid not null references auth.users(id),
  reviewed_by uuid references auth.users(id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint clothing_reports_clothing_member_match
    check (member_id is not null)
);

create index if not exists clothing_reports_member_created_idx
  on public.clothing_reports(member_id, created_at desc);
create index if not exists clothing_reports_status_created_idx
  on public.clothing_reports(status, created_at desc);

alter table public.clothing_reports enable row level security;

drop policy if exists "clothing reports read own or staff" on public.clothing_reports;
create policy "clothing reports read own or staff"
on public.clothing_reports for select to authenticated
using (
  exists (
    select 1 from public.members m
    where m.id = clothing_reports.member_id and m.auth_user_id = auth.uid()
  )
  or public.current_juvis_role() in ('admin','jf_wart','jf_stellvertreter','betreuer')
);

drop policy if exists "members create own clothing reports" on public.clothing_reports;
create policy "members create own clothing reports"
on public.clothing_reports for insert to authenticated
with check (
  created_by = auth.uid()
  and status = 'new'
  and reviewed_by is null
  and reviewed_at is null
  and exists (
    select 1
    from public.members m
    join public.clothing c on c.member_id = m.id
    where m.id = clothing_reports.member_id
      and m.auth_user_id = auth.uid()
      and c.id = clothing_reports.clothing_id
  )
);

drop policy if exists "staff update clothing reports" on public.clothing_reports;
create policy "staff update clothing reports"
on public.clothing_reports for update to authenticated
using (public.current_juvis_role() in ('admin','jf_wart','jf_stellvertreter','betreuer'))
with check (public.current_juvis_role() in ('admin','jf_wart','jf_stellvertreter','betreuer'));

drop policy if exists "staff delete clothing reports" on public.clothing_reports;
create policy "staff delete clothing reports"
on public.clothing_reports for delete to authenticated
using (public.current_juvis_role() in ('admin','jf_wart','jf_stellvertreter','betreuer'));

create or replace function public.set_clothing_reports_updated_at()
returns trigger language plpgsql set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists clothing_reports_updated_at on public.clothing_reports;
create trigger clothing_reports_updated_at
before update on public.clothing_reports
for each row execute function public.set_clothing_reports_updated_at();
