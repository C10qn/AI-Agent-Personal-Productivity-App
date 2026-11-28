-- Imported device-calendar events are intentionally separate from app-managed
-- one-time items. The app may read them for an agenda, but users must promote
-- an event before they can edit it in this product.
create table if not exists public.calendar_imported_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  external_event_id text not null,
  calendar_name text not null,
  title text not null,
  starts_at timestamptz not null,
  ends_at timestamptz,
  all_day boolean not null default false,
  location text,
  notes text,
  source text not null default 'device_calendar',
  last_synced_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint calendar_imported_events_title_length check (char_length(title) between 1 and 120),
  constraint calendar_imported_events_source_valid check (source = 'device_calendar'),
  constraint calendar_imported_events_dates_valid check (ends_at is null or ends_at >= starts_at),
  unique (user_id, calendar_name, external_event_id)
);

create index if not exists calendar_imported_events_user_starts_at_idx
  on public.calendar_imported_events(user_id, starts_at);

drop trigger if exists set_calendar_imported_events_updated_at on public.calendar_imported_events;
create trigger set_calendar_imported_events_updated_at
before update on public.calendar_imported_events
for each row
execute function public.set_updated_at();

alter table public.calendar_imported_events enable row level security;

create policy "Users can manage own imported calendar events"
on public.calendar_imported_events
for all
to authenticated
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

-- These fields store the result of a device-calendar write. A phone performs
-- the actual write after permission is granted; the backend never impersonates
-- a device calendar provider.
alter table public.one_time_items
  add column if not exists device_calendar_event_id text,
  add column if not exists calendar_sync_status text not null default 'pending',
  add column if not exists calendar_sync_error text,
  add column if not exists last_calendar_synced_at timestamptz;

alter table public.one_time_items
  drop constraint if exists one_time_items_calendar_sync_status_valid;
alter table public.one_time_items
  add constraint one_time_items_calendar_sync_status_valid
  check (calendar_sync_status in ('pending', 'synced', 'failed', 'not_requested'));

update public.one_time_items
set calendar_sync_status = case when calendar_sync_enabled then 'pending' else 'not_requested' end
where calendar_sync_status is null;
