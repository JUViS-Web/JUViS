create table if not exists public.message_forms (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null unique references public.messages(id) on delete cascade,
  fields jsonb not null default '[]'::jsonb,
  allowed_responders text[] not null default array['member','erziehungsberechtigte']::text[],
  deadline timestamptz,
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  constraint message_forms_fields_array check (jsonb_typeof(fields) = 'array'),
  constraint message_forms_allowed_responders check (
    cardinality(allowed_responders) > 0
    and allowed_responders <@ array['member','erziehungsberechtigte']::text[]
  )
);

create table if not exists public.message_form_responses (
  id uuid primary key default gen_random_uuid(),
  form_id uuid not null references public.message_forms(id) on delete cascade,
  member_id uuid not null references public.members(id) on delete cascade,
  submitted_by uuid not null references auth.users(id) on delete restrict,
  answers jsonb not null,
  submitted_at timestamptz not null default now(),
  constraint message_form_responses_answers_object check (jsonb_typeof(answers) = 'object'),
  constraint message_form_responses_one_per_member unique (form_id, member_id)
);

create index if not exists message_form_responses_form_idx
  on public.message_form_responses(form_id, submitted_at desc);
create index if not exists message_form_responses_member_idx
  on public.message_form_responses(member_id);

alter table public.message_forms enable row level security;
alter table public.message_form_responses enable row level security;

create policy message_forms_read_recipients_or_sender
on public.message_forms for select to authenticated
using (
  exists (
    select 1 from public.messages m
    where m.id = message_forms.message_id
      and (m.sender_id = (select auth.uid())
        or current_juvis_role() = any(m.target_roles))
  )
);

create policy message_forms_create_authorized_sender
on public.message_forms for insert to authenticated
with check (
  created_by = (select auth.uid())
  and exists (
    select 1 from public.messages m
    where m.id = message_forms.message_id
      and m.sender_id = (select auth.uid())
  )
  and current_juvis_role() = any(array[
    'admin','jf_wart','jf_stellvertreter','betreuer','leader',
    'jugendsprecher','stv_jugendsprecher'
  ]::text[])
);

create policy message_forms_update_creator_or_leadership
on public.message_forms for update to authenticated
using (
  created_by = (select auth.uid())
  or current_juvis_role() = any(array['admin','jf_wart','jf_stellvertreter']::text[])
)
with check (
  created_by = (select auth.uid())
  or current_juvis_role() = any(array['admin','jf_wart','jf_stellvertreter']::text[])
);

create policy message_forms_delete_creator_or_leadership
on public.message_forms for delete to authenticated
using (
  created_by = (select auth.uid())
  or current_juvis_role() = any(array['admin','jf_wart','jf_stellvertreter']::text[])
);

create policy message_form_responses_read_submitter_or_staff
on public.message_form_responses for select to authenticated
using (
  submitted_by = (select auth.uid())
  or current_juvis_role() = any(array[
    'admin','jf_wart','jf_stellvertreter','betreuer','leader'
  ]::text[])
  or exists (
    select 1 from public.members mem
    where mem.id = message_form_responses.member_id
      and (
        mem.auth_user_id = (select auth.uid())
        or exists (
          select 1 from public.guardian_member_links g
          where g.member_id = mem.id
            and g.guardian_user_id = (select auth.uid())
        )
      )
  )
);

create policy message_form_responses_submit_authorized_member_or_guardian
on public.message_form_responses for insert to authenticated
with check (
  submitted_by = (select auth.uid())
  and exists (
    select 1
    from public.message_forms f
    join public.messages m on m.id = f.message_id
    where f.id = message_form_responses.form_id
      and current_juvis_role() = any(f.allowed_responders)
      and current_juvis_role() = any(m.target_roles)
      and (f.deadline is null or now() <= f.deadline)
      and (
        (current_juvis_role() = 'member' and exists (
          select 1 from public.members mem
          where mem.id = message_form_responses.member_id
            and mem.auth_user_id = (select auth.uid())
            and mem.leave_date is null
        ))
        or
        (current_juvis_role() = 'erziehungsberechtigte' and exists (
          select 1 from public.guardian_member_links g
          where g.member_id = message_form_responses.member_id
            and g.guardian_user_id = (select auth.uid())
        ))
      )
  )
);

grant select, insert, update, delete on public.message_forms to authenticated;
grant select, insert on public.message_form_responses to authenticated;
