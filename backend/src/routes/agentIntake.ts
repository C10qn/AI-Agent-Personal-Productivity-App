import { Router } from "express";
import { z } from "zod";

import {
  agentDraftSchema,
  createAgentIntakeResponse,
  emptyAgentDraft,
  emptyFinancialTransactionDraft,
  emptySavingsGoalDraft,
  financialTransactionDraftSchema,
  emptyOneTimeItemDraft,
  oneTimeItemDraftSchema,
  savingsGoalDraftSchema,
  type SelectedSearchResult,
} from "../lib/agentIntake.js";
import { isExplicitWebSearchRequest, routeAgentMessage } from "../lib/agentRouter.js";
import { createWebBriefing, type WebSearchResult } from "../lib/webSearch.js";
import { malaysiaMonthWindow, summarizeMonthlyTransactions } from "../lib/finance.js";
import { storeShortLivedConversation } from "./agentMessages.js";
import { createSupabaseClient } from "../lib/supabase.js";
import {
  type AuthenticatedRequest,
  requireAuthenticatedUser,
} from "../middleware/requireAuthenticatedUser.js";

const agentIntakeRequestSchema = z.object({
  message: z.string().trim().min(1).max(2_000),
  draft: agentDraftSchema.optional(),
  oneTimeDraft: oneTimeItemDraftSchema.optional(),
  savingsGoalDraft: savingsGoalDraftSchema.optional(),
  financialTransactionDraft: financialTransactionDraftSchema.optional(),
});

export const agentIntakeRouter = Router();

function isAgentDemoMode() {
  return process.env.NODE_ENV !== "production" && process.env.AI_AGENT_DEMO_MODE === "true";
}

export function selectedSearchResultFromMessage(message: string, results: WebSearchResult[]): SelectedSearchResult | null {
  const ordinal = message.match(/\b(?:result\s*)?(first|second|third|fourth|fifth|1st|2nd|3rd|4th|5th|[1-5])\s*(?:one|result)?\b/i)?.[1]?.toLowerCase();
  const positions: Record<string, number> = { first: 0, "1st": 0, "1": 0, second: 1, "2nd": 1, "2": 1, third: 2, "3rd": 2, "3": 2, fourth: 3, "4th": 3, "4": 3, fifth: 4, "5th": 4, "5": 4 };
  if (ordinal && results[positions[ordinal]]) return results[positions[ordinal]];

  const normalizedMessage = message.toLowerCase();
  const namedResult = results.find((result) => result.title.toLowerCase().split(/\W+/).filter((word) => word.length > 3).some((word) => normalizedMessage.includes(word)));
  if (namedResult) return namedResult;

  // A phrase such as “save for this” immediately after a search refers to
  // the newest research topic. Search history is already restricted to its
  // latest result set, so the first result is a safe reference anchor.
  return /\b(?:this|that|it|there)\b/i.test(message) ? results[0] ?? null : null;
}

export function hasPendingOneTimeIntake(draft: { title: string | null; scheduledAt: string | null; notes: string | null }) {
  return Boolean(draft.title && draft.scheduledAt && draft.notes === null);
}

/**
 * A model can extract some notes before it has finished asking its natural
 * follow-up question. The conversation, rather than the partially filled
 * draft, is therefore the reliable signal that the next user message is a
 * reply to a planning question.
 */
export function hasPendingProductivityFollowUp(conversation: Array<{ role: "user" | "agent"; content: string }>) {
  const lastAgentMessage = [...conversation].reverse().find((message) => message.role === "agent")?.content ?? "";
  return /(?:would you like to add|could you (?:share|tell me)|what is (?:the|this).+(?:for|about)|where (?:will|is)|details? (?:such as|about)|which .+(?:reminder|plan)|when (?:would|should|is))/i.test(lastAgentMessage);
}

export function asksForTodaySchedule(message: string) {
  return /\b(?:what|which).*(?:reminders?|plans?|things?|schedule|appointments?|activities).*(?:today|for today)\b|\bwhat do i have today\b/i.test(message);
}

export function asksForFinanceSummary(message: string) {
  return /\b(?:how much|what).*(?:spend|spent|expenses?|income|earn|earned|received)\b|\b(?:my|this month'?s?)\s+(?:spending|expenses?|income)\b/i.test(message);
}

function requestedTransactionType(message: string) {
  return /\b(?:income|earn|earned|received)\b/i.test(message) && !/\b(?:spend|spent|expense)\b/i.test(message)
    ? "income" as const
    : "expense" as const;
}

function requestedCategory(message: string) {
  return message.match(/\bon\s+([\p{L}\p{N} &'/-]+?)(?=\s+(?:this|for|in)\s+month\b|[?!.]*$)/iu)?.[1]?.trim() ?? null;
}

export function buildFinanceSummaryAnswer(
  message: string,
  transactions: Array<{ transaction_type: "income" | "expense"; amount: number | string; currency: string; category: string | null }>,
) {
  const transactionType = requestedTransactionType(message);
  const category = requestedCategory(message);
  const matchingTransactions = transactions.filter((transaction) => (
    transaction.transaction_type === transactionType
    && (!category || transaction.category?.toLowerCase() === category.toLowerCase())
  ));
  const totals = summarizeMonthlyTransactions(matchingTransactions).map((total) => (
    transactionType === "income"
      ? { currency: total.currency, amount: total.income }
      : { currency: total.currency, amount: total.expenses }
  )).filter((total) => total.amount > 0);
  const subject = category ? `${category} ${transactionType === "income" ? "income" : "spending"}` : transactionType === "income" ? "income" : "spending";

  if (totals.length === 0) return `You do not have any recorded ${subject} for this month.`;
  return `Your recorded ${subject} for this month:\n\n${totals.map((total) => `${total.currency} ${total.amount.toLocaleString("en-MY", { maximumFractionDigits: 2 })}`).join("\n")}`;
}

function malaysiaDayKey(value: string | Date) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kuala_Lumpur",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date(value));
  return ["year", "month", "day"].map((type) => parts.find((part) => part.type === type)?.value).join("-");
}

function malaysiaTime(value: string) {
  return new Intl.DateTimeFormat("en-MY", {
    timeZone: "Asia/Kuala_Lumpur",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(value)).replace(/\b(am|pm)\b/g, (period) => period.toUpperCase());
}

export function buildTodayScheduleAnswer(
  occurrences: Array<{ title: string; effectiveFor: string }>,
  reminders: Array<{ title: string; scheduledAt: string }>,
  now = new Date(),
) {
  const today = malaysiaDayKey(now);
  const items = [
    ...occurrences
      .filter((occurrence) => malaysiaDayKey(occurrence.effectiveFor) === today)
      .map((occurrence) => ({ title: occurrence.title, at: occurrence.effectiveFor })),
    ...reminders
      .filter((reminder) => malaysiaDayKey(reminder.scheduledAt) === today)
      .map((reminder) => ({ title: reminder.title, at: reminder.scheduledAt })),
  ].sort((left, right) => left.at.localeCompare(right.at));

  if (items.length === 0) return "You do not have any reminders or scheduled activities for today.";

  const agenda = items.map((item) => `${malaysiaTime(item.at)}\n${item.title}`).join("\n\n");
  return `Your schedule for today:\n\n${agenda}`;
}

agentIntakeRouter.post("/", (request, response, next) => {
  if (isAgentDemoMode()) {
    next();
    return;
  }

  requireAuthenticatedUser(request, response, next);
}, async (request, response) => {
  const parsed = agentIntakeRequestSchema.safeParse(request.body);

  if (!parsed.success) {
    response.status(400).json({
      message: "The agent message or draft is invalid.",
      issues: parsed.error.flatten(),
    });
    return;
  }

  let existingPlans: Array<{
    id: string;
    title: string;
    plan_type: string;
    frequency: string;
    starts_at: string;
    ends_at: string | null;
    amount: number | string | null;
    currency: string | null;
    due_day: number | null;
  }> = [];
  let eligibleOccurrences: Array<{
    id: string;
    title: string;
    planType: string;
    scheduledFor: string;
    effectiveFor: string;
    status: string;
    dueDay: number | null;
  }> = [];
  let eligibleSingleReminders: Array<{
    id: string;
    title: string;
    scheduledAt: string;
    status: string;
  }> = [];
  let recentConversation: Array<{
    role: "user" | "agent";
    content: string;
    createdAt: string;
  }> = [];
  let recentSearchResults: WebSearchResult[] = [];
  let previousReminderDetails: Array<{
    title: string;
    itemType: "task" | "appointment" | "payment";
    notes: string;
    scheduledAt: string;
  }> = [];
  let monthlyFinanceTransactions: Array<{
    transaction_type: "income" | "expense";
    amount: number | string;
    currency: string;
    category: string | null;
  }> = [];

  if (!isAgentDemoMode()) {
    const authenticatedRequest = request as AuthenticatedRequest;
    const { data, error: plansError } = await createSupabaseClient(
      authenticatedRequest.auth.accessToken,
    )
      .from("recurring_plans")
      .select("id, title, plan_type, frequency, starts_at, ends_at, amount, currency, due_day")
      .eq("user_id", authenticatedRequest.auth.userId)
      .in("status", ["active", "paused"])
      .order("starts_at", { ascending: false })
      .limit(20);

    if (plansError) {
      response.status(500).json({ message: "Existing recurring plans could not be loaded." });
      return;
    }

    existingPlans = data ?? [];

    // Use a 48-hour window so a user's local "today" is included even when
    // their plan is stored at midnight in a non-UTC timezone.
    const now = new Date();
    const occurrenceWindowStart = new Date(now);
    occurrenceWindowStart.setUTCDate(occurrenceWindowStart.getUTCDate() - 1);
    const occurrenceWindowEnd = new Date(now);
    occurrenceWindowEnd.setUTCDate(occurrenceWindowEnd.getUTCDate() + 1);
    const plansById = new Map(existingPlans.map((plan) => [plan.id, plan]));
    const { data: occurrences, error: occurrencesError } = await createSupabaseClient(
      authenticatedRequest.auth.accessToken,
    )
      .from("plan_occurrences")
      .select("id, plan_id, scheduled_for, effective_for, status")
      .eq("user_id", authenticatedRequest.auth.userId)
      .in("status", ["scheduled", "due"])
      .gte("effective_for", occurrenceWindowStart.toISOString())
      .lt("effective_for", occurrenceWindowEnd.toISOString())
      .order("effective_for", { ascending: true });

    if (occurrencesError) {
      response.status(500).json({ message: "Eligible plan occurrences could not be loaded." });
      return;
    }

    eligibleOccurrences = (occurrences ?? []).flatMap((occurrence) => {
      const plan = plansById.get(occurrence.plan_id);
      return plan
        ? [{
            id: occurrence.id,
            title: plan.title,
            planType: plan.plan_type,
            scheduledFor: occurrence.scheduled_for,
            effectiveFor: occurrence.effective_for,
            status: occurrence.status,
            dueDay: plan.due_day,
          }]
        : [];
    });

    const { data: singleReminders, error: singleRemindersError } = await createSupabaseClient(
      authenticatedRequest.auth.accessToken,
    )
      .from("one_time_items")
      .select("id, title, scheduled_at, status")
      .eq("user_id", authenticatedRequest.auth.userId)
      .eq("status", "scheduled")
      .gte("scheduled_at", occurrenceWindowStart.toISOString())
      .lt("scheduled_at", occurrenceWindowEnd.toISOString())
      .order("scheduled_at", { ascending: true });

    if (singleRemindersError) {
      response.status(500).json({ message: "Eligible reminders could not be loaded." });
      return;
    }

    eligibleSingleReminders = (singleReminders ?? []).map((reminder) => ({
      id: reminder.id,
      title: reminder.title,
      scheduledAt: reminder.scheduled_at,
      status: reminder.status,
    }));

    const { data: storedMessages, error: historyError } = await createSupabaseClient(
      authenticatedRequest.auth.accessToken,
    )
      .from("agent_conversation_messages")
      .select("role, content, created_at, metadata")
      .eq("user_id", authenticatedRequest.auth.userId)
      .gte("expires_at", new Date().toISOString())
      .order("created_at", { ascending: true });

    if (historyError) {
      // History is optional. For example, the database migration may not have
      // been applied yet; core agent actions must still be available.
      console.warn("Recent conversation could not be loaded for agent context.");
    } else {
      recentConversation = (storedMessages ?? []).map((storedMessage) => ({
        role: storedMessage.role as "user" | "agent",
        content: storedMessage.content,
        createdAt: storedMessage.created_at,
      }));
      // Only the newest search results are candidates for a phrase such as
      // “the second one”; this avoids linking a new plan to an old search.
      const latestSearchMessage = [...(storedMessages ?? [])].reverse().find((storedMessage) => {
        const metadata = storedMessage.metadata as { searchResults?: unknown } | null | undefined;
        const searchResults = metadata?.searchResults;
        return Array.isArray(searchResults) && searchResults.length > 0;
      });
      const latestMetadata = latestSearchMessage?.metadata as { searchResults?: WebSearchResult[] } | null | undefined;
      const searchResults = latestMetadata?.searchResults;
      recentSearchResults = Array.isArray(searchResults) ? searchResults : [];
    }

    const { data: savedReminders, error: savedRemindersError } = await createSupabaseClient(
      authenticatedRequest.auth.accessToken,
    )
      .from("one_time_items")
      .select("title, item_type, notes, scheduled_at")
      .eq("user_id", authenticatedRequest.auth.userId)
      .not("notes", "is", null)
      .order("scheduled_at", { ascending: false })
      .limit(40);

    if (savedRemindersError) {
      // Reusing details is optional; new reminders must still work if this
      // table or its migration is not available yet.
      console.warn("Previous reminder details could not be loaded for agent context.");
    } else {
      previousReminderDetails = (savedReminders ?? []).flatMap((reminder) => (
        reminder.notes && ["task", "appointment", "payment"].includes(reminder.item_type)
          ? [{
              title: reminder.title,
              itemType: reminder.item_type as "task" | "appointment" | "payment",
              notes: reminder.notes,
              scheduledAt: reminder.scheduled_at,
            }]
          : []
      ));
    }

    if (asksForFinanceSummary(parsed.data.message)) {
      const { start, end } = malaysiaMonthWindow();
      const { data: financeTransactions, error: financeTransactionsError } = await createSupabaseClient(
        authenticatedRequest.auth.accessToken,
      )
        .from("financial_transactions")
        .select("transaction_type, amount, currency, category")
        .eq("user_id", authenticatedRequest.auth.userId)
        .gte("occurred_at", start)
        .lt("occurred_at", end);

      if (financeTransactionsError) {
        response.status(500).json({ message: "Your recorded financial information could not be loaded." });
        return;
      }
      monthlyFinanceTransactions = financeTransactions ?? [];
    }
  }

  if (!isAgentDemoMode()) {
    const authenticatedRequest = request as AuthenticatedRequest;
    try {
      // Store the user's turn first so manually entered messages and option
      // selections are retained even when the AI provider later fails.
      await storeShortLivedConversation(authenticatedRequest.auth.accessToken, authenticatedRequest.auth.userId, [
        { role: "user", content: parsed.data.message },
      ]);
    } catch {
      // Conversation history is optional and must not block the agent.
    }
  }

  try {
    if (asksForFinanceSummary(parsed.data.message)) {
      const agentResponse = {
        action: "answer_conversation" as const,
        question: buildFinanceSummaryAnswer(parsed.data.message, monthlyFinanceTransactions),
        field: null,
        options: [],
        allowFreeText: true,
        occurrenceId: null,
        reminderSource: null,
        deferDays: null,
        draft: parsed.data.draft ?? emptyAgentDraft,
        oneTimeDraft: parsed.data.oneTimeDraft ?? emptyOneTimeItemDraft,
        savingsGoalDraft: parsed.data.savingsGoalDraft ?? emptySavingsGoalDraft,
      };

      if (!isAgentDemoMode()) {
        const authenticatedRequest = request as AuthenticatedRequest;
        try {
          await storeShortLivedConversation(authenticatedRequest.auth.accessToken, authenticatedRequest.auth.userId, [
            { role: "agent", content: agentResponse.question },
          ]);
        } catch {
          // The database answer remains useful when short-lived history is unavailable.
        }
      }

      response.json(agentResponse);
      return;
    }

    if (asksForTodaySchedule(parsed.data.message)) {
      const agentResponse = {
        action: "answer_conversation" as const,
        question: buildTodayScheduleAnswer(eligibleOccurrences, eligibleSingleReminders),
        field: null,
        options: [],
        allowFreeText: true,
        occurrenceId: null,
        reminderSource: null,
        deferDays: null,
        draft: parsed.data.draft ?? emptyAgentDraft,
        oneTimeDraft: parsed.data.oneTimeDraft ?? emptyOneTimeItemDraft,
        savingsGoalDraft: parsed.data.savingsGoalDraft ?? emptySavingsGoalDraft,
        financialTransactionDraft: parsed.data.financialTransactionDraft ?? emptyFinancialTransactionDraft,
      };

      if (!isAgentDemoMode()) {
        const authenticatedRequest = request as AuthenticatedRequest;
        try {
          await storeShortLivedConversation(authenticatedRequest.auth.accessToken, authenticatedRequest.auth.userId, [
            { role: "agent", content: agentResponse.question },
          ]);
        } catch {
          // Schedule data is still useful if temporary conversation storage is unavailable.
        }
      }

      response.json(agentResponse);
      return;
    }

    const selectedSearchResult = selectedSearchResultFromMessage(parsed.data.message, recentSearchResults);
    // A reply to an in-progress reminder belongs to that reminder, even when
    // it mentions a real place that would otherwise be worth searching. A
    // clear live-information request, however, starts a new web-search turn.
    const explicitWebSearch = isExplicitWebSearchRequest(parsed.data.message);
    const route = !explicitWebSearch && (
      selectedSearchResult
      || hasPendingOneTimeIntake(parsed.data.oneTimeDraft ?? emptyOneTimeItemDraft)
      || hasPendingProductivityFollowUp(recentConversation)
    )
      ? "productivity"
      : explicitWebSearch ? "web_search" : await routeAgentMessage(parsed.data.message);

    if (route === "web_search") {
      const briefing = await createWebBriefing(parsed.data.message);
      const agentResponse = {
        action: "ask_question" as const,
        question: `${briefing.summary}\n\nI can use this information if you want to add it to your plans, calendar, or savings goal.`,
        field: null,
        options: [],
        allowFreeText: true,
        occurrenceId: null,
        reminderSource: null,
        deferDays: null,
        draft: parsed.data.draft ?? emptyAgentDraft,
        oneTimeDraft: parsed.data.oneTimeDraft ?? emptyOneTimeItemDraft,
        sources: briefing.sources,
        searchResults: briefing.results,
      };

      if (!isAgentDemoMode()) {
        const authenticatedRequest = request as AuthenticatedRequest;
        try {
          await storeShortLivedConversation(authenticatedRequest.auth.accessToken, authenticatedRequest.auth.userId, [
            { role: "agent", content: briefing.summary, sources: briefing.sources, searchResults: briefing.results },
          ]);
        } catch {
          // Search remains useful even while short-lived history is unavailable.
        }
      }

      response.json(agentResponse);
      return;
    }

    const agentResponse = await createAgentIntakeResponse({
      message: parsed.data.message,
      draft: parsed.data.draft ?? emptyAgentDraft,
      oneTimeDraft: parsed.data.oneTimeDraft ?? emptyOneTimeItemDraft,
      savingsGoalDraft: parsed.data.savingsGoalDraft ?? emptySavingsGoalDraft,
      financialTransactionDraft: parsed.data.financialTransactionDraft ?? emptyFinancialTransactionDraft,
      existingPlans,
      eligibleOccurrences,
      eligibleSingleReminders,
      recentConversation,
      previousReminderDetails,
      selectedSearchResult,
    });

    if (!isAgentDemoMode() && ![
      "propose_one_time_item",
      "propose_recurring_plan",
      "propose_savings_goal",
      "propose_financial_transaction",
      "propose_defer_occurrence",
    ].includes(agentResponse.action)) {
      // Automatic actions write their own human-facing success message after
      // persistence. Do not retain an internal “ready to save” message.
      const authenticatedRequest = request as AuthenticatedRequest;
      try {
        await storeShortLivedConversation(authenticatedRequest.auth.accessToken, authenticatedRequest.auth.userId, [
          { role: "agent", content: agentResponse.question },
        ]);
      } catch {
        // History is a convenience only. It must never prevent a valid agent response.
      }
    }

    response.json(agentResponse);
  } catch (error) {
    const message = error instanceof Error ? error.message : "The agent is unavailable.";
    if (process.env.DEBUG_AGENT_OUTPUT === "true") {
      // Development-only diagnostics identify whether the provider rejected,
      // timed out, or malformed a response without exposing secrets to users.
      console.warn("Agent intake provider failure.", { message });
    }
    const unavailableConfiguration = message.endsWith("is not configured.") || message.startsWith("AI_PROVIDER must");
    const noCredits = message.includes("OpenAI request failed with status 429.");
    const timedOut = message === "OpenRouter request timed out.";
    const invalidProviderOutput = message === "OpenRouter returned an invalid agent response.";
    const webSearchConfiguration = [
      "OPENAI_API_KEY is not configured.",
      "FIRECRAWL_API_KEY is not configured.",
      "OPENROUTER_API_KEY is not configured.",
      "OPENROUTER_MODEL is not configured.",
    ].includes(message) || message.startsWith("WEB_SEARCH_PROVIDER must");
    const webSearchNoCredits = message.includes("OpenAI web search failed with status 429.") || message.includes("Firecrawl search failed with status 429.");

    response.status(timedOut ? 504 : unavailableConfiguration || noCredits || webSearchConfiguration || webSearchNoCredits ? 503 : 502).json({
      message: webSearchNoCredits
        ? "The web-search provider has no credits remaining. Add credits, then try again."
        : webSearchConfiguration
          ? "Web search is not configured yet. Add the selected provider's key to backend/.env, then restart the backend."
        : noCredits
        ? "The OpenAI API account has no credits remaining. Add API credits, then try again."
        : timedOut
          ? "The AI provider took too long to respond. Please try again."
          : invalidProviderOutput
            ? "The selected free AI model returned an invalid reply. Please try again."
        : unavailableConfiguration
          ? "The selected AI provider is not configured on the server."
          : "The agent could not respond right now.",
    });
  }
});
