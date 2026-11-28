-- Deletion requests use the same short-lived state store as other guided
-- agent actions, but must remain a distinct kind so they can require an
-- explicit confirmation before any destructive tool is allowed to run.
alter table public.agent_pending_actions
  drop constraint if exists agent_pending_actions_kind_valid;

alter table public.agent_pending_actions
  add constraint agent_pending_actions_kind_valid check (
    action_kind in ('schedule_item', 'recurring_plan', 'financial_transaction', 'savings_goal', 'web_search', 'delete_action')
  );
