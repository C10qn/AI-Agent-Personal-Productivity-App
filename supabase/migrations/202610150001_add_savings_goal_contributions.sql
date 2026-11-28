-- A contribution is an immutable record of money intentionally set aside.
-- It is distinct from an expense: the user's money has moved toward a goal,
-- not left their overall finances.

create table if not exists public.savings_goal_contributions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  goal_id uuid not null references public.savings_goals(id) on delete cascade,
  amount numeric(12, 2) not null,
  currency char(3) not null,
  note text,
  contributed_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  constraint savings_goal_contributions_amount_positive check (amount > 0),
  constraint savings_goal_contributions_note_length check (note is null or char_length(note) <= 500),
  constraint savings_goal_contributions_currency_length check (char_length(currency) = 3)
);

create index if not exists savings_goal_contributions_goal_id_contributed_at_idx
  on public.savings_goal_contributions(goal_id, contributed_at desc);

alter table public.savings_goal_contributions enable row level security;

create policy "Users can manage own savings goal contributions"
on public.savings_goal_contributions
for all
to authenticated
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

-- The update and insert are deliberately one database operation. This avoids
-- lost updates when the user taps "Add money now" more than once quickly.
create or replace function public.record_savings_goal_contribution(
  p_goal_id uuid,
  p_amount numeric,
  p_note text default null,
  p_contributed_at timestamptz default now()
)
returns public.savings_goals
language plpgsql
security invoker
set search_path = public
as $$
declare
  updated_goal public.savings_goals;
begin
  if p_amount is null or p_amount <= 0 then
    raise exception 'Contribution amount must be positive';
  end if;

  update public.savings_goals
  set
    saved_amount = saved_amount + p_amount,
    status = case when saved_amount + p_amount >= target_amount then 'completed' else status end
  where id = p_goal_id
    and user_id = auth.uid()
    and status = 'active'
  returning * into updated_goal;

  if not found then
    raise exception 'Active savings goal not found';
  end if;

  insert into public.savings_goal_contributions (
    user_id, goal_id, amount, currency, note, contributed_at
  ) values (
    auth.uid(), updated_goal.id, p_amount, updated_goal.currency, p_note, p_contributed_at
  );

  return updated_goal;
end;
$$;
