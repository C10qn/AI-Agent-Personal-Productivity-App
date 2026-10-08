import { Router } from "express";

import { summarizeSavingsGoal, type SavingsGoalRecord } from "../lib/finance.js";
import { createSupabaseClient } from "../lib/supabase.js";
import {
  type AuthenticatedRequest,
  requireAuthenticatedUser,
} from "../middleware/requireAuthenticatedUser.js";

export const dashboardRouter = Router();

export function malaysiaTodayWindow(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kuala_Lumpur",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const value = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((part) => part.type === type)?.value);
  const start = new Date(Date.UTC(value("year"), value("month") - 1, value("day") - 1, 16));
  const end = new Date(start);
  end.setUTCDate(end.getUTCDate() + 1);
  return { start: start.toISOString(), end: end.toISOString() };
}

dashboardRouter.get("/", requireAuthenticatedUser, async (request, response) => {
  const authenticatedRequest = request as AuthenticatedRequest;
  const client = createSupabaseClient(authenticatedRequest.auth.accessToken);
  const { start, end } = malaysiaTodayWindow();

  const { data: plans, error: plansError } = await client
    .from("recurring_plans")
    .select("id, title, plan_type, amount, currency, due_day, status")
    .eq("user_id", authenticatedRequest.auth.userId)
    .in("status", ["active", "paused"]);

  if (plansError) {
    response.status(500).json({ message: "Dashboard plans could not be loaded." });
    return;
  }

  const plansById = new Map((plans ?? []).map((plan) => [plan.id, plan]));
  const { data: occurrences, error: occurrencesError } = await client
    .from("plan_occurrences")
    .select("id, plan_id, scheduled_for, effective_for, status")
    .eq("user_id", authenticatedRequest.auth.userId)
    .in("status", ["scheduled", "due", "deferred"])
    .gte("effective_for", start)
    .order("effective_for", { ascending: true })
    .limit(100);

  if (occurrencesError) {
    response.status(500).json({ message: "Dashboard reminders could not be loaded." });
    return;
  }

  const reminders = (occurrences ?? []).flatMap((occurrence) => {
    const plan = plansById.get(occurrence.plan_id);
    return plan
      ? [{
          id: occurrence.id,
          source: "recurring" as const,
          title: plan.title,
          planType: plan.plan_type,
          amount: plan.amount,
          currency: plan.currency,
          dueDay: plan.due_day,
          scheduledFor: occurrence.scheduled_for,
          effectiveFor: occurrence.effective_for,
          status: occurrence.status,
        }]
      : [];
  });

  const { data: oneTimeItems, error: oneTimeItemsError } = await client
    .from("one_time_items")
    .select("id, title, item_type, scheduled_at, status")
    .eq("user_id", authenticatedRequest.auth.userId)
    .eq("status", "scheduled")
    .gte("scheduled_at", start)
    .order("scheduled_at", { ascending: true })
    .limit(100);

  if (oneTimeItemsError) {
    response.status(500).json({ message: "Dashboard one-time reminders could not be loaded." });
    return;
  }

  const oneTimeReminders = (oneTimeItems ?? []).map((item) => ({
    id: item.id,
    source: "single" as const,
    title: item.title,
    planType: item.item_type,
    amount: null,
    currency: null,
    dueDay: null,
    scheduledFor: item.scheduled_at,
    effectiveFor: item.scheduled_at,
    status: item.status,
  }));
  const allReminders = [...reminders, ...oneTimeReminders]
    .sort((left, right) => left.effectiveFor.localeCompare(right.effectiveFor));

  const { data: savingsGoals, error: savingsGoalsError } = await client
    .from("savings_goals")
    .select("id, title, target_amount, saved_amount, currency, monthly_contribution, target_date, description, reference_url, status")
    .eq("user_id", authenticatedRequest.auth.userId)
    .eq("status", "active")
    .order("created_at", { ascending: false })
    .limit(3);

  if (savingsGoalsError) {
    response.status(500).json({ message: "Dashboard savings goals could not be loaded." });
    return;
  }

  response.json({
    today: allReminders.filter((reminder) => reminder.effectiveFor < end),
    upcoming: allReminders.filter((reminder) => reminder.effectiveFor >= end),
    savingsGoals: (savingsGoals ?? []).map((goal) => summarizeSavingsGoal(goal as SavingsGoalRecord)),
  });
});
