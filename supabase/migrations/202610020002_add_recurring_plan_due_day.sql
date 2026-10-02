alter table public.recurring_plans
  add column if not exists due_day smallint;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'recurring_plans_due_day_valid'
  ) then
    alter table public.recurring_plans
      add constraint recurring_plans_due_day_valid check (due_day is null or due_day between 1 and 31);
  end if;
end $$;
