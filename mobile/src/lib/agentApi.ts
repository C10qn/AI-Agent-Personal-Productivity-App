export type AgentDraft = {
  title: string | null;
  description: string | null;
  planType: "payment" | "activity" | null;
  amount: number | null;
  currency: string | null;
  frequency: "daily" | "weekly" | "monthly" | "yearly" | "custom" | null;
  startsAt: string | null;
  endsAt: string | null;
  dueDay: number | null;
  reminderOffsets: number[];
  calendarSyncEnabled: boolean | null;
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
  source: "recurring" | "single";
  title: string;
  planType: "payment" | "activity" | "agent_task" | "task" | "appointment";
  amount: number | string | null;
  currency: string | null;
  dueDay: number | null;
  scheduledFor: string;
  effectiveFor: string;
  status: "scheduled" | "due" | "deferred";
};

export type DashboardData = {
  today: DashboardReminder[];
  upcoming: DashboardReminder[];
  savingsGoals: SavingsGoalSummary[];
};

export type RecurringPlan = {
  id: string;
  title: string;
  plan_type: "payment" | "activity" | "agent_task";
  amount: number | string | null;
  currency: string | null;
  frequency: "daily" | "weekly" | "monthly" | "yearly" | "custom";
  starts_at: string;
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

export type SavingsGoalSummary = {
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
  month: {
    start: string;
    end: string;
    totalsByCurrency: Array<{ currency: string; income: number; expenses: number; net: number }>;
  };
  savingsGoals: SavingsGoalSummary[];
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

const apiBaseUrl = process.env.EXPO_PUBLIC_API_BASE_URL?.replace(/\/$/, "");

function requireApiBaseUrl() {
  if (!apiBaseUrl) {
    throw new Error("EXPO_PUBLIC_API_BASE_URL is missing in mobile/.env.");
  }
  return apiBaseUrl;
}

async function request(path: string, accessToken: string, body: object, method = "POST") {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 60_000);

  try {
    const response = await fetch(`${requireApiBaseUrl()}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    const responseText = await response.text();
    const payload = (responseText ? JSON.parse(responseText) : {}) as Record<string, unknown>;
    if (!response.ok) {
      throw new Error(typeof payload.message === "string" ? payload.message : "Request failed.");
    }

    return payload;
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      throw new Error("The agent took too long to respond. Please try again.");
    }

    throw error;
  } finally {
    clearTimeout(timeoutId);
  }
}

export async function loadConversationMessages(accessToken: string) {
  const response = await fetch(`${requireApiBaseUrl()}/api/v1/agent/messages`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  const payload = (await response.json()) as { messages?: ConversationMessage[]; message?: string };

  if (!response.ok) {
    throw new Error(payload.message ?? "Conversation history could not be loaded.");
  }

  return payload.messages ?? [];
}

export async function loadDashboard(accessToken: string) {
  const response = await fetch(`${requireApiBaseUrl()}/api/v1/dashboard`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  const payload = (await response.json()) as Partial<DashboardData> & { message?: string };

  if (!response.ok) {
    throw new Error(payload.message ?? "Dashboard could not be loaded.");
  }

  return { today: payload.today ?? [], upcoming: payload.upcoming ?? [], savingsGoals: payload.savingsGoals ?? [] };
}

export async function loadRecurringPlans(accessToken: string) {
  const payload = await readRequest<{ plans?: RecurringPlan[] }>("/api/v1/recurring-plans", accessToken);
  return payload.plans ?? [];
}

async function readRequest<T>(path: string, accessToken: string) {
  const response = await fetch(`${requireApiBaseUrl()}${path}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  const payload = (await response.json()) as T & { message?: string };
  if (!response.ok) throw new Error(payload.message ?? "Request failed.");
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

export async function saveFinancialProfile(accessToken: string, availableBalance: number, currency = "MYR") {
  return request("/api/v1/finance/profile", accessToken, { availableBalance, currency }, "PUT");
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

export async function deleteFinancialTransaction(accessToken: string, transactionId: string) {
  return request(`/api/v1/financial-transactions/${transactionId}`, accessToken, {}, "DELETE");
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
  return request(`/api/v1/savings-goals/${goalId}`, accessToken, {}, "DELETE");
}

export async function askAgent(accessToken: string, message: string, draft: AgentDraft, oneTimeDraft: OneTimeItemDraft, savingsGoalDraft: SavingsGoalDraft, financialTransactionDraft: FinancialTransactionDraft) {
  return (await request("/api/v1/agent/intake", accessToken, { message, draft, oneTimeDraft, savingsGoalDraft, financialTransactionDraft })) as AgentResponse;
}

export async function confirmRecurringPlan(accessToken: string, draft: AgentDraft) {
  return request("/api/v1/agent/confirmations/recurring-plan", accessToken, {
    confirmed: true,
    draft,
  });
}

export async function confirmOccurrenceDeferral(accessToken: string, occurrenceId: string, deferDays: number) {
  return request("/api/v1/agent/confirmations/defer-occurrence", accessToken, {
    confirmed: true,
    occurrenceId,
    deferDays,
  });
}

export async function confirmOneTimeItem(accessToken: string, oneTimeDraft: OneTimeItemDraft) {
  return request("/api/v1/agent/confirmations/one-time-item", accessToken, {
    confirmed: true,
    draft: oneTimeDraft,
  });
}

export async function confirmSavingsGoal(accessToken: string, savingsGoalDraft: SavingsGoalDraft) {
  return request("/api/v1/agent/confirmations/savings-goal", accessToken, {
    confirmed: true,
    draft: savingsGoalDraft,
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

export async function deferDashboardReminder(
  accessToken: string,
  source: "recurring" | "single",
  id: string,
  deferDays: number,
) {
  return request(`/api/v1/reminders/${source}/${id}/defer`, accessToken, { deferDays });
}
