alter table public.profiles
  add column if not exists monthly_salary numeric(14, 2);

alter table public.profiles
  drop constraint if exists profiles_monthly_salary_positive;

alter table public.profiles
  add constraint profiles_monthly_salary_positive
  check (monthly_salary is null or monthly_salary > 0);

comment on column public.profiles.monthly_salary is
  'Optional MYR salary used as a virtual opening-income baseline for each monthly finance summary.';
