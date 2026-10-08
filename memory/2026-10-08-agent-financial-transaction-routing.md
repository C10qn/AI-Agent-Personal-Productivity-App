# Agent Financial Transaction Routing Investigation

## Symptom

The agent replied conversationally to “I have dinner for RM13 just now” instead
of recording an expense.

## Root cause

Finance supported manual transaction CRUD, but the agent response contract had
no financial transaction action or draft. The model could only propose a
reminder, recurring plan, savings goal, deferral, or conversation answer, so
it could not safely request the existing transaction API.

## Fix

- Added `propose_financial_transaction` and a validated transaction draft to
  the agent schema and provider JSON contract.
- Added agent guidance to classify money already spent as an expense and money
  received as income, using the supplied current time for “just now.”
- The mobile agent screen now saves complete transaction proposals through the
  existing financial-transactions API and reports the recorded amount.

## Regression coverage

`backend/src/routes/agentIntake.test.ts` validates an expense draft for
“Dinner”, RM13, MYR, Food, and a timestamp.

## Verification

- Backend typecheck passed.
- Mobile typecheck passed.
- Backend test suite passed: 13 files, 58 tests.

## Follow-up

Finance questions such as “how much did I spend on food this month?” should be
answered by a database-backed finance query rather than conversation history.
