# Agent conversation history and layout

## Symptom

Saving an activity from the manual Schedule form caused generic messages such as “Saved your reminder…” to appear later in the AI Agent conversation. The Agent view also had duplicated titles, a desktop context panel, visible scrollbars, bordered assistant bubbles, and loose desktop alignment.

## Root cause

The manual Activity Editor and the AI Agent both use the confirmation endpoints for one-time and recurring items. Those endpoints unconditionally inserted generic status messages into `agent_conversation_messages`, so the history system could not distinguish a manual save from an agent conversation turn.

## Fix

- Removed generic conversation writes from one-time, recurring-plan, and savings-goal confirmation endpoints.
- Kept the explicit agent-driven occurrence-deferral history message.
- Filtered legacy generic confirmation rows when loading conversation history.
- Added a regression test for the legacy-message filter.
- Simplified the Agent UI to a single centred column with an invisible vertical scrollbar, borderless assistant replies, a single shared `AI Agent` heading, and a centred Hello/quick-action empty state.

## Verification

- `npm.cmd --workspace backend run test` — 61 tests passed across 14 files.
- `npm.cmd run typecheck` — backend and mobile passed.

## Status

DONE
