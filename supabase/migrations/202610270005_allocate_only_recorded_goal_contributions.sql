-- A goal's initial progress can represent savings that existed before the
-- user began recording transactions in the app. Only explicit Add money
-- contributions reserve the recorded cash balance.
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
  current_goal public.savings_goals;
  recorded_balance numeric;
  allocated_total numeric;
begin
  if p_amount is null or p_amount <= 0 then
    raise exception 'Contribution amount must be positive';
  end if;

  select * into current_goal
  from public.savings_goals
  where id = p_goal_id and user_id = auth.uid() and status = 'active'
  for update;

  if not found then
    raise exception 'Active savings goal not found';
  end if;

  -- Serialise allocations for the same user and currency.
  perform pg_advisory_xact_lock(hashtext(auth.uid()::text || ':' || current_goal.currency));

  if current_goal.saved_amount + p_amount > current_goal.target_amount then
    raise exception 'Contribution exceeds the remaining goal amount';
  end if;

  select coalesce(sum(case when transaction_type = 'income' then amount else -amount end), 0)
  into recorded_balance
  from public.financial_transactions
  where user_id = auth.uid() and currency = current_goal.currency;

  select coalesce(sum(amount), 0)
  into allocated_total
  from public.savings_goal_contributions
  where user_id = auth.uid() and currency = current_goal.currency;

  if p_amount > recorded_balance - allocated_total then
    raise exception 'Contribution exceeds money available to allocate';
  end if;

  update public.savings_goals
  set
    saved_amount = saved_amount + p_amount,
    status = case when saved_amount + p_amount >= target_amount then 'completed' else status end
  where id = p_goal_id and user_id = auth.uid()
  returning * into updated_goal;

  insert into public.savings_goal_contributions (
    user_id, goal_id, amount, currency, note, contributed_at
  ) values (
    auth.uid(), updated_goal.id, p_amount, updated_goal.currency, p_note, p_contributed_at
  );

  return updated_goal;
end;
$$;
