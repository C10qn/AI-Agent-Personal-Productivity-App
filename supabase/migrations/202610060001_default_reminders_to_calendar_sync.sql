-- Calendar integration is added in the mobile build. Until then, retain the
-- user's default intent so short-term reminders can be queued for syncing.
alter table public.one_time_items
  add column if not exists calendar_sync_enabled boolean not null default true;

update public.one_time_items
set calendar_sync_enabled = true
where calendar_sync_enabled is null;
