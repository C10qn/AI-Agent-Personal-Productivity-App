-- Optional planning inputs for the Finance Coach. These are projections only;
-- financial_transactions and savings_goal_contributions remain the source of truth.
create table if not exists public.finance_coach_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  expected_monthly_income numeric(12, 2),
  currency char(3) not null default 'MYR',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint finance_coach_income_positive check (expected_monthly_income is null or expected_monthly_income > 0),
  constraint finance_coach_currency_length check (char_length(currency) = 3)
);

create table if not exists public.fixed_financial_commitments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  amount numeric(12, 2) not null,
  currency char(3) not null default 'MYR',
  due_day smallint,
  status text not null default 'active',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint fixed_financial_commitments_title_length check (char_length(title) between 1 and 120),
  constraint fixed_financial_commitments_amount_positive check (amount > 0),
  constraint fixed_financial_commitments_due_day_valid check (due_day is null or due_day between 1 and 31),
  constraint fixed_financial_commitments_status_valid check (status in ('active', 'archived')),
  constraint fixed_financial_commitments_currency_length check (char_length(currency) = 3)
);

create index if not exists fixed_financial_commitments_user_status_idx
  on public.fixed_financial_commitments(user_id, status, created_at desc);

drop trigger if exists set_finance_coach_settings_updated_at on public.finance_coach_settings;
create trigger set_finance_coach_settings_updated_at
before update on public.finance_coach_settings
for each row execute function public.set_updated_at();

drop trigger if exists set_fixed_financial_commitments_updated_at on public.fixed_financial_commitments;
create trigger set_fixed_financial_commitments_updated_at
before update on public.fixed_financial_commitments
for each row execute function public.set_updated_at();

alter table public.finance_coach_settings enable row level security;
alter table public.fixed_financial_commitments enable row level security;

create policy "Users can manage own finance coach settings"
on public.finance_coach_settings for all to authenticated
using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "Users can manage own fixed financial commitments"
on public.fixed_financial_commitments for all to authenticated
using (auth.uid() = user_id) with check (auth.uid() = user_id);
