-- This migration has not been applied to Supabase yet. It defines the
-- agent-first recurring-plans model that replaces the earlier draft.

create table if not exists public.recurring_plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  description text,
  plan_type text not null,
  amount numeric(12, 2),
  currency char(3),
  frequency text not null,
  interval_count integer not null default 1,
  starts_at timestamptz not null,
  ends_at timestamptz,
  timezone text not null default 'Asia/Kuala_Lumpur',
  reminder_offsets integer[] not null default '{7,1}',
  calendar_sync_enabled boolean not null default false,
  status text not null default 'active',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint recurring_plans_title_length check (char_length(title) between 1 and 120),
  constraint recurring_plans_type_valid check (plan_type in ('payment', 'activity', 'agent_task')),
  constraint recurring_plans_frequency_valid check (
    frequency in ('daily', 'weekly', 'monthly', 'yearly', 'custom')
  ),
  constraint recurring_plans_interval_positive check (interval_count > 0),
  constraint recurring_plans_amount_positive check (amount is null or amount > 0),
  constraint recurring_plans_date_range check (ends_at is null or ends_at >= starts_at),
  constraint recurring_plans_status_valid check (status in ('active', 'paused', 'completed', 'cancelled')),
  constraint recurring_plans_payment_requires_amount check (
    plan_type <> 'payment' or (amount is not null and currency is not null)
  )
);

create table if not exists public.plan_occurrences (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references public.recurring_plans(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  scheduled_for timestamptz not null,
  effective_for timestamptz not null,
  amount_override numeric(12, 2),
  status text not null default 'scheduled',
  completed_at timestamptz,
  calendar_event_id text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint plan_occurrences_amount_positive check (amount_override is null or amount_override > 0),
  constraint plan_occurrences_status_valid check (
    status in ('scheduled', 'due', 'completed', 'paid', 'deferred', 'skipped', 'cancelled')
  ),
  constraint plan_occurrences_unique_schedule unique (plan_id, scheduled_for)
);

-- Extra configuration exists only when a recurring plan is an AI-run task.
-- The schedule remains owned by recurring_plans and plan_occurrences.
create table if not exists public.agent_task_settings (
  plan_id uuid primary key references public.recurring_plans(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  task_kind text not null,
  query text not null,
  source_domains text[] not null default '{}',
  maximum_items integer not null default 5,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint agent_task_settings_kind_valid check (task_kind in ('news_briefing')),
  constraint agent_task_settings_item_limit check (maximum_items between 1 and 10)
);

-- Outputs are facts created by the agent. A news briefing is one output from
-- one scheduled occurrence, not a separate user-facing module.
create table if not exists public.agent_outputs (
  id uuid primary key default gen_random_uuid(),
  occurrence_id uuid not null references public.plan_occurrences(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  output_kind text not null,
  title text not null,
  summary text not null,
  items jsonb not null,
  created_at timestamptz not null default now(),
  constraint agent_outputs_kind_valid check (output_kind in ('news_briefing')),
  constraint agent_outputs_items_array check (jsonb_typeof(items) = 'array'),
  constraint agent_outputs_one_per_occurrence unique (occurrence_id)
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
    entity_type in ('expense', 'schedule_item', 'goal', 'profile', 'recurring_plan', 'plan_occurrence', 'agent_task_setting')
  );

create index if not exists recurring_plans_user_id_status_idx
  on public.recurring_plans(user_id, status);

create index if not exists plan_occurrences_user_id_effective_for_idx
  on public.plan_occurrences(user_id, effective_for);

create index if not exists plan_occurrences_plan_id_idx
  on public.plan_occurrences(plan_id);

create index if not exists agent_outputs_user_id_created_at_idx
  on public.agent_outputs(user_id, created_at desc);

drop trigger if exists set_recurring_plans_updated_at on public.recurring_plans;
create trigger set_recurring_plans_updated_at
before update on public.recurring_plans
for each row
execute function public.set_updated_at();

drop trigger if exists set_plan_occurrences_updated_at on public.plan_occurrences;
create trigger set_plan_occurrences_updated_at
before update on public.plan_occurrences
for each row
execute function public.set_updated_at();

drop trigger if exists set_agent_task_settings_updated_at on public.agent_task_settings;
create trigger set_agent_task_settings_updated_at
before update on public.agent_task_settings
for each row
execute function public.set_updated_at();

alter table public.recurring_plans enable row level security;
alter table public.plan_occurrences enable row level security;
alter table public.agent_task_settings enable row level security;
alter table public.agent_outputs enable row level security;

create policy "Users can manage own recurring plans"
on public.recurring_plans
for all
to authenticated
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

create policy "Users can manage own plan occurrences"
on public.plan_occurrences
for all
to authenticated
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

create policy "Users can manage own agent task settings"
on public.agent_task_settings
for all
to authenticated
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

create policy "Users can view own agent outputs"
on public.agent_outputs
for select
to authenticated
using (auth.uid() = user_id);
