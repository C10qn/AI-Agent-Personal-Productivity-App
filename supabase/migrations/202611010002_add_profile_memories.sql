-- Durable facts explicitly stated by the user in agent conversations.
-- Conversation history remains short lived; these small, validated memories
-- are the only conversational details retained for personalisation.
create table if not exists public.profile_memories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  memory_key text not null,
  category text not null,
  value text not null,
  confidence numeric(4, 3) not null default 1,
  status text not null default 'active',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profile_memories_key_format check (memory_key ~ '^[a-z0-9][a-z0-9_:-]{1,79}$'),
  constraint profile_memories_category_valid check (
    category in (
      'education',
      'schedule_preference',
      'planning_preference',
      'learning_preference',
      'interest',
      'personal_goal',
      'financial_preference',
      'availability',
      'personal_context'
    )
  ),
  constraint profile_memories_value_length check (char_length(value) between 1 and 240),
  constraint profile_memories_confidence_range check (confidence >= 0 and confidence <= 1),
  constraint profile_memories_status_valid check (status in ('active', 'superseded')),
  constraint profile_memories_user_key_unique unique (user_id, memory_key)
);

create index if not exists profile_memories_user_status_idx
  on public.profile_memories(user_id, status, updated_at desc);

drop trigger if exists set_profile_memories_updated_at on public.profile_memories;
create trigger set_profile_memories_updated_at
before update on public.profile_memories
for each row
execute function public.set_updated_at();

alter table public.profile_memories enable row level security;

drop policy if exists "Users can manage own profile memories" on public.profile_memories;
create policy "Users can manage own profile memories"
on public.profile_memories
for all
to authenticated
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

comment on table public.profile_memories is
  'Validated durable facts explicitly stated by a user and learned silently by the agent.';
