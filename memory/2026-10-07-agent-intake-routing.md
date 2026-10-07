# Agent intake routing investigation — 2026-10-07

- Symptom: an answer containing an appointment location was sent to web search instead of completing the appointment intake.
- Root cause: routing only treated a one-time item as pending while its `notes` field was `null`. The model could populate notes while still asking a follow-up question, so the next user reply was misclassified as a new place search.
- Fix: preserve the productivity route when the latest agent conversation turn is a recognised planning follow-up question.
- Verification: backend test suite passed (43 tests); backend TypeScript type check passed.
- Regression test: `backend/src/routes/agentIntake.test.ts` covers an appointment location reply after a natural details question.
- Status: DONE. Live verification requires restarting the local backend and repeating the scenario.

## OpenRouter Apodex structured-output investigation

- Symptom: Apodex returned an HTTP 400 before the agent could respond.
- Root cause: the selected OpenRouter provider rejects `json_schema` response formatting for Apodex and supports `json_object` only. The app's fallback only ran after a malformed model response, not after this provider rejection.
- Fix: continue directly to the already validated `json_object` fallback when OpenRouter reports that exact unsupported-schema condition.
- Regression test: `backend/src/routes/agentIntake.test.ts` verifies the fallback decision.

## Today's schedule answer investigation

- Symptom: “What reminders do I have today?” failed when the free model returned an empty required reply field.
- Root cause: the database-backed schedule question was unnecessarily delegated to the model instead of using the loaded reminder and occurrence records.
- Fix: detect today-schedule questions and format the response directly from the user's database records in Malaysia time.
- Regression test: `backend/src/routes/agentIntake.test.ts` verifies detection and database-backed output.
