create table if not exists public.juvis_calendar_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  token_hash text not null unique,
  label text not null default 'JUVIS Kalender',
  created_at timestamptz not null default now(),
  revoked_at timestamptz
);
create index if not exists juvis_calendar_subscriptions_user_idx on public.juvis_calendar_subscriptions(user_id) where revoked_at is null;
alter table public.juvis_calendar_subscriptions enable row level security;
revoke all on public.juvis_calendar_subscriptions from anon, authenticated;
grant select on public.juvis_calendar_subscriptions to service_role;
create or replace function public.juvis_create_calendar_subscription(p_token text, p_label text default 'JUVIS Kalender')
returns void language plpgsql security definer set search_path = public, extensions, pg_temp as $$
begin
  if auth.uid() is null then raise exception 'Anmeldung erforderlich'; end if;
  if p_token is null or length(p_token) < 32 or length(p_token) > 200 then raise exception 'Ungültiger Kalendertoken'; end if;
  update public.juvis_calendar_subscriptions set revoked_at = now() where user_id = auth.uid() and revoked_at is null;
  insert into public.juvis_calendar_subscriptions(user_id, token_hash, label)
  values (auth.uid(), encode(digest(convert_to(p_token, 'UTF8'), 'sha256'), 'hex'), coalesce(nullif(left(trim(p_label), 100), ''), 'JUVIS Kalender'));
end;
$$;
create or replace function public.juvis_revoke_calendar_subscription()
returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if auth.uid() is null then raise exception 'Anmeldung erforderlich'; end if;
  update public.juvis_calendar_subscriptions set revoked_at = now() where user_id = auth.uid() and revoked_at is null;
end;
$$;
revoke all on function public.juvis_create_calendar_subscription(text,text) from public;
revoke all on function public.juvis_revoke_calendar_subscription() from public;
grant execute on function public.juvis_create_calendar_subscription(text,text) to authenticated;
grant execute on function public.juvis_revoke_calendar_subscription() to authenticated;