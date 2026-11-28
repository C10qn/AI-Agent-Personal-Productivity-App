-- Recurring plans own the recurrence rule; individual occurrences own their
-- device-calendar sync state. This lets a paused plan retain its history while
-- the mobile client removes only the future events it previously created.
alter table public.plan_occurrences
  add column if not exists calendar_sync_status text not null default 'pending',
  add column if not exists calendar_sync_error text,
  add column if not exists last_calendar_synced_at timestamptz;

alter table public.plan_occurrences
  drop constraint if exists plan_occurrences_calendar_sync_status_valid;
alter table public.plan_occurrences
  add constraint plan_occurrences_calendar_sync_status_valid
  check (calendar_sync_status in ('pending', 'synced', 'failed', 'pending_delete', 'deleted', 'not_requested'));

update public.plan_occurrences
set calendar_sync_status = 'not_requested'
where calendar_sync_status is null;

create index if not exists plan_occurrences_calendar_sync_idx
  on public.plan_occurrences(user_id, effective_for, calendar_sync_status);
