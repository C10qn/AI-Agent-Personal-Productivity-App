-- Time ranges let availability checks detect overlaps instead of treating each
-- activity as an instantaneous point. Existing records receive a conservative
-- one-hour duration, matching the default profile preference.
alter table public.one_time_items
  add column if not exists duration_minutes integer not null default 60;

alter table public.one_time_items
  drop constraint if exists one_time_items_duration_range;
alter table public.one_time_items
  add constraint one_time_items_duration_range
  check (duration_minutes between 5 and 480);

alter table public.recurring_plans
  add column if not exists duration_minutes integer not null default 60;

alter table public.recurring_plans
  drop constraint if exists recurring_plans_duration_range;
alter table public.recurring_plans
  add constraint recurring_plans_duration_range
  check (duration_minutes between 5 and 480);

create index if not exists plan_occurrences_user_effective_for_idx
  on public.plan_occurrences(user_id, effective_for);
