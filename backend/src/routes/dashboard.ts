import { Router } from "express";

import { summarizeSavingsGoal, type SavingsGoalRecord } from "../lib/finance.js";
import { createSupabaseClient } from "../lib/supabase.js";
import { createScheduleRepository } from "../modules/schedule/scheduleRepository.js";
import { createScheduleService } from "../modules/schedule/scheduleService.js";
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

export function malaysiaCalendarDay(value: Date | string) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kuala_Lumpur",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date(value));
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((item) => item.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}

type DatedReminder = { effectiveFor: string; allDay?: boolean | null };

/**
 * All-day records belong to a Malaysia calendar date, not to a midnight
 * instant. Timed records still use the exact start/end boundary.
 */
export function isReminderOnMalaysiaDay(
  reminder: DatedReminder,
  start: string,
  end: string,
  day: string,
) {
  if (reminder.allDay) return malaysiaCalendarDay(reminder.effectiveFor) === day;
  const timestamp = new Date(reminder.effectiveFor).getTime();
  return timestamp >= new Date(start).getTime() && timestamp < new Date(end).getTime();
}

export function isReminderAfterMalaysiaDay(reminder: DatedReminder, end: string, day: string) {
  if (reminder.allDay) return malaysiaCalendarDay(reminder.effectiveFor) > day;
  return new Date(reminder.effectiveFor).getTime() >= new Date(end).getTime();
}

export function isAllDayItemOverdue(value: Date | string, today: string) {
  return malaysiaCalendarDay(value) < today;
}

function malaysiaDateParts(value: Date | string) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kuala_Lumpur",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(value));
  const part = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find((item) => item.type === type)?.value);
  return { year: part("year"), month: part("month"), day: part("day"), hour: part("hour") };
}

/** Produces a UTC timestamp for midnight in Malaysia without host-timezone leakage. */
function malaysiaMidnight(year: number, month: number, day: number) {
  return new Date(Date.UTC(year, month - 1, day - 1, 16));
}

function routineWindows(now: Date) {
  const { year, month, day } = malaysiaDateParts(now);
  const localDate = new Date(Date.UTC(year, month - 1, day));
  const daysSinceMonday = (localDate.getUTCDay() + 6) % 7;
  const weekStart = malaysiaMidnight(year, month, day - daysSinceMonday);
  const weekEnd = new Date(weekStart);
  weekEnd.setUTCDate(weekEnd.getUTCDate() + 7);
  const monthStart = malaysiaMidnight(year, month, 1);
  const monthEnd = malaysiaMidnight(year, month + 1, 1);
  return { weekStart: weekStart.toISOString(), weekEnd: weekEnd.toISOString(), monthStart: monthStart.toISOString(), monthEnd: monthEnd.toISOString() };
}

type RoutinePlan = { id: string; title: string; plan_type: string; status: string };
type Occurrence = { plan_id: string; effective_for: string; status: string };

export function summarizeRoutineProgress(plans: RoutinePlan[], occurrences: Occurrence[], start: string, end: string) {
  return plans.flatMap((plan) => {
    if (plan.plan_type !== "activity" || plan.status !== "active") return [];
    const period = occurrences.filter((occurrence) => occurrence.plan_id === plan.id
      && occurrence.effective_for >= start
      && occurrence.effective_for < end
      && ["scheduled", "due", "deferred", "completed", "paid"].includes(occurrence.status));
    if (period.length === 0) return [];
    return [{ planId: plan.id, title: plan.title, completed: period.filter((occurrence) => occurrence.status === "completed").length, scheduled: period.length }];
  });
}

dashboardRouter.get("/", requireAuthenticatedUser, async (request, response) => {
  const authenticatedRequest = request as AuthenticatedRequest;
  const client = createSupabaseClient(authenticatedRequest.auth.accessToken);
  const now = new Date();
  const { start, end } = malaysiaTodayWindow(now);
  const today = malaysiaCalendarDay(now);
  const localNow = malaysiaDateParts(now);
  const windows = routineWindows(now);
  const routineWindowStart = windows.weekStart < windows.monthStart ? windows.weekStart : windows.monthStart;

  const { data: plans, error: plansError } = await client
    .from("recurring_plans")
    .select("id, title, description, plan_type, amount, currency, due_day, duration_minutes, all_day, status")
    .eq("user_id", authenticatedRequest.auth.userId)
    .in("status", ["active", "paused", "cancelled"]);

  if (plansError) {
    response.status(500).json({ message: "Dashboard plans could not be loaded." });
    return;
  }

  // This query intentionally spans the current week and month so progress is
  // based on saved occurrences, never guessed from a recurrence rule.
  const { data: routineOccurrences, error: routineOccurrencesError } = await client
    .from("plan_occurrences")
    .select("plan_id, effective_for, status")
    .eq("user_id", authenticatedRequest.auth.userId)
    .in("status", ["scheduled", "due", "deferred", "completed", "paid"])
    .gte("effective_for", routineWindowStart)
    .lt("effective_for", windows.monthEnd);

  if (routineOccurrencesError) {
    response.status(500).json({ message: "Routine progress could not be loaded." });
    return;
  }

  // The dashboard and agent must see the same agenda. The shared service
  // combines one-time items, materialized recurring occurrences, and device
  // calendar imports under one consistent set of lifecycle rules.
  const agendaEnd = new Date(start);
  agendaEnd.setUTCDate(agendaEnd.getUTCDate() + 366);
  let allReminders;
  try {
    allReminders = await createScheduleService(
      createScheduleRepository(authenticatedRequest.auth.accessToken, authenticatedRequest.auth.userId),
    ).getAgenda({ from: start, to: agendaEnd.toISOString() });
  } catch {
    response.status(500).json({ message: "Dashboard agenda could not be loaded." });
    return;
  }

  // Only unfinished tasks are surfaced here. Past appointments and payments
  // are historical records, whereas a missed task is something the student
  // can still decide to complete or bring forward.
  const { data: overdueItems, error: overdueItemsError } = await client
    .from("one_time_items")
    .select("id, title, item_type, scheduled_at, all_day, status")
    .eq("user_id", authenticatedRequest.auth.userId)
    .eq("item_type", "task")
    .eq("status", "scheduled")
    .lt("scheduled_at", now.toISOString())
    .order("scheduled_at", { ascending: false })
    .limit(10);

  if (overdueItemsError) {
    response.status(500).json({ message: "Overdue tasks could not be loaded." });
    return;
  }

  // An all-day task has an internal date-time for storage, but not a real
  // deadline. Its Malaysia calendar day, rather than that midnight value,
  // determines whether it is overdue.
  const overdue = (overdueItems ?? [])
    .filter((item) => !item.all_day || isAllDayItemOverdue(item.scheduled_at, today))
    .map((item) => ({
    id: item.id,
    source: "single" as const,
    title: item.title,
    planType: item.item_type,
    amount: null,
    currency: null,
    dueDay: null,
    scheduledFor: item.scheduled_at,
    effectiveFor: item.scheduled_at,
    allDay: item.all_day,
    status: item.status,
    }));
  const isToday = (reminder: DatedReminder) => isReminderOnMalaysiaDay(reminder, start, end, today);
  const upcomingPayment = allReminders.find((reminder) => reminder.planType === "payment" && !["paid", "completed"].includes(reminder.status) && reminder.effectiveFor >= now.toISOString()) ?? null;
  const routinePlans = (plans ?? []) as RoutinePlan[];
  const routineOccurrencesForPeriod = (routineOccurrences ?? []) as Occurrence[];
  const completedToday = allReminders.filter((reminder) => isToday(reminder) && ["completed", "paid"].includes(reminder.status)).length;
  const unfinishedToday = allReminders.filter((reminder) => isToday(reminder) && !["completed", "paid"].includes(reminder.status)).length;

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
    today: allReminders.filter(isToday),
    upcoming: allReminders.filter((reminder) => isReminderAfterMalaysiaDay(reminder, end, today)),
    overdue,
    savingsGoals: (savingsGoals ?? []).map((goal) => summarizeSavingsGoal(goal as SavingsGoalRecord)),
    routineProgress: {
      weekly: summarizeRoutineProgress(routinePlans, routineOccurrencesForPeriod, windows.weekStart, windows.weekEnd),
      monthly: summarizeRoutineProgress(routinePlans, routineOccurrencesForPeriod, windows.monthStart, windows.monthEnd),
    },
    upcomingPayment,
    endOfDayReview: localNow.hour >= 19 && completedToday + unfinishedToday > 0 ? { completed: completedToday, unfinished: unfinishedToday } : null,
  });
});
