-- An all-day activity occupies its whole local calendar day. The duration is
-- retained as 1,440 minutes so availability and phone-calendar sync use the
-- same time-range model as timed activities.
alter table public.one_time_items
  add column if not exists all_day boolean not null default false;

alter table public.recurring_plans
  add column if not exists all_day boolean not null default false;

alter table public.one_time_items
  drop constraint if exists one_time_items_duration_range;
alter table public.one_time_items
  add constraint one_time_items_duration_range
  check (duration_minutes between 5 and 1440);

alter table public.recurring_plans
  drop constraint if exists recurring_plans_duration_range;
alter table public.recurring_plans
  add constraint recurring_plans_duration_range
  check (duration_minutes between 5 and 1440);
