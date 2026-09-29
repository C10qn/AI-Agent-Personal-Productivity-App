# Agent-first architecture

The AI agent is the main controller of the application. It does not treat chat
history as a source of truth. It retrieves current, scoped records from the
database before answering a question or planning an action.

## Recurring Plans

Recurring Plans is the single user-facing module for long-term repeating work.
It has three plan types:

| Plan type | Example | Agent responsibility |
| --- | --- | --- |
| Payment | RM1,200 rent each month | Remind, defer an unpaid instance, and mark it paid after confirmation. |
| Activity | Annual doctor appointment | Create reminders and propose a calendar event. |
| Agent task | AI news at 7:00 AM daily | Search the web, organize cited results, and publish the briefing. |

Every plan produces `plan_occurrences`. An occurrence is one particular due
date or scheduled run. This lets the agent defer today's rent payment without
changing the recurring rent rule for the next two years.

## Agent loop

```text
User message or scheduled occurrence
  -> retrieve relevant structured records
  -> identify missing fields or needed action
  -> ask a focused question, or prepare a proposal
  -> user confirms a data-changing action
  -> agent executes the approved tool and stores the result
```

News briefings are stored as `agent_outputs`. They are results of an agent-task
plan and will appear on the dashboard; they are not a separate user module.

## Safety boundary

The agent may read records, calculate dates, and make recommendations without
confirmation. Creating, changing, deferring, marking paid, or syncing a record
to the device calendar requires a visible confirmation from the user.
