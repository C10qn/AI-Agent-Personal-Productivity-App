-- Keep the original personal-context migration forward-compatible while
-- simplifying the product language from a broad locality to a city.
do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'profiles' and column_name = 'locality'
  ) and not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'profiles' and column_name = 'city'
  ) then
    alter table public.profiles rename column locality to city;
  end if;
end $$;

comment on column public.profiles.city is
  'Optional city used only as the default location for local searches.';
