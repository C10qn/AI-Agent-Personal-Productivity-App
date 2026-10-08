# Savings-goal field validation investigation — 2026-10-08

- **Symptom:** A product-to-savings-goal follow-up failed even though the model asked a sensible target-price question. The logged response used `field: "targetAmount"`.
- **Root cause:** `savingsGoalDraft` had been added to the agent response, but the shared `field` enum and strict response-format schema still only contained recurring-plan and one-time-item fields. Zod therefore rejected the otherwise valid model response.
- **Fix:** Added `targetAmount`, `savedAmount`, `monthlyContribution`, `targetDate`, and `referenceUrl` to both validator and model response contract.
- **Regression test:** `backend/src/routes/agentIntake.test.ts` validates the exact target-amount follow-up shape returned by the free model.
- **Evidence:** Backend TypeScript check passes and the full backend suite has 55 passing tests.
- **Status:** DONE_WITH_CONCERNS — the exact validation failure is reproduced in a regression test and fixed locally; restart the backend to verify the live provider conversation.
