-- Explicit, user-editable context for personalised answers and local search.
-- Exact device coordinates are intentionally not stored here.
alter table public.profiles
  add column if not exists country text,
  add column if not exists state_region text,
  add column if not exists city text,
  add column if not exists occupation text,
  add column if not exists age smallint check (age between 13 and 120);

comment on column public.profiles.city is
  'Optional city used only as the default location for local searches.';
