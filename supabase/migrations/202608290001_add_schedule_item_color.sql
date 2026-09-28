alter table public.schedule_items
  add column if not exists color text not null default '#2D6A8A';

alter table public.schedule_items
  drop constraint if exists schedule_items_color_hex_format;

alter table public.schedule_items
  add constraint schedule_items_color_hex_format
  check (color ~ '^#[0-9A-Fa-f]{6}$');
