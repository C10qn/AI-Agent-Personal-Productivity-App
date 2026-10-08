# Null Savings-Goal Question Investigation

## Symptom

After the user chose a target amount for an iPhone savings goal, the agent
returned a complete `propose_savings_goal` payload but the UI showed
“The selected free AI model returned an invalid reply.”

## Root cause

The free OpenRouter model emitted `question: null` for a completed
`propose_savings_goal` action. `agentIntakeOutputSchema` intentionally
requires a non-empty `question` for every stored agent response, so Zod
rejected an otherwise valid goal payload before it could be saved.

## Fix

`normalizeAgentOutput` now supplies a neutral conversation-record message
only when a completed savings-goal action has a valid goal title but omits its
question. The goal's actual action-critical data remains validated unchanged.

## Regression coverage

`agentIntake.test.ts` covers a completed iPhone 16 goal with `question: null`
and verifies it normalizes and validates successfully.

## Verification

- `npm.cmd run typecheck` passed.
- `npm.cmd test` passed: 13 files, 57 tests.
