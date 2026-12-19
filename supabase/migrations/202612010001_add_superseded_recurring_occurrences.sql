-- Generated occurrences replaced by an edited recurrence rule need a distinct
-- lifecycle state. "cancelled" is reserved for an explicit user cancellation.
alter table public.plan_occurrences
  drop constraint if exists plan_occurrences_status_valid;

alter table public.plan_occurrences
  add constraint plan_occurrences_status_valid check (
    status in ('scheduled', 'due', 'completed', 'paid', 'deferred', 'skipped', 'cancelled', 'superseded')
  );

-- Restore only rows superseded by a recurrence-rule edit. Explicitly
-- cancelled, completed, and paid occurrences remain historical decisions.
create or replace function public.restore_superseded_recurring_occurrences(
  p_plan_id uuid,
  p_scheduled_for timestamptz[]
)
returns setof public.plan_occurrences
language sql
security invoker
set search_path = public
as $$
  update public.plan_occurrences
  set
    status = 'scheduled',
    effective_for = scheduled_for,
    calendar_sync_status = 'pending',
    calendar_sync_error = null
  where plan_id = p_plan_id
    and user_id = auth.uid()
    and status = 'superseded'
    and scheduled_for = any(p_scheduled_for)
  returning *;
$$;

grant execute on function public.restore_superseded_recurring_occurrences(uuid, timestamptz[]) to authenticated;
