-- A pending action holds only short-lived conversational draft state. It is
-- separate from completed schedule, recurring, and finance records, which
-- remain the application's source of truth.
create table if not exists public.agent_pending_actions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  action_kind text not null,
  payload jsonb not null,
  status text not null default 'pending',
  expires_at timestamptz not null default (now() + interval '2 days'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  completed_at timestamptz,
  constraint agent_pending_actions_kind_valid check (
    action_kind in ('schedule_item', 'recurring_plan', 'financial_transaction', 'savings_goal', 'web_search')
  ),
  constraint agent_pending_actions_status_valid check (
    status in ('pending', 'completed', 'cancelled', 'expired')
  ),
  constraint agent_pending_actions_payload_object check (jsonb_typeof(payload) = 'object')
);

create index if not exists agent_pending_actions_user_status_idx
  on public.agent_pending_actions(user_id, status, expires_at desc);

drop trigger if exists set_agent_pending_actions_updated_at on public.agent_pending_actions;
create trigger set_agent_pending_actions_updated_at
before update on public.agent_pending_actions
for each row execute function public.set_updated_at();

alter table public.agent_pending_actions enable row level security;

create policy "Users can manage own pending agent actions"
on public.agent_pending_actions
for all
to authenticated
using (auth.uid() = user_id)
with check (auth.uid() = user_id);
