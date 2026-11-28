# Design: Modular AI-Agent Backend

Generated on 2026-10-12  
Status: APPROVED  
Mode: Builder / capstone demo and learning

## Problem Statement

The current backend mixes HTTP routing, AI interpretation, persistence, confirmation messages, web search, and business rules. This makes it hard to test, explain, or safely extend. The app needs an agent that understands natural language, takes reliable actions through validated tools, can give grounded suggestions, and can answer personal questions strictly from the student's data.

## What Makes This Cool

The capstone's “whoa” moment is a transparent, trustworthy agent loop:

```text
Student request
  → understands intent
  → retrieves only relevant personal data or searches the web when asked
  → asks only necessary follow-ups
  → calls a validated tool
  → saves the result
  → displays a clear action trace
```

Two featured demo flows are:

1. “Find the current MacBook price in Malaysia, then help me save for it.”
2. “Find a place or event, then schedule it for me.”

## Confirmed Principles

1. Supabase data is the source of truth. The LLM never writes to the database directly.
2. The agent calls only backend tools with schema-validated input. A tool owns its business rules and persistence.
3. The agent asks one follow-up at a time, only when the answer is needed to perform an action. Optional details are skippable.
4. Personal questions use SQL-grounded retrieval. The model may only make claims about the student from records returned by a scoped retrieval tool.
5. Suggestions may combine retrieved personal data with general planning advice, but data-based claims must be traceable to retrieval output.
6. Web search is explicit only: requests such as “find”, “search”, “current price”, “near me”, or an intentional search action. It is not silently used for ordinary personal questions.
7. Web results are temporary context. A saved task or goal retains only relevant facts, notes, and source links.
8. Each agent request yields a user-facing trace of retrievals and tools, without exposing chain-of-thought or raw model prompts.
9. MCP is an optional adapter around the same internal tool catalog. The mobile app and core agent do not depend on an external MCP server.
10. Migration preserves stable HTTP response contracts wherever possible so the frontend can be moved gradually.
11. The backend remains the source of truth for app-managed scheduled and recurring events. After explicit calendar permission, the app automatically imports the student's near-term device-calendar events into Supabase for a unified agenda.
12. Imported calendar events are database-grounded personal context. The agent may reference them in answers and suggestions, but treats them as read-only unless the student explicitly converts one into an app-managed item.

## Recommended Architecture

```text
src/
  app.ts                         Express composition only
  config/                        typed environment configuration
  shared/
    auth/                        authenticated request and ownership checks
    database/                    Supabase client factory
    errors/                      typed application errors → HTTP responses
    validation/                  Zod request and tool schemas
    time/                        Malaysia timezone/date utilities
  modules/
    schedule/                    one-time tasks and appointments
    recurring/                   long-term repeating activities
    calendar-sync/               device-calendar import, sync eligibility, and event mapping
    finance/                     transactions, monthly totals, balance
    savings/                     goals and contributions
    web-search/                  explicit search and source normalisation
    personal-context/            read-only SQL retrieval for the agent
  agent/
    orchestrator/                request lifecycle and state transition rules
    intent/                      model/provider adapter and structured output parsing
    tools/                       tool definitions, input/output schemas, registry
    suggestions/                 grounded planning recommendations
    trace/                       safe user-facing action trace events
    conversation/                short-lived conversational state only
  mcp/
    server.ts                    optional MCP facade over agent/tools registry
```

### Dependency rule

```text
Routes → application services → modules / agent orchestrator → repositories
Agent orchestrator → tool registry → module services
MCP adapter → same tool registry
```

Routes never contain business rules. The agent never accesses Supabase directly. Module services never know whether they were called by HTTP, the agent, or MCP.

## Agent Request Lifecycle

1. Authenticate the student and create a request ID.
2. Validate the incoming message and the bounded conversation/draft state.
3. Run deterministic guards first: authentication, rate limits, direct dashboard/finance summary questions where appropriate, and explicit web-search detection.
4. Retrieve relevant SQL context only for personal questions or suggestions. Retrieval uses user-owned, filtered queries; never arbitrary SQL generated by the model.
5. Ask the LLM for a structured decision only:
   - reply to the user,
   - request one missing field,
   - call one approved tool,
   - or offer a grounded suggestion.
6. Validate the decision against Zod schemas and authorization rules.
7. Execute the selected tool through the registry.
8. Return a concise reply, updated draft state, source links if any, and safe trace events such as `retrieving_schedule`, `searching_web`, `creating_goal`, and `saved_goal`.
9. Store only short-lived conversation turns and explicitly chosen web context; durable records remain in their feature modules.
10. After calendar permission, the mobile client imports device-calendar events in a rolling 30-day window and reports normalized records to the calendar-sync module. It also writes affected app-managed near-term occurrences to the device calendar and reports the mapping result back to the backend.

## Tool Catalog (initial)

| Tool | Type | Purpose | Writes data? |
| --- | --- | --- | --- |
| `get_today_agenda` | retrieval | Agenda for a local date | No |
| `get_schedule_summary` | retrieval | Date range / upcoming items | No |
| `get_recurring_summary` | retrieval | Active and paused plans | No |
| `get_finance_summary` | retrieval | Monthly income, spending, balance | No |
| `get_savings_summary` | retrieval | Goal progress and estimates | No |
| `search_web` | explicit external | Product/place/current information | No |
| `create_schedule_item` | action | One-time scheduled item | Yes |
| `create_recurring_plan` | action | Repeating plan | Yes |
| `record_transaction` | action | Income or expense | Yes |
| `create_savings_goal` | action | Goal with target and optional contribution | Yes |
| `add_goal_contribution` | action | Add money to a goal | Yes |
| `suggest_plan` | grounded advice | Advice based on retrieved data | No |
| `import_device_calendar_events` | integration | Upsert normalized near-term device-calendar events | Yes |
| `list_calendar_sync_candidates` | retrieval | Near-term app-managed events eligible for device sync | No |
| `record_calendar_sync_result` | integration | Store device-calendar event mapping/result | Yes |

Each tool defines: name, purpose, input Zod schema, output schema, authorization/ownership rule, trace labels, handler, and tests.

## SQL-Grounded Personal Context

“SQL-RAG” here means constrained retrieval over known repository queries, not allowing the model to generate raw SQL.

- The agent chooses a named retrieval tool, not a database query string.
- Every query is scoped by `user_id` from authentication.
- Retrieval has explicit date ranges, pagination, and field allow-lists.
- The model receives a compact, normalized result, not unrestricted tables.
- The final response records which retrieval tools were used in the safe trace.

## Action Trace Contract

Example returned to the mobile client:

```json
[
  { "kind": "searching_web", "label": "Searching current MacBook prices" },
  { "kind": "web_results_found", "label": "Found 4 relevant sources" },
  { "kind": "creating_savings_goal", "label": "Creating your MacBook savings goal" },
  { "kind": "saved_goal", "label": "Savings goal saved" }
]
```

Trace entries describe operations, never hidden reasoning, provider prompts, API keys, or database internals.

## Phone Calendar Synchronisation

- One-time schedule items and recurring-plan occurrences are eligible for writing to the device calendar; recurring plans themselves are not written as an unbounded device-calendar series.
- Device-calendar events are automatically imported after explicit permission. “Near-term” means a rolling next 30 days by default; the value is configuration, not a hard-coded product rule.
- Imported records include title, start/end time, all-day status, location, notes, calendar name, and external event ID. Attendees, attachments, video-call links, and device-calendar reminders are excluded by default.
- The backend tracks import state, the external event ID, last sync time, and sync status. Imported calendar events remain read-only in the app unless a user converts one into an app-managed item.
- The agent may use these imported database records to answer calendar questions and make planning suggestions after permission is granted.
- Updates, pauses, completions, and deletions of app-managed events propagate to their mapped near-term device events.
- If permission is denied or sync fails, the productivity record remains saved in Supabase and the app explains that calendar sync is unavailable; no schedule data is lost. If access is revoked, syncing stops and the user is offered deletion of imported calendar data.

## MCP Boundary

The first implementation exposes internal TypeScript tools only. A later `mcp/` adapter may publish selected read and write tools using the same Zod schemas and handlers. MCP clients receive the same validation, authentication, ownership checks, and trace-safe outputs as the mobile app.

## Rebuild Order

1. **Foundation and contracts** — typed configuration, errors, module boundaries, tool interface/registry, trace types, test helpers. No behavior migration yet.
2. **Schedule module and tools** — one-time items, agenda retrieval, create/reschedule/complete tools, and calendar-sync candidates.
3. **Recurring module and tools** — recurring plans, occurrences, pause/resume, retrieval, and near-term occurrence sync.
4. **Finance and savings tools** — transactions, summaries, savings goals, contributions.
5. **Explicit web-search module** — source normalization and temporary selected-result context.
6. **Agent orchestrator** — structured decision provider adapter, follow-up state, tool execution, traces, suggestions.
7. **MCP adapter** — optional, only after internal tools are stable.
8. **Frontend migration and demo testing** — preserve contracts where possible, then adopt traces and structured outcomes.

## Alternatives Considered

### Approach A — Incremental cleanup

Reuses existing routes and adds a tool layer around them. Fastest, but preserves too much legacy coupling.

### Approach B — Modular AI-agent backend (chosen)

Modular monolith with stable boundaries, validated tools, SQL-grounded personal context, and an optional MCP adapter. Best balance of capstone clarity, learning value, and achievable scope.

### Approach C — MCP-first platform

Makes MCP the primary runtime architecture. Impressive but high-risk and unnecessary for the app's first demo.

## Success Criteria

- A lecturer can trace any agent action from natural-language request to validated tool and persisted record.
- Personal summaries never fabricate user data and identify relevant retrieved data in the trace.
- Explicit web search can produce a source-linked schedule item or savings goal.
- Invalid tool input, missing fields, authorization failures, and provider errors produce safe, clear errors without corrupting data.
- Every tool and module has focused unit tests; end-to-end tests cover the two showcase flows.
- Existing frontend screens continue receiving compatible data during the staged migration.

## Open Questions

- Exact model/provider selection and whether tool calls are model-native or normalized structured JSON behind the provider adapter.
- Whether action traces are persisted for audit/demo history or returned only for the current interaction.
- Which MCP transport/authentication to use once the optional adapter is built.

## Next Steps

1. Agree on Part 1's exact deliverables and folder/API contracts.
2. Implement only the foundation/tool-registry vertical slice.
3. Review it together before migrating the Schedule module.

## What I noticed

The user prioritised a demo where the agent “correctly understand[s] natural language and tak[es] actions,” while also wanting the internal mechanics to be visible. The requested SQL-grounded context and explicit web-search restriction show a preference for trustworthy behavior over a vague all-knowing chatbot.
