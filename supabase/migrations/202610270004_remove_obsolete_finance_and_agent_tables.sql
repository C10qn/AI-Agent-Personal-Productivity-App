-- The current product uses agent_pending_actions for guided confirmations and
-- derives balances/Finance Coach guidance from financial_transactions.
-- Preserve an old manual balance only when it is the user's sole finance data.

do $$
begin
  if to_regclass('public.financial_profiles') is not null then
    insert into public.financial_transactions (
      user_id,
      transaction_type,
      title,
      amount,
      currency,
      category,
      occurred_at,
      notes
    )
    select
      profile.user_id,
      'income',
      'Opening balance',
      profile.available_balance,
      profile.currency,
      'Other',
      profile.updated_at,
      'Migrated from the retired financial profile balance.'
    from public.financial_profiles profile
    where profile.available_balance > 0
      and not exists (
        select 1
        from public.financial_transactions transaction
        where transaction.user_id = profile.user_id
      );
  end if;
end $$;

-- An unfinished legacy coach conversation would no longer have a supported
-- action kind after this migration. Close it rather than leaving the agent
-- unable to parse it on the next message.
update public.agent_pending_actions
set
  status = 'cancelled',
  completed_at = now()
where action_kind = 'finance_coach'
  and status = 'pending';

drop table if exists public.finance_coach_settings;
drop table if exists public.financial_profiles;
drop table if exists public.ai_action_proposals;
