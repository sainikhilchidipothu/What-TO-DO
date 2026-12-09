-- Push reminders: run this in the Supabase SQL editor after the user_state
-- table from docs/SUPABASE_SETUP.md exists. See docs/PUSH_REMINDERS.md.

-- One row per browser/device that turned on push reminders.
create table if not exists public.push_subscriptions (
  endpoint     text primary key,
  user_id      uuid not null references auth.users (id) on delete cascade,
  subscription jsonb not null,
  time_zone    text not null default 'UTC',
  created_at   timestamptz not null default now()
);

alter table public.push_subscriptions enable row level security;

create policy "read own subscriptions" on public.push_subscriptions
  for select using (auth.uid() = user_id);
create policy "add own subscriptions" on public.push_subscriptions
  for insert with check (auth.uid() = user_id);
create policy "update own subscriptions" on public.push_subscriptions
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "remove own subscriptions" on public.push_subscriptions
  for delete using (auth.uid() = user_id);

grant select, insert, update, delete on public.push_subscriptions to authenticated;

-- Which reminders were already sent, so each one goes out once.
-- Only the edge function (service role) touches it; RLS on with no policies.
create table if not exists public.sent_reminders (
  user_id uuid not null references auth.users (id) on delete cascade,
  tag     text not null,
  sent_at timestamptz not null default now(),
  primary key (user_id, tag)
);
alter table public.sent_reminders enable row level security;
