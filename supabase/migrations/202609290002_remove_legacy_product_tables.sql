-- The agent-first product replaces old goals, direct schedule items, stored
-- chat history, and the old expenses table.

create table if not exists public.financial_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  plan_occurrence_id uuid references public.plan_occurrences(id) on delete set null,
  transaction_type text not null,
  title text not null,
  amount numeric(12, 2) not null,
  currency char(3) not null default 'MYR',
  category text,
  occurred_at timestamptz not null,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint financial_transactions_type_valid check (
    transaction_type in ('expense', 'income')
  ),
  constraint financial_transactions_title_length check (
    char_length(title) between 1 and 120
  ),
  constraint financial_transactions_amount_positive check (amount > 0)
);

create index if not exists financial_transactions_user_id_occurred_at_idx
  on public.financial_transactions(user_id, occurred_at desc);

drop trigger if exists set_financial_transactions_updated_at on public.financial_transactions;
create trigger set_financial_transactions_updated_at
before update on public.financial_transactions
for each row
execute function public.set_updated_at();

alter table public.financial_transactions enable row level security;

create policy "Users can manage own financial transactions"
on public.financial_transactions
for all
to authenticated
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

drop table if exists public.schedule_items;
drop table if exists public.goals;
drop table if exists public.chat_messages;
drop table if exists public.expenses;
