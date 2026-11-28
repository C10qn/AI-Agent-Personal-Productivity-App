alter table public.profiles
  add column if not exists preferred_currency text not null default 'MYR',
  add column if not exists income_payday smallint not null default 1,
  add column if not exists monthly_spending_target numeric(14, 2);

alter table public.profiles
  drop constraint if exists profiles_preferred_currency_format,
  add constraint profiles_preferred_currency_format
    check (preferred_currency ~ '^[A-Z]{3}$'),
  drop constraint if exists profiles_income_payday_range,
  add constraint profiles_income_payday_range
    check (income_payday between 1 and 31),
  drop constraint if exists profiles_monthly_spending_target_positive,
  add constraint profiles_monthly_spending_target_positive
    check (monthly_spending_target is null or monthly_spending_target > 0);

comment on column public.profiles.monthly_salary is
  'Optional recurring income amount posted to the transaction ledger on the configured monthly payday.';
comment on column public.profiles.preferred_currency is
  'The ISO 4217 currency used for new finance entries and summary prioritisation.';
comment on column public.profiles.income_payday is
  'Day of month on which the profile salary becomes recorded income; 29-31 fall on the month end when necessary.';
comment on column public.profiles.monthly_spending_target is
  'Optional preferred-currency spending limit for the current calendar month.';
