alter table public.financial_transactions
  add column if not exists source_key text;

create unique index if not exists financial_transactions_user_source_key_uidx
  on public.financial_transactions(user_id, source_key);

comment on column public.financial_transactions.source_key is
  'Idempotency key for system-created ledger entries, such as one profile salary credit per calendar month.';
