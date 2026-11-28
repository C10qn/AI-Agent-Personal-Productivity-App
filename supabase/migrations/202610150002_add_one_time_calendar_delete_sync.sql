-- A completed or cancelled app event must be removed from the device calendar
-- without deleting its history from our product database.
alter table public.one_time_items
  drop constraint if exists one_time_items_calendar_sync_status_valid;

alter table public.one_time_items
  add constraint one_time_items_calendar_sync_status_valid
  check (calendar_sync_status in ('pending', 'synced', 'failed', 'pending_delete', 'deleted', 'not_requested'));
