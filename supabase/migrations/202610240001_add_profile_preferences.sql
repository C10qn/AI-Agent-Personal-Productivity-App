-- User-editable profile context for planning and the AI assistant. Malaysia
-- locale, timezone, currency, and the Monday week start remain application defaults.
alter table public.profiles
  add column if not exists university_name text,
  add column if not exists programme text,
  add column if not exists usual_wake_time time,
  add column if not exists usual_sleep_time time,
  add column if not exists default_task_duration_minutes integer not null default 60,
  add column if not exists default_reminder_minutes integer not null default 60,
  add column if not exists response_style text not null default 'concise',
  add column if not exists proactive_suggestions_enabled boolean not null default true,
  add column if not exists show_action_trace boolean not null default true,
  add column if not exists calendar_sync_enabled boolean not null default true;

alter table public.profiles
  drop constraint if exists profiles_default_task_duration_range,
  add constraint profiles_default_task_duration_range
    check (default_task_duration_minutes between 5 and 480),
  drop constraint if exists profiles_default_reminder_range,
  add constraint profiles_default_reminder_range
    check (default_reminder_minutes between 0 and 10080),
  drop constraint if exists profiles_response_style_valid,
  add constraint profiles_response_style_valid
    check (response_style in ('concise', 'detailed'));
