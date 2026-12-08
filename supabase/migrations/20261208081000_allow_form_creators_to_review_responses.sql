drop policy if exists message_form_responses_read_submitter_or_staff on public.message_form_responses;
create policy message_form_responses_read_submitter_or_staff
on public.message_form_responses for select to authenticated
using (
  submitted_by = (select auth.uid())
  or current_juvis_role() = any(array['admin','jf_wart','jf_stellvertreter','betreuer','leader']::text[])
  or exists (
    select 1 from public.message_forms f
    join public.messages m on m.id = f.message_id
    where f.id = message_form_responses.form_id
      and m.sender_id = (select auth.uid())
  )
  or exists (
    select 1 from public.members mem
    where mem.id = message_form_responses.member_id
      and (
        mem.auth_user_id = (select auth.uid())
        or exists (
          select 1 from public.guardian_member_links g
          where g.member_id = mem.id and g.guardian_user_id = (select auth.uid())
        )
      )
  )
);