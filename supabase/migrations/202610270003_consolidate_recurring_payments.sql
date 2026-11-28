-- A recurring payment is already represented by recurring_plans plus its
-- generated plan_occurrences. This migration removes the duplicate Finance
-- Coach commitment table and preserves any existing commitment as a monthly
-- payment plan that can be reminded about and marked paid.

do $$
begin
if to_regclass('public.fixed_financial_commitments') is not null then
insert into public.recurring_plans (
  user_id,
  title,
  description,
  plan_type,
  amount,
  currency,
  frequency,
  interval_count,
  starts_at,
  duration_minutes,
  all_day,
  ends_at,
  due_day,
  timezone,
  reminder_offsets,
  calendar_sync_enabled,
  status
)
select
  commitment.user_id,
  commitment.title,
  'Migrated from the previous Finance Coach payment list.',
  'payment',
  commitment.amount,
  commitment.currency,
  'monthly',
  1,
  ((date_trunc('day', now() at time zone 'Asia/Kuala_Lumpur') + time '09:00') at time zone 'Asia/Kuala_Lumpur'),
  60,
  false,
  null,
  commitment.due_day,
  'Asia/Kuala_Lumpur',
  array[1440, 60],
  true,
  case when commitment.status = 'active' then 'active' else 'cancelled' end
from public.fixed_financial_commitments as commitment;
end if;
end $$;

drop table if exists public.fixed_financial_commitments;

-- An occurrence can produce at most one actual expense. The unique index and
-- RPC below make marking a recurring payment paid safe even if a request is
-- retried by the client.
create unique index if not exists financial_transactions_plan_occurrence_unique
  on public.financial_transactions(plan_occurrence_id)
  where plan_occurrence_id is not null;

create or replace function public.mark_recurring_payment_paid(
  p_occurrence_id uuid,
  p_amount numeric default null
)
returns public.plan_occurrences
language plpgsql
security invoker
set search_path = public
as $$
declare
  occurrence public.plan_occurrences;
  payment_plan public.recurring_plans;
  paid_amount numeric(12, 2);
  updated_occurrence public.plan_occurrences;
begin
  select * into occurrence
  from public.plan_occurrences
  where id = p_occurrence_id and user_id = auth.uid()
  for update;

  if not found then
    raise exception 'Recurring occurrence was not found.';
  end if;

  select * into payment_plan
  from public.recurring_plans
  where id = occurrence.plan_id and user_id = auth.uid()
  for update;

  if not found or payment_plan.plan_type <> 'payment' then
    raise exception 'Only a recurring payment can be marked paid.';
  end if;

  if occurrence.status = 'paid' then
    raise exception 'This recurring payment was already marked paid.';
  end if;

  paid_amount := coalesce(p_amount, occurrence.amount_override, payment_plan.amount);
  if paid_amount is null or paid_amount <= 0 then
    raise exception 'A positive payment amount is required.';
  end if;

  update public.plan_occurrences
  set status = 'paid',
      amount_override = coalesce(p_amount, amount_override),
      completed_at = now(),
      calendar_sync_status = 'pending_delete'
  where id = occurrence.id
  returning * into updated_occurrence;

  insert into public.financial_transactions (
    user_id,
    plan_occurrence_id,
    transaction_type,
    title,
    amount,
    currency,
    category,
    occurred_at,
    notes
  ) values (
    auth.uid(),
    updated_occurrence.id,
    'expense',
    payment_plan.title,
    paid_amount,
    payment_plan.currency,
    'Bills',
    now(),
    'Recorded when this recurring payment was marked paid.'
  );

  return updated_occurrence;
end;
$$;
