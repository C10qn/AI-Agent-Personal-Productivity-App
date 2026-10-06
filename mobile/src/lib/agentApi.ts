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
  action: "ask_question" | "propose_recurring_plan" | "propose_one_time_item" | "propose_defer_occurrence" | "answer_conversation" | "cannot_help";
  question: string;
  field: string | null;
  options: Array<{ label: string; value: string }>;
  allowFreeText: boolean;
  occurrenceId: string | null;
  reminderSource?: "recurring" | "single" | null;
  deferDays: number | null;
  draft: AgentDraft;
  oneTimeDraft: OneTimeItemDraft;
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
};

const apiBaseUrl = process.env.EXPO_PUBLIC_API_BASE_URL?.replace(/\/$/, "");

function requireApiBaseUrl() {
  if (!apiBaseUrl) {
    throw new Error("EXPO_PUBLIC_API_BASE_URL is missing in mobile/.env.");
  }
  return apiBaseUrl;
}

async function request(path: string, accessToken: string, body: object) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 60_000);

  try {
    const response = await fetch(`${requireApiBaseUrl()}${path}`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    const payload = (await response.json()) as Record<string, unknown>;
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

  return { today: payload.today ?? [], upcoming: payload.upcoming ?? [] };
}

export async function askAgent(accessToken: string, message: string, draft: AgentDraft, oneTimeDraft: OneTimeItemDraft) {
  return (await request("/api/v1/agent/intake", accessToken, { message, draft, oneTimeDraft })) as AgentResponse;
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
