import { trace, type ActionTraceEvent } from "../trace/actionTrace.js";
import type { ToolRegistry } from "../tools/toolRegistry.js";
import type { ToolExecutionContext } from "../tools/toolTypes.js";

export type SqlRagContext = { tool: string; input: unknown; data: unknown };

export function malaysiaDayWindow(now: Date) {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kuala_Lumpur", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(now);
  const number = (type: "year" | "month" | "day") => Number(parts.find((part) => part.type === type)?.value);
  const start = new Date(Date.UTC(number("year"), number("month") - 1, number("day") - 1, 16));
  const end = new Date(start);
  end.setUTCDate(end.getUTCDate() + 1);
  return { from: start.toISOString(), to: end.toISOString() };
}

/**
 * Resolves the date named in an agenda request before any personal records
 * are read. The agent previously always retrieved today's agenda, which made
 * a request such as “cancel X tomorrow” omit one-time items scheduled for
 * tomorrow and bias the model toward a recurring-plan match.
 */
export function agendaWindowForMessage(message: string, now: Date) {
  const normalized = message.toLowerCase();
  const today = malaysiaDayWindow(now);
  if (/\btomorrow\b/.test(normalized)) {
    const from = new Date(today.from);
    from.setUTCDate(from.getUTCDate() + 1);
    const to = new Date(from);
    to.setUTCDate(to.getUTCDate() + 1);
    return { from: from.toISOString(), to: to.toISOString() };
  }

  const explicitDate = normalized.match(/\b(\d{4})-(\d{2})-(\d{2})\b/);
  if (explicitDate) {
    const [, year, month, day] = explicitDate;
    const localMidnight = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day) - 1, 16));
    const roundTrip = new Date(localMidnight.getTime() + 8 * 60 * 60_000);
    if (roundTrip.getUTCFullYear() === Number(year) && roundTrip.getUTCMonth() === Number(month) - 1 && roundTrip.getUTCDate() === Number(day)) {
      const to = new Date(localMidnight);
      to.setUTCDate(to.getUTCDate() + 1);
      return { from: localMidnight.toISOString(), to: to.toISOString() };
    }
  }
  return today;
}

/**
 * Deterministic SQL-RAG routing. The model never writes arbitrary SQL: this
 * layer selects a least-privilege read tool based on the user's request.
 */
export function selectSqlRagTools(message: string, now: Date): Array<{ tool: string; input: unknown }> {
  const normalized = message.toLowerCase();
  // Profile context is compact and user-editable, so it can safely improve
  // follow-up questions without treating chat history as personal memory.
  const plans: Array<{ tool: string; input: unknown }> = [{ tool: "get_user_profile", input: {} }];
  const isAgendaQuestion = /\b(today|agenda|schedule|appointment)\b/.test(normalized)
    && /\b(what|show|have|plan|agenda|schedule)\b/.test(normalized);
  // Resolve cancellation targets from the same agenda the dashboard shows.
  // This also identifies a recurring occurrence even if the user simply says
  // "cancel paper work today" and never uses the word "recurring".
  const isScheduleChange = /\b(cancel|delete|pause|resume|edit|change|move|skip)\b/.test(normalized)
    && !/\b(transaction|expense|income|savings? goal|budget)\b/.test(normalized);
  if (isAgendaQuestion || isScheduleChange) {
    plans.push({ tool: "get_today_agenda", input: agendaWindowForMessage(message, now) });
  }
  if (/\b(spend|spent|expense|income|earn|earned|balance|cash|money|finance|afford|budget|save|saving|goal|rent|subscription|daily guide|fixed)\b/.test(normalized)) {
    plans.push({ tool: "get_finance_summary", input: {} });
  }
  if (/\b(savings? goal|goal|save for)\b/.test(normalized)) {
    plans.push({ tool: "list_savings_goals", input: {} });
  }
  const isRecurringManagementRequest = /\b(cancel|delete|pause|resume|edit|change|move|skip)\b/.test(normalized)
    && /\b(class|plan|routine|habit|subscription|payment|rent|recurring|weekly|monthly|daily|every)\b/.test(normalized);
  if (/\b(recurring|every day|every week|monthly|habit|subscription)\b/.test(normalized) || isRecurringManagementRequest) {
    plans.push({ tool: "list_recurring_plans", input: { status: "active" } });
  }
  return plans;
}

export async function retrieveSqlRagContext(
  message: string,
  registry: ToolRegistry,
  executionContext: ToolExecutionContext,
): Promise<{ context: SqlRagContext[]; trace: ActionTraceEvent[] }> {
  const plans = selectSqlRagTools(message, executionContext.now);

  // These are read-only, independent sources. Parallel reads shorten the
  // critical path without allowing one tool's output to affect another.
  const results = await Promise.all(plans.map(async (plan) => ({
    plan,
    result: await registry.execute(plan.tool, plan.input, executionContext),
  })));
  return {
    context: results.map(({ plan, result }) => ({ tool: plan.tool, input: plan.input, data: result.data })),
    trace: results.flatMap(({ result }) => result.trace),
  };
}
