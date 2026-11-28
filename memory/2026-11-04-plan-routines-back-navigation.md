# Plan routines back-navigation — 2026-11-04

## DEBUG REPORT

- **Symptom:** Selecting “Add or manage routines” from Plan opened recurring-plan management with no way to return to the previous Plan agenda.
- **Root cause:** `ScheduleScreen` navigated to the `recurring` app screen, but `RecurringScreen` had no return callback or back control. The Plan screen and its selected date remained in `App.tsx` state but were unreachable through the UI.
- **Fix:** Added an `onBack` contract to `RecurringScreen`, rendered an accessible “‹ Plan” control, and wired it in `App.tsx` to return to `schedule`.
- **Evidence:** The route now has a deterministic round trip: Plan → Recurring → Plan; selected-date state is owned by `App.tsx` and is not reset by either transition. Mobile TypeScript checking passes.
- **Regression test:** No React Native component-test runner is configured in this workspace. The TypeScript contract verifies that every `RecurringScreen` use supplies the required `onBack` callback.
- **Status:** DONE_WITH_CONCERNS — code-path and type verification passed; device-level interaction still requires an Expo run.
