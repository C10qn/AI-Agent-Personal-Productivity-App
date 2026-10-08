# Empty agent option value investigation — 2026-10-08

- **Symptom:** The iPhone savings-target follow-up was rejected even after savings-goal fields were added. The free model returned an empty `value` for its “Other - enter exact amount” option.
- **Root cause:** `agentOptionSchema` requires a non-empty action value, while the free model used the empty string to indicate that the user may type their own amount.
- **Fix:** `normalizeAgentOutput` now uses the displayed option label as the value only when an option value is missing or blank. This preserves the conversational “Other” choice without weakening validation of stored drafts or actions.
- **Regression test:** `backend/src/routes/agentIntake.test.ts` passes the exact empty-option pattern with an iPhone savings-goal draft.
- **Evidence:** Backend TypeScript check passes and the full backend suite has 56 passing tests.
- **Status:** DONE_WITH_CONCERNS — the normalized output is verified locally; restart the backend and repeat the live conversation to confirm the provider path.
