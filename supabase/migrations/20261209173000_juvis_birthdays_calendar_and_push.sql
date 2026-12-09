-- Birthdays are available in the shared calendar without exposing full birth dates.
create or replace function public.juvis_get_calendar_birthdays()
returns table (
  member_id uuid,
  first_name text,
  last_name text,
  birth_month integer,
  birth_day integer
)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select
    m.id,
    m.first_name,
    m.last_name,
    extract(month from m.birth_date)::integer,
    extract(day from m.birth_date)::integer
  from public.members m
  where auth.uid() is not null
    and m.birth_date is not null
    and m.leave_date is null
  order by extract(month from m.birth_date), extract(day from m.birth_date), m.last_name, m.first_name;
$$;

revoke all on function public.juvis_get_calendar_birthdays() from public;
grant execute on function public.juvis_get_calendar_birthdays() to authenticated;

-- Queue one reminder at 08:00 local time on the preceding day and one on the birthday.
-- Feb 29 birthdays are observed on Feb 28 in non-leap years.
create or replace function public.juvis_enqueue_birthday_notifications()
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_today date := (now() at time zone 'Europe/Berlin')::date;
  v_tomorrow date := ((now() at time zone 'Europe/Berlin')::date + 1);
  v_today_year integer := extract(year from (now() at time zone 'Europe/Berlin'))::integer;
  v_tomorrow_year integer := extract(year from ((now() at time zone 'Europe/Berlin')::date + 1))::integer;
  v_member record;
  v_birthday_today date;
  v_birthday_tomorrow date;
  v_user_id uuid;
  v_scheduled_for timestamptz := (((now() at time zone 'Europe/Berlin')::date::timestamp + time '08:00') at time zone 'Europe/Berlin');
  v_queued integer := 0;
  v_day integer;
begin
  for v_member in
    select m.id, m.first_name, m.last_name, m.birth_date
    from public.members m
    where m.birth_date is not null
      and m.leave_date is null
  loop
    v_day := least(
      extract(day from v_member.birth_date)::integer,
      extract(day from (date_trunc('month', make_date(v_today_year, extract(month from v_member.birth_date)::integer, 1)) + interval '1 month - 1 day'))::integer
    );
    v_birthday_today := make_date(v_today_year, extract(month from v_member.birth_date)::integer, v_day);

    v_day := least(
      extract(day from v_member.birth_date)::integer,
      extract(day from (date_trunc('month', make_date(v_tomorrow_year, extract(month from v_member.birth_date)::integer, 1)) + interval '1 month - 1 day'))::integer
    );
    v_birthday_tomorrow := make_date(v_tomorrow_year, extract(month from v_member.birth_date)::integer, v_day);

    if v_birthday_today = v_today or v_birthday_tomorrow = v_tomorrow then
      for v_user_id in
        select p.id
        from public.profiles p
        where p.role in ('admin','jf_wart','jf_stellvertreter','jugendsprecher','stv_jugendsprecher')
      loop
        if v_birthday_today = v_today then
          perform public.juvis_queue_user_push(
            v_user_id,
            'birthdays',
            'Heute Geburtstag',
            format('Heute hat %s %s Geburtstag. Herzlichen Glückwunsch!', v_member.first_name, v_member.last_name),
            format('birthday:%s:%s:day-of', v_member.id, v_today_year),
            './',
            v_scheduled_for
          );
          v_queued := v_queued + 1;
        elsif v_birthday_tomorrow = v_tomorrow then
          perform public.juvis_queue_user_push(
            v_user_id,
            'birthdays',
            'Geburtstag morgen',
            format('%s %s hat morgen Geburtstag.', v_member.first_name, v_member.last_name),
            format('birthday:%s:%s:day-before', v_member.id, v_tomorrow_year),
            './',
            v_scheduled_for
          );
          v_queued := v_queued + 1;
        end if;
      end loop;
    end if;
  end loop;

  return v_queued;
end;
$$;

revoke all on function public.juvis_enqueue_birthday_notifications() from public;

select cron.schedule(
  'juvis-birthday-notifications-daily',
  '5 0 * * *',
  $$select public.juvis_enqueue_birthday_notifications();$$
);
