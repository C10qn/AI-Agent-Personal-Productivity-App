-- Student finance module: an optional current balance and flexible savings goals.
-- Transactions remain in financial_transactions and are not changed by this migration.

create table if not exists public.financial_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  available_balance numeric(12, 2) not null,
  currency char(3) not null default 'MYR',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint financial_profiles_currency_length check (char_length(currency) = 3)
);

create table if not exists public.savings_goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  target_amount numeric(12, 2) not null,
  saved_amount numeric(12, 2) not null default 0,
  currency char(3) not null default 'MYR',
  monthly_contribution numeric(12, 2),
  target_date date,
  description text,
  reference_url text,
  status text not null default 'active',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint savings_goals_title_length check (char_length(title) between 1 and 120),
  constraint savings_goals_target_amount_positive check (target_amount > 0),
  constraint savings_goals_saved_amount_non_negative check (saved_amount >= 0),
  constraint savings_goals_monthly_contribution_positive check (
    monthly_contribution is null or monthly_contribution > 0
  ),
  constraint savings_goals_status_valid check (status in ('active', 'completed', 'archived')),
  constraint savings_goals_currency_length check (char_length(currency) = 3)
);

create index if not exists savings_goals_user_id_status_idx
  on public.savings_goals(user_id, status, created_at desc);

drop trigger if exists set_financial_profiles_updated_at on public.financial_profiles;
create trigger set_financial_profiles_updated_at
before update on public.financial_profiles
for each row
execute function public.set_updated_at();

drop trigger if exists set_savings_goals_updated_at on public.savings_goals;
create trigger set_savings_goals_updated_at
before update on public.savings_goals
for each row
execute function public.set_updated_at();

alter table public.financial_profiles enable row level security;
alter table public.savings_goals enable row level security;

create policy "Users can manage own financial profile"
on public.financial_profiles
for all
to authenticated
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

create policy "Users can manage own savings goals"
on public.savings_goals
for all
to authenticated
using (auth.uid() = user_id)
with check (auth.uid() = user_id);
