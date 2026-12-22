begin;

-- Apply after 202612220001. Keep a recovery copy even when About me was
-- deliberately edited or cleared, so dropping columns never loses history.
create table if not exists public.profile_context_archive (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  legacy_context jsonb not null,
  archived_at timestamptz not null default now()
);
alter table public.profile_context_archive enable row level security;
revoke all on public.profile_context_archive from public, anon, authenticated;
grant select on public.profile_context_archive to authenticated;
drop policy if exists "Read own archived profile context" on public.profile_context_archive;
create policy "Read own archived profile context"
  on public.profile_context_archive for select to authenticated
  using (auth.uid() = user_id);

-- to_jsonb avoids referencing missing columns on a repeated migration run.
insert into public.profile_context_archive (user_id, legacy_context)
select p.id, jsonb_strip_nulls(jsonb_build_object(
  'university_name', to_jsonb(p)->'university_name',
  'programme', to_jsonb(p)->'programme',
  'country', to_jsonb(p)->'country',
  'state_region', to_jsonb(p)->'state_region',
  'city', to_jsonb(p)->'city',
  'occupation', to_jsonb(p)->'occupation',
  'age', to_jsonb(p)->'age'
))
from public.profiles p
on conflict (user_id) do nothing;

update public.profiles p
set about_me = concat_ws(E'\n',
  case when a.legacy_context ? 'university_name' then 'University: ' || (a.legacy_context->>'university_name') end,
  case when a.legacy_context ? 'programme' then 'Programme: ' || (a.legacy_context->>'programme') end,
  case when a.legacy_context ? 'occupation' then 'Occupation: ' || (a.legacy_context->>'occupation') end,
  case when a.legacy_context ? 'age' then 'Age: ' || (a.legacy_context->>'age') end,
  case when a.legacy_context ? 'country' then 'Country: ' || (a.legacy_context->>'country') end,
  case when a.legacy_context ? 'state_region' then 'State or region: ' || (a.legacy_context->>'state_region') end,
  case when a.legacy_context ? 'city' then 'City: ' || (a.legacy_context->>'city') end
)
from public.profile_context_archive a
where p.id = a.user_id and p.about_me is null;

-- No CASCADE: an unexpected database dependency must abort the transaction,
-- rather than silently removing a function, policy, or view.
alter table public.profiles
  drop column if exists university_name,
  drop column if exists programme,
  drop column if exists country,
  drop column if exists state_region,
  drop column if exists city,
  drop column if exists occupation,
  drop column if exists age;

commit;
