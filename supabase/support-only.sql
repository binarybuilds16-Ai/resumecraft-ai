-- Standalone alternative to the full platform migrations for a dedicated project.
-- Only the server handles submissions and verified admin access.
create table if not exists public.feedback_tickets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid,
  email text not null check (char_length(email) between 1 and 254),
  category text not null check (category in ('bug','feature','billing','general')),
  subject text not null check (char_length(subject) between 3 and 140),
  message text not null check (char_length(message) between 5 and 2000),
  status text not null default 'open' check (status in ('open','in_progress','resolved')),
  admin_note text not null default '' check (char_length(admin_note) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.feedback_tickets enable row level security;
revoke all on public.feedback_tickets from public, anon, authenticated;
grant select, insert, update on public.feedback_tickets to service_role;
create index if not exists feedback_newest on public.feedback_tickets(created_at desc, id);
