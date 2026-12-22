alter table public.profiles
  add column if not exists about_me text
  check (char_length(about_me) <= 4000);

-- Preserve existing personal context as editable prose, including blank
-- profiles. NULL denotes a profile that has not adopted the new field yet;
-- an empty string is an intentional clear and must not restore old values.
update public.profiles
set about_me = concat_ws(E'\n',
  case when university_name is not null then 'University: ' || university_name end,
  case when programme is not null then 'Programme: ' || programme end,
  case when occupation is not null then 'Occupation: ' || occupation end,
  case when age is not null then 'Age: ' || age::text end,
  case when country is not null then 'Country: ' || country end,
  case when state_region is not null then 'State or region: ' || state_region end,
  case when city is not null then 'City: ' || city end
)
where about_me is null;
