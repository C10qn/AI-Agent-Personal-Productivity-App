create table if not exists public.recurring_commitments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  description text,
  commitment_type text not null,
  amount numeric(12, 2),
  currency char(3),
  frequency text not null,
  interval_count integer not null default 1,
  start_date date not null,
  end_date date,
  due_time time,
  timezone text not null default 'Asia/Kuala_Lumpur',
  reminder_offsets integer[] not null default '{7,1}',
  calendar_sync_enabled boolean not null default false,
  status text not null default 'active',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint recurring_commitments_title_length check (char_length(title) between 1 and 120),
  constraint recurring_commitments_type_valid check (
    commitment_type in ('payment', 'appointment', 'subscription', 'routine', 'deadline', 'other')
  ),
  constraint recurring_commitments_frequency_valid check (
    frequency in ('daily', 'weekly', 'monthly', 'yearly', 'custom')
  ),
  constraint recurring_commitments_interval_positive check (interval_count > 0),
  constraint recurring_commitments_amount_positive check (amount is null or amount > 0),
  constraint recurring_commitments_date_range check (end_date is null or end_date >= start_date),
  constraint recurring_commitments_status_valid check (status in ('active', 'paused', 'completed', 'cancelled'))
);

create table if not exists public.commitment_occurrences (
  id uuid primary key default gen_random_uuid(),
  commitment_id uuid not null references public.recurring_commitments(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  original_due_at timestamptz not null,
  effective_due_at timestamptz not null,
  amount numeric(12, 2),
  status text not null default 'scheduled',
  settled_at timestamptz,
  calendar_event_id text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint commitment_occurrences_amount_positive check (amount is null or amount > 0),
  constraint commitment_occurrences_status_valid check (
    status in ('scheduled', 'due', 'paid', 'completed', 'deferred', 'skipped', 'cancelled')
  ),
  constraint commitment_occurrences_unique_original_due unique (commitment_id, original_due_at)
);

create table if not exists public.agent_tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  task_type text not null,
  query text not null,
  frequency text not null,
  scheduled_time time not null,
  timezone text not null default 'Asia/Kuala_Lumpur',
  is_enabled boolean not null default true,
  last_run_at timestamptz,
  next_run_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint agent_tasks_title_length check (char_length(title) between 1 and 120),
  constraint agent_tasks_type_valid check (task_type in ('news_briefing')),
  constraint agent_tasks_frequency_valid check (frequency in ('daily', 'weekly'))
);

create table if not exists public.news_briefings (
  id uuid primary key default gen_random_uuid(),
  agent_task_id uuid not null references public.agent_tasks(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  summary text not null,
  items jsonb not null,
  generated_at timestamptz not null default now(),
  constraint news_briefings_items_array check (jsonb_typeof(items) = 'array')
);

alter table public.ai_action_proposals
  drop constraint if exists ai_action_proposals_action_type_valid;

alter table public.ai_action_proposals
  add constraint ai_action_proposals_action_type_valid check (
    action_type in ('create', 'update', 'delete', 'defer', 'mark_paid', 'sync_calendar')
  );

alter table public.ai_action_proposals
  drop constraint if exists ai_action_proposals_entity_type_valid;

alter table public.ai_action_proposals
  add constraint ai_action_proposals_entity_type_valid check (
    entity_type in ('expense', 'schedule_item', 'goal', 'profile', 'recurring_commitment', 'commitment_occurrence', 'agent_task')
  );

create index if not exists recurring_commitments_user_id_status_idx
  on public.recurring_commitments(user_id, status);

create index if not exists commitment_occurrences_user_id_effective_due_at_idx
  on public.commitment_occurrences(user_id, effective_due_at);

create index if not exists commitment_occurrences_commitment_id_idx
  on public.commitment_occurrences(commitment_id);

create index if not exists agent_tasks_user_id_next_run_at_idx
  on public.agent_tasks(user_id, next_run_at)
  where is_enabled;

create index if not exists news_briefings_user_id_generated_at_idx
  on public.news_briefings(user_id, generated_at desc);

drop trigger if exists set_recurring_commitments_updated_at on public.recurring_commitments;
create trigger set_recurring_commitments_updated_at
before update on public.recurring_commitments
for each row
execute function public.set_updated_at();

drop trigger if exists set_commitment_occurrences_updated_at on public.commitment_occurrences;
create trigger set_commitment_occurrences_updated_at
before update on public.commitment_occurrences
for each row
execute function public.set_updated_at();

drop trigger if exists set_agent_tasks_updated_at on public.agent_tasks;
create trigger set_agent_tasks_updated_at
before update on public.agent_tasks
for each row
execute function public.set_updated_at();

alter table public.recurring_commitments enable row level security;
alter table public.commitment_occurrences enable row level security;
alter table public.agent_tasks enable row level security;
alter table public.news_briefings enable row level security;

create policy "Users can manage own recurring commitments"
on public.recurring_commitments
for all
to authenticated
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

create policy "Users can manage own commitment occurrences"
on public.commitment_occurrences
for all
to authenticated
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

create policy "Users can manage own agent tasks"
on public.agent_tasks
for all
to authenticated
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

create policy "Users can view own news briefings"
on public.news_briefings
for select
to authenticated
using (auth.uid() = user_id);
