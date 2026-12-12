create or replace function public.juvis_notify_event_change()
returns trigger
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_event_id uuid;
  v_title text;
  v_starts_at timestamptz;
  v_category text;
  v_member_id uuid;
  v_key text;
  v_notification_title text;
  v_notification_body text;
begin
  if tg_op = 'DELETE' then
    v_event_id := old.id;
    v_title := old.title;
    v_starts_at := old.starts_at;
    v_category := 'events_cancelled';
    v_notification_title := 'Dienst abgesagt';
    v_key := 'event-cancelled:' || old.id::text || ':' || clock_timestamp()::text;
  else
    if new.title is not distinct from old.title
       and new.starts_at is not distinct from old.starts_at
       and new.ends_at is not distinct from old.ends_at
       and new.location is not distinct from old.location
       and new.description is not distinct from old.description
       and new.cancelled_at is not distinct from old.cancelled_at then
      return new;
    end if;

    v_event_id := new.id;
    v_title := new.title;
    v_starts_at := new.starts_at;

    if new.cancelled_at is distinct from old.cancelled_at and new.cancelled_at is not null then
      v_category := 'events_cancelled';
      v_notification_title := 'Dienst abgesagt';
      v_key := 'event-cancelled:' || new.id::text || ':' || new.cancelled_at::text;
    elsif new.cancelled_at is distinct from old.cancelled_at and new.cancelled_at is null then
      v_category := 'events_changed';
      v_notification_title := 'Absage aufgehoben';
      v_key := 'event-restored:' || new.id::text || ':' || clock_timestamp()::text;
    else
      v_category := 'events_changed';
      v_notification_title := 'Dienst geändert';
      v_key := 'event-changed:' || new.id::text || ':' || clock_timestamp()::text;
    end if;
  end if;

  if tg_op = 'UPDATE' and new.cancelled_at is distinct from old.cancelled_at and new.cancelled_at is not null then
    v_notification_body := coalesce(v_title, 'Veranstaltung') ||
      case when v_starts_at is null then '' else ' am ' ||
        to_char(v_starts_at at time zone 'Europe/Berlin', 'DD.MM.YYYY') || ' um ' ||
        to_char(v_starts_at at time zone 'Europe/Berlin', 'HH24:MI') || ' Uhr' end ||
      ' wurde abgesagt.';
  elsif tg_op = 'UPDATE' and new.cancelled_at is distinct from old.cancelled_at and new.cancelled_at is null then
    v_notification_body := 'Die Absage von ' || coalesce(v_title, 'Veranstaltung') ||
      ' wurde aufgehoben. Der Termin findet wieder statt.';
  else
    v_notification_body := coalesce(v_title, 'Veranstaltung') ||
      case when v_starts_at is null then '' else ' – ' ||
        to_char(v_starts_at at time zone 'Europe/Berlin', 'DD.MM.YYYY HH24:MI') || ' Uhr' end;
  end if;

  for v_member_id in
    select ep.member_id from public.event_participants ep where ep.event_id = v_event_id
  loop
    perform public.juvis_queue_member_push(
      v_member_id, v_category, v_notification_title, v_notification_body,
      v_key || ':' || v_member_id::text
    );
  end loop;

  perform public.juvis_queue_event_staff_push(
    v_category, v_notification_title, v_notification_body, v_key || ':staff'
  );

  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$function$;