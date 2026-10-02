export type OccurrenceFrequency = "daily" | "weekly" | "monthly" | "yearly" | "custom";

type OccurrencePlan = {
  startsAt: string;
  endsAt: string | null;
  frequency: OccurrenceFrequency;
  intervalCount: number;
};

const maxOccurrencesPerPlan = 366;
const materializationHorizonDays = 366;

function addInterval(
  date: Date,
  frequency: Exclude<OccurrenceFrequency, "custom">,
  interval: number,
  anchorDay: number,
) {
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
  const finalDayOfMonth = new Date(Date.UTC(next.getUTCFullYear(), next.getUTCMonth() + 1, 0)).getUTCDate();
  next.setUTCDate(Math.min(anchorDay, finalDayOfMonth));
  return next;
}

/**
 * Materializes only the coming year of a plan. A later scheduled worker will
 * extend this rolling horizon for long-running plans, keeping the database
 * bounded while allowing plans such as a two-year rent agreement.
 */
export function buildUpcomingOccurrenceDates(
  plan: OccurrencePlan,
  now = new Date(),
) {
  if (plan.frequency === "custom") {
    return [];
  }

  const startsAt = new Date(plan.startsAt);
  const endsAt = plan.endsAt ? new Date(plan.endsAt) : null;
  const horizon = new Date(now);
  horizon.setUTCDate(horizon.getUTCDate() + materializationHorizonDays);
  const finalDate = endsAt && endsAt < horizon ? endsAt : horizon;
  const occurrences: string[] = [];
  let scheduledFor = startsAt;
  const anchorDay = startsAt.getUTCDate();

  while (scheduledFor < now) {
    scheduledFor = addInterval(scheduledFor, plan.frequency, plan.intervalCount, anchorDay);
  }

  while (scheduledFor <= finalDate && occurrences.length < maxOccurrencesPerPlan) {
    occurrences.push(scheduledFor.toISOString());
    scheduledFor = addInterval(scheduledFor, plan.frequency, plan.intervalCount, anchorDay);
  }

  return occurrences;
}
