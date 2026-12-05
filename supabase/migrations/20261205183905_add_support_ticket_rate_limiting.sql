create table if not exists support_private.support_rate_limits (
  ip_hash text primary key check (ip_hash ~ '^[0-9a-f]{64}$'),
  window_started_at timestamptz not null default now(),
  request_count integer not null default 1 check (request_count >= 0),
  updated_at timestamptz not null default now()
);
alter table support_private.support_rate_limits enable row level security;
revoke all on support_private.support_rate_limits from public, anon, authenticated;
grant all on support_private.support_rate_limits to service_role;

create or replace function public.support_check_rate_limit(p_ip_hash text)
returns boolean
language plpgsql
security definer
set search_path to 'pg_catalog','support_private'
as $function$
declare v_count integer;
begin
  if p_ip_hash !~ '^[0-9a-f]{64}$' then return false; end if;
  insert into support_private.support_rate_limits(ip_hash,window_started_at,request_count,updated_at)
  values(p_ip_hash,now(),1,now())
  on conflict(ip_hash) do update
    set request_count = case
          when support_rate_limits.window_started_at < now() - interval '1 hour' then 1
          else support_rate_limits.request_count + 1
        end,
        window_started_at = case
          when support_rate_limits.window_started_at < now() - interval '1 hour' then now()
          else support_rate_limits.window_started_at
        end,
        updated_at = now()
  returning request_count into v_count;
  return v_count <= 5;
end;
$function$;
revoke all on function public.support_check_rate_limit(text) from public, anon, authenticated;
grant execute on function public.support_check_rate_limit(text) to service_role;