-- JUVIS Support: private ticket storage.
-- Depends on public.profiles(id), which is created by the main JUVIS schema.
create schema if not exists support_private;
revoke all on schema support_private from public, anon, authenticated;
grant usage on schema support_private to service_role;

create table if not exists support_private.support_tickets (
  id uuid primary key default gen_random_uuid(),
  ticket_code_hash text not null unique check (ticket_code_hash ~ '^[0-9a-f]{64}$'),
  category text not null check (category in ('login','website_error','feature_error','account_permissions','other')),
  subject text not null check (char_length(btrim(subject)) between 3 and 120),
  description text not null check (char_length(btrim(description)) between 10 and 8000),
  submitter_name text check (submitter_name is null or char_length(submitter_name) <= 100),
  contact_email text check (contact_email is null or char_length(contact_email) <= 254),
  status text not null default 'eingegangen' check (status in ('eingegangen','offen','in_bearbeitung','rueckfrage','geloest','geschlossen')),
  assigned_to uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  resolved_at timestamptz
);

create table if not exists support_private.support_messages (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references support_private.support_tickets(id) on delete cascade,
  message text not null check (char_length(btrim(message)) between 1 and 8000),
  sender_type text not null check (sender_type in ('requester','admin','system')),
  sender_user_id uuid references public.profiles(id) on delete set null,
  is_internal boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists support_private.support_history (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references support_private.support_tickets(id) on delete cascade,
  action text not null check (char_length(action) between 1 and 100),
  old_value text,
  new_value text,
  changed_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists support_tickets_status_created_idx on support_private.support_tickets(status,created_at desc);
create index if not exists support_tickets_assigned_to_idx on support_private.support_tickets(assigned_to);
create index if not exists support_messages_ticket_created_idx on support_private.support_messages(ticket_id,created_at);
create index if not exists support_history_ticket_created_idx on support_private.support_history(ticket_id,created_at desc);

alter table support_private.support_tickets enable row level security;
alter table support_private.support_messages enable row level security;
alter table support_private.support_history enable row level security;
revoke all on all tables in schema support_private from public, anon, authenticated;
grant all on all tables in schema support_private to service_role;