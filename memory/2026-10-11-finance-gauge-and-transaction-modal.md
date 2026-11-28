# Finance gauge and transaction modal — 2026-10-11

## Symptom

- The enlarged cash-flow curve appeared partially hidden.
- Selecting **+** on the Transactions page did not show the transaction form until the user returned to Finance overview.

## Root cause

- `CashFlow` drew a full circular border and overlaid a fixed-height white mask to imitate a semicircle. After the gauge was resized, that mask obscured part of the visible curve.
- `FinanceScreen` returned `TransactionsPage` early. The shared `TransactionModal` was only rendered as part of the overview return path, so setting it visible on Transactions changed state without mounting the modal.

## Fix

- Removed the gauge mask and allocated the full gauge height, leaving the complete circular progress ring and centre label visible.
- Mounted `TransactionModal` alongside `TransactionsPage`, so the add and edit controls work without navigating away first.
- Applied the same route-level mounting pattern to the **New savings goal** and **Add money** dialogs. Their buttons had the same early-return failure mode.

## Verification

- `npm.cmd run typecheck` passed for backend and mobile.
- Source inspection confirms the Transactions, Goals, and Goal Detail routes render their required dialogs and no `gaugeMask` remains.

## Status

DONE_WITH_CONCERNS — type checking and source-path verification passed. The user should refresh the Expo web page and confirm the visual proportions in their browser.
