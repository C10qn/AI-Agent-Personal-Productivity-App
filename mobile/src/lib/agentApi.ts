import { supabase } from "./supabase";
import { userErrorMessage } from "../utils/errorMessages";

export type AgentDraft = {
  title: string | null;
  description: string | null;
  planType: "payment" | "activity" | null;
  amount: number | null;
  currency: string | null;
  frequency: "daily" | "weekly" | "monthly" | "yearly" | "custom" | null;
  startsAt: string | null;
  durationMinutes: number | null;
  allDay: boolean | null;
  endsAt: string | null;
  dueDay: number | null;
  reminderOffsets: number[];
  calendarSyncEnabled: boolean | null;
};

export type UserProfile = {
  displayName: string;
  email: string;
  universityName: string | null;
  programme: string | null;
  country: string | null;
  stateRegion: string | null;
  city: string | null;
  occupation: string | null;
  age: number | null;
  monthlySalary: number | null;
  preferredCurrency: string;
  incomePayday: number;
  monthlySpendingTarget: number | null;
  defaultTaskDurationMinutes: number;
  defaultReminderMinutes: number;
  responseStyle: "concise" | "detailed";
  proactiveSuggestionsEnabled: boolean;
  showActionTrace: boolean;
  calendarSyncEnabled: boolean;
};

export type AgentResponse = {
  action: "ask_question" | "propose_recurring_plan" | "propose_savings_goal" | "propose_financial_transaction" | "propose_one_time_item" | "propose_defer_occurrence" | "answer_conversation" | "cannot_help";
  question: string;
  field: string | null;
  options: Array<{ label: string; value: string }>;
  allowFreeText: boolean;
  occurrenceId: string | null;
  reminderSource?: "recurring" | "single" | null;
  deferDays: number | null;
  draft: AgentDraft;
  oneTimeDraft: OneTimeItemDraft;
  savingsGoalDraft: SavingsGoalDraft;
  financialTransactionDraft?: FinancialTransactionDraft;
  sources?: WebSource[];
  searchResults?: WebSearchResult[];
  trace?: Array<{ kind: string; label: string; toolName?: string }>;
  pendingActionId?: string;
};

export type WebSource = {
  title: string;
  url: string;
};

export type WebSearchResult = WebSource & { excerpt: string };

export type OneTimeItemDraft = {
  title: string | null;
  itemType: "task" | "appointment" | "payment" | null;
  scheduledAt: string | null;
  durationMinutes: number | null;
  allDay: boolean | null;
  notes: string | null;
  reminderOffsets: number[];
};

export type SavingsGoalDraft = {
  title: string | null;
  targetAmount: number | null;
  savedAmount: number | null;
  currency: string | null;
  monthlyContribution: number | null;
  targetDate: string | null;
  description: string | null;
  referenceUrl: string | null;
};

export type FinancialTransactionDraft = {
  transactionType: "expense" | "income" | null;
  title: string | null;
  amount: number | null;
  currency: string | null;
  category: string | null;
  occurredAt: string | null;
  notes: string | null;
};

export type ConversationMessage = {
  id: string;
  role: "user" | "agent";
  content: string;
  created_at: string;
  sources?: WebSource[];
  searchResults?: WebSearchResult[];
};

export type DashboardReminder = {
  id: string;
  source: "recurring" | "single" | "device_calendar";
  planId?: string | null;
  title: string;
  planType: "payment" | "activity" | "agent_task" | "task" | "appointment";
  amount: number | string | null;
  currency: string | null;
  dueDay: number | null;
  scheduledFor: string;
  effectiveFor: string;
  status: "scheduled" | "due" | "deferred" | "completed" | "paid";
  durationMinutes?: number | null;
  allDay?: boolean | null;
  notes?: string | null;
  readOnly?: boolean;
};

export type DashboardData = {
  today: DashboardReminder[];
  upcoming: DashboardReminder[];
  overdue: DashboardReminder[];
  savingsGoals: SavingsGoalSummary[];
  routineProgress: { weekly: RoutineProgress[]; monthly: RoutineProgress[] };
  upcomingPayment: DashboardReminder | null;
  endOfDayReview: { completed: number; unfinished: number } | null;
};

export type RoutineProgress = { planId: string; title: string; completed: number; scheduled: number };

export type RecurringPlan = {
  id: string;
  title: string;
  description: string | null;
  plan_type: "payment" | "activity" | "agent_task";
  amount: number | string | null;
  currency: string | null;
  frequency: "daily" | "weekly" | "monthly" | "yearly" | "custom";
  starts_at: string;
  duration_minutes: number;
  all_day: boolean;
  ends_at: string | null;
  status: "active" | "paused" | "completed" | "cancelled";
  calendar_sync_enabled: boolean;
  created_at: string;
};

export type SavingsGoal = {
  id: string;
  title: string;
  target_amount: number | string;
  saved_amount: number | string;
  currency: string;
  monthly_contribution: number | string | null;
  target_date: string | null;
  description: string | null;
  reference_url: string | null;
  status: "active" | "completed" | "archived";
};

export type SavingsGoalContribution = {
  id: string;
  amount: number | string;
  currency: string;
  note: string | null;
  contributed_at: string;
};

type ScheduleConflict = {
  id: string;
  source: "schedule" | "recurring" | "device_calendar";
  title: string;
  startsAt: string;
  endsAt: string;
};

export type ScheduleAvailability = {
  conflicts: ScheduleConflict[];
  suggestions: string[];
};

type SavingsGoalSummary = {
  id: string;
  title: string;
  targetAmount: number;
  savedAmount: number;
  remainingAmount: number;
  currency: string;
  monthlyContribution: number | null;
  targetDate: string | null;
  estimatedCompletionDate: string | null;
  progressPercent: number;
  description: string | null;
  referenceUrl: string | null;
  status: "active" | "completed" | "archived";
};

export type FinanceSummary = {
  profile: { availableBalance: number; currency: string } | null;
  preferences: { currency: string; incomePayday: number; monthlySpendingTarget: number | null; };
  budget: { currency: string; target: number; spent: number; remaining: number } | null;
  month: {
    start: string;
    end: string;
    totalsByCurrency: Array<{ currency: string; income: number; expenses: number; net: number }>;
  };
  savingsGoals: SavingsGoalSummary[];
  allocation?: {
    byCurrency: Array<{
      currency: string;
      availableBalance: number;
      allocatedToGoals: number;
      freeToUse: number;
      unallocatedMoney: number;
      allocationShortfall: number;
    }>;
  };
};

export type FinancialTransaction = {
  id: string;
  transaction_type: "income" | "expense";
  title: string;
  amount: number | string;
  currency: string;
  category: string | null;
  occurred_at: string;
  notes: string | null;
};

type CalendarSyncResult = {
  deviceCalendarEventId: string | null;
  status: "synced" | "failed" | "deleted";
  error: string | null;
};

type RecurringCalendarSyncResult = Omit<CalendarSyncResult, "status"> & {
  status: "synced" | "failed" | "deleted";
};

type DeviceCalendarScheduleCandidate = {
  id: string;
  title: string;
  item_type: "task" | "appointment" | "payment";
  scheduled_at: string;
  duration_minutes: number;
  all_day: boolean;
  notes: string | null;
  reminder_offsets: number[];
  device_calendar_event_id: string | null;
  operation: "upsert" | "delete";
};

type DeviceCalendarRecurringCandidate = {
  id: string;
  title: string;
  effective_for: string;
  duration_minutes: number;
  all_day: boolean;
  reminder_offsets: number[];
  calendar_event_id: string | null;
  operation: "upsert" | "delete";
};

export type ImportedDeviceCalendarEvent = {
  externalEventId: string;
  calendarName: string;
  title: string;
  startsAt: string;
  endsAt: string | null;
  allDay: boolean;
  location: string | null;
  notes: string | null;
};

const apiBaseUrl = process.env.EXPO_PUBLIC_API_BASE_URL?.replace(/\/$/, "");

function requireApiBaseUrl() {
  if (!apiBaseUrl) {
    throw new Error("The app cannot connect because its server address is missing. Please contact support.");
  }
  return apiBaseUrl;
}

/**
 * A bearer access token is short-lived. iOS can suspend Expo Go long enough
 * for a persisted token to expire before Supabase's background refresh runs.
 * A 401 means the backend deliberately performed no write, so refreshing once
 * and retrying that exact request is safe for reads and mutations alike.
 */
async function authenticatedFetch(path: string, accessToken: string, init: RequestInit) {
  const send = async (token: string) => {
    try {
      return await fetch(`${requireApiBaseUrl()}${path}`, {
        ...init,
        headers: {
          ...init.headers,
          Authorization: `Bearer ${token}`,
        },
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "";
      // Preserve cancellation for the mutation handler, which checks whether
      // an Agent reply was already saved before suggesting another action.
      if (/failed to fetch|network request failed|networkerror|fetch failed/i.test(message)
        && !/FetchRequestCanceledException|fetch request has been canceled/i.test(message)) {
        throw new Error("We couldn’t connect to the server. Check your internet connection and try again.");
      }
      throw error;
    }
  };

  const firstResponse = await send(accessToken);
  if (firstResponse.status !== 401) return firstResponse;

  const { data, error } = await supabase.auth.refreshSession();
  if (error || !data.session) {
    // A revoked/rotated refresh token cannot recover. Clear only that known
    // permanent condition so the app returns to the sign-in screen instead
    // of trapping the user behind a persistent 401 banner while offline.
    if (/refresh token.*(invalid|expired|not found)|session.*not found/i.test(error?.message ?? "")) {
      await supabase.auth.signOut({ scope: "local" });
    }
    return firstResponse;
  }
  return send(data.session.access_token);
}

type RequestOptions = {
  timeoutMs?: number;
  timeoutMessage?: string;
};

/**
 * A mobile connection can disappear after the server has accepted an agent
 * request. Keep that state distinguishable from an ordinary rejected action:
 * callers can safely reload the saved conversation instead of encouraging a
 * duplicate submission.
 */
export class AgentRequestInterruptedError extends Error {
  constructor() {
    super("We lost the connection while waiting for your reply. Checking whether it was saved…");
    this.name = "AgentRequestInterruptedError";
  }
}

// Writes can wait behind a short native-calendar reconciliation. Keep their
// timeout comfortably above that bounded queue rather than failing a durable
// save halfway through its response.
const DEFAULT_MUTATION_TIMEOUT_MS = 120_000;
const AGENT_RESPONSE_TIMEOUT_MS = 135_000;

async function request(path: string, accessToken: string, body: object, method = "POST", options: RequestOptions = {}) {
  const controller = new AbortController();
  const timeoutMs = options.timeoutMs ?? DEFAULT_MUTATION_TIMEOUT_MS;
  let timedOut = false;
  const timeoutId = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  try {
    const response = await authenticatedFetch(path, accessToken, {
      method,
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    const responseText = await response.text();
    const payload = (responseText ? JSON.parse(responseText) : {}) as Record<string, unknown>;
    if (!response.ok) {
      throw new Error(userErrorMessage(payload.message));
    }

    return payload;
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    const wasCancelled = timedOut
      || error instanceof Error && error.name === "AbortError"
      || /FetchRequestCanceledException|fetch request has been canceled/i.test(message);
    if (wasCancelled && path === "/api/v1/agent/orchestrate") {
      throw new AgentRequestInterruptedError();
    }
    if (wasCancelled) {
      throw new Error(options.timeoutMessage ?? "The server is taking longer than usual. Check whether your change was saved before trying again.");
    }

    throw error;
  } finally {
    clearTimeout(timeoutId);
  }
}

export async function loadConversationMessages(accessToken: string) {
  const response = await authenticatedFetch("/api/v1/agent/messages", accessToken, {});
  const payload = (await response.json()) as { messages?: ConversationMessage[]; message?: string };

  if (!response.ok) {
    throw new Error(userErrorMessage(payload.message, "We couldn’t load your messages. Reopen Agent to try again."));
  }

  return payload.messages ?? [];
}

export async function loadUserProfile(accessToken: string) {
  const payload = await readRequest<{ profile?: UserProfile }>("/api/v1/profile", accessToken);
  if (!payload.profile) throw new Error("Your profile could not be found.");
  return payload.profile;
}

export async function updateUserProfile(accessToken: string, input: Partial<Omit<UserProfile, "email">>) {
  const payload = await request("/api/v1/profile", accessToken, input, "PATCH") as { profile?: UserProfile };
  if (!payload.profile) throw new Error("Your profile could not be saved.");
  return payload.profile;
}

export async function loadDashboard(accessToken: string) {
  const response = await authenticatedFetch("/api/v1/dashboard", accessToken, {});
  const payload = (await response.json()) as Partial<DashboardData> & { message?: string };

  if (!response.ok) {
    throw new Error(userErrorMessage(payload.message, "We couldn’t load today’s plan. Reopen Today to try again."));
  }

  return {
    today: payload.today ?? [],
    upcoming: payload.upcoming ?? [],
    overdue: payload.overdue ?? [],
    savingsGoals: payload.savingsGoals ?? [],
    routineProgress: payload.routineProgress ?? { weekly: [], monthly: [] },
    upcomingPayment: payload.upcomingPayment ?? null,
    endOfDayReview: payload.endOfDayReview ?? null,
  };
}

export async function loadRecurringPlans(accessToken: string) {
  const payload = await readRequest<{ plans?: RecurringPlan[] }>("/api/v1/recurring-plans", accessToken);
  return payload.plans ?? [];
}

export async function checkScheduleAvailability(accessToken: string, input: { scheduledAt: string; durationMinutes: number; allDay: boolean; excludeItemId?: string; excludePlanId?: string }) {
  return request("/api/v1/schedule/availability", accessToken, input) as Promise<ScheduleAvailability>;
}

export async function updateRecurringPlan(accessToken: string, planId: string, input: Partial<{
  title: string;
  description: string | null;
  planType: "payment" | "activity" | "agent_task";
  amount: number | null;
  currency: string | null;
  frequency: "daily" | "weekly" | "monthly" | "yearly";
  startsAt: string;
  durationMinutes: number;
  allDay: boolean;
  endsAt: string | null;
}>) {
  return request(`/api/v1/recurring/plans/${planId}`, accessToken, input, "PATCH");
}

export async function pauseRecurringPlan(accessToken: string, planId: string) {
  return request(`/api/v1/recurring/plans/${planId}/pause`, accessToken, {});
}

export async function resumeRecurringPlan(accessToken: string, planId: string) {
  return request(`/api/v1/recurring/plans/${planId}/resume`, accessToken, {});
}

/** Cancelling keeps historical records intact while removing the plan from active views. */
export async function cancelRecurringPlan(accessToken: string, planId: string) {
  return request(`/api/v1/recurring/plans/${planId}/cancel`, accessToken, {});
}

export async function cancelRecurringOccurrence(accessToken: string, occurrenceId: string) {
  return request(`/api/v1/recurring/occurrences/${occurrenceId}/cancel`, accessToken, {});
}

/** Marks one recurring payment as paid and records its expense in one server-side transaction. */
export async function markRecurringPaymentPaid(accessToken: string, occurrenceId: string, amount: number | null = null) {
  return request(`/api/v1/recurring/occurrences/${occurrenceId}/mark-paid`, accessToken, { amount });
}

export async function updateScheduleItem(accessToken: string, itemId: string, input: { title: string; scheduledAt: string; durationMinutes: number; allDay: boolean; notes: string | null }) {
  return request(`/api/v1/schedule/items/${itemId}`, accessToken, input, "PATCH");
}

export async function cancelScheduleItem(accessToken: string, itemId: string) {
  return request(`/api/v1/schedule/items/${itemId}/cancel`, accessToken, {});
}

/** Calendar endpoints are used only by the Android implementation. The web
 * app shares the resulting agenda data, but never attempts device-calendar I/O. */
export async function loadScheduleCalendarSyncCandidates(accessToken: string) {
  const payload = await readRequest<{ items?: DeviceCalendarScheduleCandidate[] }>("/api/v1/schedule/calendar-sync/candidates", accessToken);
  return payload.items ?? [];
}

export async function recordScheduleCalendarSyncResult(accessToken: string, itemId: string, input: CalendarSyncResult) {
  return request(`/api/v1/schedule/items/${itemId}/calendar-sync-result`, accessToken, input);
}

export async function loadRecurringCalendarSyncCandidates(accessToken: string) {
  const payload = await readRequest<{ occurrences?: DeviceCalendarRecurringCandidate[] }>("/api/v1/recurring/calendar-sync/candidates", accessToken);
  return payload.occurrences ?? [];
}

export async function recordRecurringCalendarSyncResult(accessToken: string, occurrenceId: string, input: RecurringCalendarSyncResult) {
  return request(`/api/v1/recurring/occurrences/${occurrenceId}/calendar-sync-result`, accessToken, input);
}

export async function importDeviceCalendarEvents(accessToken: string, events: ImportedDeviceCalendarEvent[], window: { windowStart: string; windowEnd: string }) {
  return request("/api/v1/schedule/calendar-imports", accessToken, { events, ...window });
}

async function readRequest<T>(path: string, accessToken: string) {
  const response = await authenticatedFetch(path, accessToken, {});
  const payload = (await response.json()) as T & { message?: string };
  if (!response.ok) throw new Error(userErrorMessage(payload.message, "We couldn’t load your information. Reopen the page to try again."));
  return payload;
}

export async function loadFinanceSummary(accessToken: string) {
  return readRequest<FinanceSummary>("/api/v1/finance/summary", accessToken);
}

export async function loadFinancialTransactions(accessToken: string) {
  const payload = await readRequest<{ transactions?: FinancialTransaction[] }>("/api/v1/financial-transactions", accessToken);
  return payload.transactions ?? [];
}

export async function loadSavingsGoals(accessToken: string) {
  const payload = await readRequest<{ goals?: SavingsGoal[] }>("/api/v1/savings-goals", accessToken);
  return payload.goals ?? [];
}

export async function createSavingsGoal(accessToken: string, input: {
  title: string;
  targetAmount: number;
  savedAmount?: number;
  monthlyContribution?: number | null;
  currency?: string;
}) {
  return request("/api/v1/savings-goals", accessToken, input);
}

export async function createFinancialTransaction(accessToken: string, input: {
  transactionType: "income" | "expense";
  title: string;
  amount: number;
  currency?: string;
  category?: string;
  occurredAt: string;
  notes?: string;
}) {
  return request("/api/v1/financial-transactions", accessToken, input);
}

/** A deterministic, post-save Finance Coach check. Null means no warning is needed. */
export async function getTransactionCoachAdvice(accessToken: string, input: {
  transactionType: "income" | "expense";
  title: string;
  amount: number;
  currency?: string;
}): Promise<string | null> {
  const payload = await request("/api/v1/finance/coach/transaction-advice", accessToken, input);
  return typeof payload.advice === "string" ? payload.advice : null;
}

export async function updateFinancialTransaction(accessToken: string, transactionId: string, input: Partial<{
  transactionType: "income" | "expense";
  title: string;
  amount: number;
  currency: string;
  category: string | null;
  occurredAt: string;
  notes: string | null;
}>) {
  return request(`/api/v1/financial-transactions/${transactionId}`, accessToken, input, "PATCH");
}

export async function updateSavingsGoal(accessToken: string, goalId: string, input: Partial<{
  title: string;
  targetAmount: number;
  savedAmount: number;
  currency: string;
  monthlyContribution: number | null;
  targetDate: string | null;
  description: string | null;
  referenceUrl: string | null;
  status: "active" | "completed" | "archived";
}>) {
  return request(`/api/v1/savings-goals/${goalId}`, accessToken, input, "PATCH");
}

export async function deleteSavingsGoal(accessToken: string, goalId: string) {
  return request(`/api/v1/finance/goals/${goalId}`, accessToken, {}, "DELETE");
}

/** Records a real goal contribution and preserves its audit history. */
export async function addSavingsGoalContribution(accessToken: string, goalId: string, amount: number, note: string | null = null) {
  return request(`/api/v1/finance/goals/${goalId}/contributions`, accessToken, { amount, note });
}

export async function loadSavingsGoalContributions(accessToken: string, goalId: string) {
  const payload = await readRequest<{ contributions?: SavingsGoalContribution[] }>(`/api/v1/finance/goals/${goalId}/contributions`, accessToken);
  return payload.contributions ?? [];
}

export type CoachMode = "plan" | "finance" | "goals" | "end_of_day";
type CoachHistoryTurn = { role: "user" | "agent"; content: string };

export async function askAgent(accessToken: string, message: string, draft: AgentDraft, oneTimeDraft: OneTimeItemDraft, savingsGoalDraft: SavingsGoalDraft, financialTransactionDraft: FinancialTransactionDraft, transient = false, coachMode?: CoachMode, coachHistory: CoachHistoryTurn[] = []) {
  const payload = await request(
    "/api/v1/agent/orchestrate",
    accessToken,
    { message, transient, ...(coachMode ? { coachMode } : {}), ...(transient ? { coachHistory } : {}) },
    "POST",
    { timeoutMs: AGENT_RESPONSE_TIMEOUT_MS, timeoutMessage: "The agent took too long to respond. Please try again." },
  ) as {
    message?: string;
    action?: "ask_question" | "answer_conversation";
    options?: Array<{ label: string; value: string }>;
    pendingActionId?: string;
    sources?: WebSource[];
    searchResults?: WebSearchResult[];
    trace?: Array<{ kind: string; label: string; toolName?: string }>;
  };
  // The server executes validated tools and returns a structured follow-up
  // when it needs one more answer. The screen keeps its existing composer and
  // choice-chip presentation while pending state lives securely on the server.
  return {
    action: payload.action === "ask_question" ? "ask_question" : "answer_conversation",
    question: payload.message ?? "The agent did not return a response.",
    field: null,
    options: payload.options ?? [],
    allowFreeText: true,
    occurrenceId: null,
    deferDays: null,
    draft,
    oneTimeDraft,
    savingsGoalDraft,
    financialTransactionDraft,
    pendingActionId: payload.pendingActionId,
    sources: payload.sources,
    searchResults: payload.searchResults,
    trace: payload.trace ?? [],
  } as AgentResponse;
}

export async function confirmRecurringPlan(accessToken: string, draft: AgentDraft) {
  return request("/api/v1/agent/confirmations/recurring-plan", accessToken, {
    confirmed: true,
    draft,
  });
}

export async function confirmOneTimeItem(accessToken: string, oneTimeDraft: OneTimeItemDraft) {
  return request("/api/v1/agent/confirmations/one-time-item", accessToken, {
    confirmed: true,
    draft: oneTimeDraft,
  });
}

export async function completeDashboardReminder(accessToken: string, reminder: DashboardReminder) {
  return request(`/api/v1/reminders/${reminder.source}/${reminder.id}/complete`, accessToken, {});
}

export async function rescheduleDashboardReminder(
  accessToken: string,
  reminder: DashboardReminder,
  scheduledAt: string,
) {
  return request(`/api/v1/reminders/${reminder.source}/${reminder.id}/reschedule`, accessToken, { scheduledAt });
}
