create extension if not exists pgcrypto;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null,
  email text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_username_length check (char_length(username) between 2 and 50)
);

create table if not exists public.expenses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  amount numeric(12, 2) not null,
  category text not null,
  spent_at timestamptz not null,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint expenses_amount_positive check (amount > 0),
  constraint expenses_title_length check (char_length(title) between 1 and 120)
);

create table if not exists public.goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  description text,
  goal_type text not null default 'general',
  target_value numeric(12, 2),
  current_value numeric(12, 2) not null default 0,
  unit text,
  target_date date,
  frequency text not null default 'one_time',
  status text not null default 'active',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint goals_title_length check (char_length(title) between 1 and 120),
  constraint goals_goal_type_valid check (
    goal_type in ('finance', 'schedule', 'habit', 'payment', 'health', 'general')
  ),
  constraint goals_frequency_valid check (
    frequency in ('one_time', 'daily', 'weekly', 'monthly', 'yearly', 'custom')
  ),
  constraint goals_status_valid check (
    status in ('active', 'paused', 'completed', 'cancelled')
  )
);

alter table public.goals
  drop constraint if exists goals_id_user_id_unique;

alter table public.goals
  add constraint goals_id_user_id_unique unique (id, user_id);

create table if not exists public.schedule_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  goal_id uuid,
  title text not null,
  description text,
  start_at timestamptz not null,
  end_at timestamptz,
  reminder_at timestamptz,
  status text not null default 'scheduled',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint schedule_items_title_length check (char_length(title) between 1 and 120),
  constraint schedule_items_status_valid check (
    status in ('scheduled', 'completed', 'cancelled')
  ),
  constraint schedule_items_end_after_start check (
    end_at is null or end_at >= start_at
  ),
  constraint schedule_items_goal_user_fk foreign key (goal_id, user_id)
    references public.goals(id, user_id)
    on delete set null (goal_id)
);

create table if not exists public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null,
  content text not null,
  created_at timestamptz not null default now(),
  constraint chat_messages_role_valid check (role in ('user', 'assistant', 'system')),
  constraint chat_messages_content_not_empty check (char_length(content) > 0)
);

create table if not exists public.ai_action_proposals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  action_type text not null,
  entity_type text not null,
  payload jsonb not null,
  status text not null default 'pending',
  created_at timestamptz not null default now(),
  confirmed_at timestamptz,
  constraint ai_action_proposals_action_type_valid check (
    action_type in ('create', 'update', 'delete')
  ),
  constraint ai_action_proposals_entity_type_valid check (
    entity_type in ('expense', 'schedule_item', 'goal', 'profile')
  ),
  constraint ai_action_proposals_status_valid check (
    status in ('pending', 'confirmed', 'cancelled', 'expired')
  )
);

create index if not exists expenses_user_id_spent_at_idx
  on public.expenses(user_id, spent_at desc);

create index if not exists goals_user_id_status_idx
  on public.goals(user_id, status);

create index if not exists schedule_items_user_id_start_at_idx
  on public.schedule_items(user_id, start_at);

create index if not exists schedule_items_goal_id_idx
  on public.schedule_items(goal_id);

create index if not exists chat_messages_user_id_created_at_idx
  on public.chat_messages(user_id, created_at desc);

create index if not exists ai_action_proposals_user_id_status_idx
  on public.ai_action_proposals(user_id, status);

drop trigger if exists set_profiles_updated_at on public.profiles;
create trigger set_profiles_updated_at
before update on public.profiles
for each row
execute function public.set_updated_at();

drop trigger if exists set_expenses_updated_at on public.expenses;
create trigger set_expenses_updated_at
before update on public.expenses
for each row
execute function public.set_updated_at();

drop trigger if exists set_goals_updated_at on public.goals;
create trigger set_goals_updated_at
before update on public.goals
for each row
execute function public.set_updated_at();

drop trigger if exists set_schedule_items_updated_at on public.schedule_items;
create trigger set_schedule_items_updated_at
before update on public.schedule_items
for each row
execute function public.set_updated_at();

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, username, email)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'username', split_part(new.email, '@', 1)),
    new.email
  )
  on conflict (id) do update
  set
    username = excluded.username,
    email = excluded.email,
    updated_at = now();

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row
execute function public.handle_new_user();

alter table public.profiles enable row level security;
alter table public.expenses enable row level security;
alter table public.goals enable row level security;
alter table public.schedule_items enable row level security;
alter table public.chat_messages enable row level security;
alter table public.ai_action_proposals enable row level security;

drop policy if exists "Users can view own profile" on public.profiles;
create policy "Users can view own profile"
on public.profiles
for select
to authenticated
using (auth.uid() = id);

drop policy if exists "Users can insert own profile" on public.profiles;
create policy "Users can insert own profile"
on public.profiles
for insert
to authenticated
with check (auth.uid() = id);

drop policy if exists "Users can update own profile" on public.profiles;
create policy "Users can update own profile"
on public.profiles
for update
to authenticated
using (auth.uid() = id)
with check (auth.uid() = id);

drop policy if exists "Users can manage own expenses" on public.expenses;
create policy "Users can manage own expenses"
on public.expenses
for all
to authenticated
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

drop policy if exists "Users can manage own goals" on public.goals;
create policy "Users can manage own goals"
on public.goals
for all
to authenticated
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

drop policy if exists "Users can manage own schedule items" on public.schedule_items;
create policy "Users can manage own schedule items"
on public.schedule_items
for all
to authenticated
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

drop policy if exists "Users can manage own chat messages" on public.chat_messages;
create policy "Users can manage own chat messages"
on public.chat_messages
for all
to authenticated
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

drop policy if exists "Users can manage own AI action proposals" on public.ai_action_proposals;
create policy "Users can manage own AI action proposals"
on public.ai_action_proposals
for all
to authenticated
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

-- Supabase API roles need table privileges in addition to Row Level Security
-- policies. The policies above remain the data-access boundary for users.
grant usage on schema public to anon, authenticated, service_role;
grant select, insert, update, delete on all tables in schema public
  to anon, authenticated, service_role;
grant usage, select on all sequences in schema public
  to anon, authenticated, service_role;

alter default privileges in schema public
  grant select, insert, update, delete on tables to anon, authenticated, service_role;
alter default privileges in schema public
  grant usage, select on sequences to anon, authenticated, service_role;
