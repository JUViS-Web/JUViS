
revoke all on function public.juvis_get_calendar_birthdays() from anon;
grant execute on function public.juvis_get_calendar_birthdays() to authenticated;

revoke all on function public.juvis_enqueue_birthday_notifications() from anon, authenticated;
