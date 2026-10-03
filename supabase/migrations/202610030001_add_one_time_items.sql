create table if not exists public.one_time_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  item_type text not null,
  scheduled_at timestamptz not null,
  notes text,
  reminder_offsets integer[] not null default '{0}',
  status text not null default 'scheduled',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint one_time_items_title_length check (char_length(title) between 1 and 120),
  constraint one_time_items_type_valid check (item_type in ('task', 'appointment', 'payment')),
  constraint one_time_items_status_valid check (status in ('scheduled', 'completed', 'cancelled'))
);

create index if not exists one_time_items_user_scheduled_at_idx
  on public.one_time_items(user_id, scheduled_at);

drop trigger if exists set_one_time_items_updated_at on public.one_time_items;
create trigger set_one_time_items_updated_at
before update on public.one_time_items
for each row
execute function public.set_updated_at();

alter table public.one_time_items enable row level security;

create policy "Users can manage own one-time items"
on public.one_time_items
for all
to authenticated
using (auth.uid() = user_id)
with check (auth.uid() = user_id);
