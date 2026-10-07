# Agent intake routing investigation — 2026-10-07

- Symptom: an answer containing an appointment location was sent to web search instead of completing the appointment intake.
- Root cause: routing only treated a one-time item as pending while its `notes` field was `null`. The model could populate notes while still asking a follow-up question, so the next user reply was misclassified as a new place search.
- Fix: preserve the productivity route when the latest agent conversation turn is a recognised planning follow-up question.
- Verification: backend test suite passed (43 tests); backend TypeScript type check passed.
- Regression test: `backend/src/routes/agentIntake.test.ts` covers an appointment location reply after a natural details question.
- Status: DONE. Live verification requires restarting the local backend and repeating the scenario.
