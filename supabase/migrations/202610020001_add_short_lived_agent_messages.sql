-- Short-lived UI conversation history. This table is intentionally separate
-- from agent memory: planning decisions continue to use structured module data.
create table if not exists public.agent_conversation_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null,
  content text not null,
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  constraint agent_conversation_messages_role_valid check (role in ('user', 'agent')),
  constraint agent_conversation_messages_content_length check (char_length(content) between 1 and 2000)
);

create index if not exists agent_conversation_messages_user_expiry_idx
  on public.agent_conversation_messages(user_id, expires_at desc);

alter table public.agent_conversation_messages enable row level security;

create policy "Users can manage own short-lived agent messages"
on public.agent_conversation_messages
for all
to authenticated
using (auth.uid() = user_id)
with check (auth.uid() = user_id);
