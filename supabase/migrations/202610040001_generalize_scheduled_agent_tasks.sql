-- A scheduled task may perform any future agent capability. News briefings are
-- one example, not the only supported task kind.
alter table public.agent_task_settings
  drop constraint if exists agent_task_settings_kind_valid;

alter table public.agent_task_settings
  add constraint agent_task_settings_kind_valid check (
    task_kind in ('news_briefing', 'agent_prompt')
  );

alter table public.agent_outputs
  drop constraint if exists agent_outputs_kind_valid;

alter table public.agent_outputs
  add constraint agent_outputs_kind_valid check (
    output_kind in ('news_briefing', 'agent_result')
  );
