-- Keep source links with a short-lived conversation entry so users can open
-- a briefing's references after refreshing the app during the two-day window.
alter table public.agent_conversation_messages
  add column if not exists metadata jsonb not null default '{"sources": []}'::jsonb;

alter table public.agent_conversation_messages
  add constraint agent_conversation_messages_metadata_object
  check (jsonb_typeof(metadata) = 'object');
