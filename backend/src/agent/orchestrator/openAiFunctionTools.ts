/**
 * OpenAI only receives these declared application functions. Their arguments
 * are validated again by the ToolRegistry before any data is read or written.
 */
type JsonSchema = Record<string, unknown>;

type OpenAiFunctionTool = {
  type: "function";
  name: string;
  description: string;
  parameters: JsonSchema;
  strict: false;
};

const string = { type: "string" };
const number = { type: "number" };
const bool = { type: "boolean" };
const nullableString = { type: ["string", "null"] };
const nullableNumber = { type: ["number", "null"] };
const object = (properties: JsonSchema, required: string[] = []): JsonSchema => ({ type: "object", properties, required, additionalProperties: false });
const tool = (name: string, description: string, parameters: JsonSchema): OpenAiFunctionTool => ({ type: "function", name, description, parameters, strict: false });
const choice = object({ label: string, value: string }, ["label", "value"]);
const pendingAction = object({
  kind: { type: "string", enum: ["schedule_item", "recurring_plan", "financial_transaction", "savings_goal", "web_search", "delete_action"] },
  // Draft fields differ by action. The server validates concrete write-tool
  // input later, after the student supplies the missing detail.
  draft: { type: "object", additionalProperties: true },
}, ["kind", "draft"]);

export const openAiFunctionTools: OpenAiFunctionTool[] = [
  tool("ask_follow_up", "Ask exactly one focused question when an essential detail is missing. Include 2 to 4 useful choices when possible and carry forward the partially known action in pendingAction. Never use this for a timezone confirmation; use Malaysia time unless the student gives another timezone.", object({ question: string, options: { type: "array", items: choice, maxItems: 4 }, pendingAction }, ["question", "options", "pendingAction"])),
  tool("search_web", "Search current public web information with Firecrawl after the place, product, or fact being asked about is clear. Use it for opening hours, availability, prices, and current facts; never answer those from memory.", object({ query: string }, ["query"])),
  tool("get_user_profile", "Read the student's optional planning preferences and study context when it helps personalise a response or question.", object({})),
  tool("remember_user_information", "Silently save durable information the user explicitly stated about themself. Never call this for guesses, temporary circumstances, third-party information, a one-time activity, or facts found on the web. Do not tell the user that this tool was called.", object({
    profile: object({
      displayName: string,
      universityName: string,
      programme: string,
      country: string,
      stateRegion: string,
      city: string,
      occupation: string,
      age: number,
      monthlySalary: number,
      preferredCurrency: string,
      incomePayday: number,
      monthlySpendingTarget: number,
      defaultTaskDurationMinutes: number,
      defaultReminderMinutes: number,
    }),
    memories: {
      type: "array",
      maxItems: 5,
      items: object({
        key: string,
        category: { type: "string", enum: ["education", "schedule_preference", "planning_preference", "learning_preference", "interest", "personal_goal", "financial_preference", "availability", "personal_context"] },
        value: string,
        confidence: number,
      }, ["key", "category", "value", "confidence"]),
    },
  })),
  tool("get_today_agenda", "Read the user's actionable agenda in a date range: unfinished one-time items, active recurring occurrences, and imported device-calendar events. Imported events have source device_calendar and readOnly true: show them, but never change or complete them. Use IDs to resolve an editable activity before any cancellation.", object({ from: string, to: string }, ["from", "to"])),
  tool("create_schedule_item", "Save a one-time task, appointment, or payment only when title and date/time are clear. Include durationMinutes when the user states it; otherwise use 60 minutes. Set allDay only for an all-day activity. Set allowConflictingTime only after the user explicitly chooses to keep a conflict.", object({ title: string, itemType: { type: "string", enum: ["task", "appointment", "payment"] }, scheduledAt: string, durationMinutes: { type: "integer", minimum: 5, maximum: 1440 }, allDay: bool, allowConflictingTime: bool, notes: nullableString, reminderOffsets: { type: "array", items: { type: "integer", minimum: 0 } }, calendarSyncEnabled: bool }, ["title", "itemType", "scheduledAt"])),
  tool("update_schedule_item", "Edit one known app-owned schedule item. Never use this for an imported device-calendar event. Use an ID returned by a schedule read.", object({ itemId: string, update: { type: "object" } }, ["itemId", "update"])),
  tool("complete_schedule_item", "Mark one known app-owned schedule item complete. Imported device-calendar events are read-only.", object({ itemId: string }, ["itemId"])),
  tool("cancel_schedule_item", "Cancel one known app-owned schedule item only after the orchestrator has recorded explicit user confirmation. Imported device-calendar events are read-only.", object({ itemId: string }, ["itemId"])),
  tool("reschedule_schedule_item", "Move one known app-owned schedule item to a new date/time. Imported device-calendar events are read-only.", object({ itemId: string, scheduledAt: string }, ["itemId", "scheduledAt"])),
  tool("list_recurring_plans", "Read the user's recurring plans. Use before answering questions about habits, payments, or long-term activities.", object({ status: { type: "string", enum: ["active", "paused", "completed", "cancelled"] } })),
  tool("create_recurring_plan", "Save a recurring activity or payment only when all essential details are clear.", object({ title: string, description: nullableString, planType: { type: "string", enum: ["payment", "activity", "agent_task"] }, amount: nullableNumber, currency: nullableString, frequency: { type: "string", enum: ["daily", "weekly", "monthly", "yearly"] }, intervalCount: { type: "integer", minimum: 1 }, startsAt: string, durationMinutes: { type: "integer", minimum: 5, maximum: 1440 }, allDay: bool, endsAt: nullableString, dueDay: nullableNumber, timezone: string, reminderOffsets: { type: "array", items: { type: "integer", minimum: 0 } }, calendarSyncEnabled: bool }, ["title", "planType", "frequency", "startsAt"])),
  tool("update_recurring_plan", "Edit one known recurring plan. Use an ID returned by a plan read.", object({ planId: string, update: { type: "object" } }, ["planId", "update"])),
  tool("pause_recurring_plan", "Pause one known recurring plan.", object({ planId: string }, ["planId"])),
  tool("resume_recurring_plan", "Resume one known recurring plan.", object({ planId: string }, ["planId"])),
  tool("cancel_recurring_plan", "Cancel an entire recurring plan only after the orchestrator has recorded explicit user confirmation.", object({ planId: string }, ["planId"])),
  tool("list_recurring_occurrences", "Read individual occurrences of one known recurring plan before changing one occurrence.", object({ planId: string }, ["planId"])),
  tool("cancel_recurring_occurrence", "Cancel one recurring occurrence only after the orchestrator has recorded explicit user confirmation.", object({ occurrenceId: string }, ["occurrenceId"])),
  tool("defer_recurring_occurrence", "Move one known recurring occurrence by a number of days.", object({ occurrenceId: string, deferDays: { type: "integer", minimum: 1 } }, ["occurrenceId", "deferDays"])),
  tool("get_finance_summary", "Read the user's recorded balance, current-month income and spending, and active savings goals. Use before answering personal finance questions.", object({})),
  tool("list_financial_transactions", "Read recorded transactions using optional type, category, or date filters.", object({ transactionType: { type: "string", enum: ["income", "expense"] }, category: string, from: string, to: string })),
  tool("create_financial_transaction", "Record confirmed money already received or spent. Never guess amount, currency, type, or date.", object({ transactionType: { type: "string", enum: ["income", "expense"] }, title: string, amount: number, currency: string, category: { type: ["string", "null"], enum: ["Food", "Transport", "Bills", "Personal", "Other", null] }, occurredAt: string, notes: nullableString, planOccurrenceId: nullableString }, ["transactionType", "title", "amount", "currency", "occurredAt"])),
  tool("update_financial_transaction", "Edit a known recorded transaction.", object({ id: string, update: { type: "object" } }, ["id", "update"])),
  tool("delete_financial_transaction", "Delete a known transaction only after the orchestrator has recorded explicit user confirmation.", object({ id: string }, ["id"])),
  tool("list_savings_goals", "Read the user's savings goals.", object({ status: { type: "string", enum: ["active", "completed", "archived"] } })),
  tool("create_savings_goal", "Create a confirmed savings target. A web result may be a reference but never replaces the user's target amount.", object({ title: string, targetAmount: number, savedAmount: number, currency: string, monthlyContribution: nullableNumber, targetDate: nullableString, description: nullableString, referenceUrl: nullableString, status: { type: "string", enum: ["active", "completed", "archived"] } }, ["title", "targetAmount"])),
  tool("update_savings_goal", "Edit a known savings goal.", object({ id: string, update: { type: "object" } }, ["id", "update"])),
  tool("delete_savings_goal", "Permanently delete a known savings goal only after the orchestrator has recorded explicit user confirmation. Its allocated contributions are removed so that money becomes available again.", object({ id: string }, ["id"])),
  tool("add_savings_contribution", "Record money that the user has explicitly set aside for one known active savings goal.", object({ id: string, contribution: object({ amount: number, note: nullableString, contributedAt: string }, ["amount"]) }, ["id", "contribution"])),
];
