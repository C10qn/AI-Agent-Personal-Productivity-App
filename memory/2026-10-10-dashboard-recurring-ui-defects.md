# Dashboard and recurring UI defects — 2026-10-10

## Symptoms

- Dashboard could not scroll after enough cards were shown.
- Recurring-plan overflow (three-dot) control could not be clicked.

## Root cause

- `DashboardScreen` used a plain `View` inside the shell's bounded content region, so the page itself had no vertical scrolling container.
- The overflow control was a `Pressable` without an `onPress` callback.

## Fix

- Changed Dashboard to own a vertical `ScrollView`, while preserving the fixed-height agenda list inside it.
- Added a state-driven recurring-plan menu toggle and a larger hit target. Also made the recurring list scrollable.
- The menu accurately labels Edit/Pause/Delete persistence as pending because the backend currently provides no recurring-plan update/delete/pause endpoints.

## Verification

- `npm.cmd run typecheck` completed successfully for backend and mobile workspaces.
- `git diff --check` completed successfully.
