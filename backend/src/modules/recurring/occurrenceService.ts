import type { CreateRecurringPlan } from "./recurringSchemas.js";

export type RecurrenceShape = Pick<CreateRecurringPlan, "startsAt" | "endsAt" | "frequency" | "intervalCount">;

const MAX_OCCURRENCES_PER_PLAN = 366;
const MATERIALIZATION_HORIZON_DAYS = 366;

function addInterval(date: Date, frequency: RecurrenceShape["frequency"], interval: number, anchorDay: number) {
  const next = new Date(date);
  if (frequency === "daily") {
    next.setUTCDate(next.getUTCDate() + interval);
    return next;
  }
  if (frequency === "weekly") {
    next.setUTCDate(next.getUTCDate() + interval * 7);
    return next;
  }
  const monthOffset = frequency === "monthly" ? interval : interval * 12;
  next.setUTCDate(1);
  next.setUTCMonth(next.getUTCMonth() + monthOffset);
  const finalDay = new Date(Date.UTC(next.getUTCFullYear(), next.getUTCMonth() + 1, 0)).getUTCDate();
  next.setUTCDate(Math.min(anchorDay, finalDay));
  return next;
}

/** Generates deterministic dates from a recurrence rule. The DB uniqueness key makes repeated materialization safe. */
export function buildRecurringOccurrences(plan: RecurrenceShape, now = new Date()) {
  const startsAt = new Date(plan.startsAt);
  const endsAt = plan.endsAt ? new Date(plan.endsAt) : null;
  const horizon = new Date(now);
  horizon.setUTCDate(horizon.getUTCDate() + MATERIALIZATION_HORIZON_DAYS);
  const finalDate = endsAt && endsAt < horizon ? endsAt : horizon;
  const occurrences: string[] = [];
  const anchorDay = startsAt.getUTCDate();
  let scheduledFor = startsAt;

  while (scheduledFor < now) scheduledFor = addInterval(scheduledFor, plan.frequency, plan.intervalCount, anchorDay);
  while (scheduledFor <= finalDate && occurrences.length < MAX_OCCURRENCES_PER_PLAN) {
    occurrences.push(scheduledFor.toISOString());
    scheduledFor = addInterval(scheduledFor, plan.frequency, plan.intervalCount, anchorDay);
  }
  return occurrences;
}

export function calendarWindow(now = new Date(), days = 30) {
  const to = new Date(now);
  to.setUTCDate(to.getUTCDate() + days);
  return { from: now.toISOString(), to: to.toISOString() };
}
