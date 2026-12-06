drop policy if exists "polls_read_for_poll_viewers" on public.polls;
create policy "polls_read_for_poll_viewers" on public.polls
for select to authenticated using (
  exists (select 1 from public.profiles p where p.id=auth.uid()
    and p.role in ('admin','jf_wart','jf_stellvertreter','jugendsprecher','stv_jugendsprecher','member','sonstige_funktion'))
);
drop policy if exists "poll_options_read_for_poll_viewers" on public.poll_options;
create policy "poll_options_read_for_poll_viewers" on public.poll_options
for select to authenticated using (
  exists (select 1 from public.polls po where po.id=poll_id
    and exists (select 1 from public.profiles p where p.id=auth.uid()
      and p.role in ('admin','jf_wart','jf_stellvertreter','jugendsprecher','stv_jugendsprecher','member','sonstige_funktion')))
);