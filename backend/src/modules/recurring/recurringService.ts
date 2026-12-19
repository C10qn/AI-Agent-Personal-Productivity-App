import { ApplicationError, ResourceNotFoundError } from "../../shared/errors/applicationError.js";

import { buildRecurringOccurrences, calendarWindow } from "./occurrenceService.js";
import type { RecurringRepository } from "./recurringRepository.js";
import { createRecurringPlanSchema, type CreateRecurringPlan, type CreateScheduledAgentTask, type UpdateRecurringPlan } from "./recurringSchemas.js";

export type RecurringService = ReturnType<typeof createRecurringService>;

function databaseFailure(operation: string, cause: { message: string } | null) {
  return new ApplicationError("RECURRING_DATABASE_ERROR", `The ${operation} could not be completed.`, 500, {
    ...(process.env.NODE_ENV === "production" ? {} : { databaseMessage: cause?.message }),
  });
}

function databasePlanToInput(plan: Record<string, unknown>): CreateRecurringPlan {
  return createRecurringPlanSchema.parse({
    title: plan.title,
    description: plan.description,
    planType: plan.plan_type,
    amount: plan.amount === null ? null : Number(plan.amount),
    currency: plan.currency,
    frequency: plan.frequency,
    intervalCount: plan.interval_count,
    startsAt: plan.starts_at,
    durationMinutes: plan.duration_minutes,
    allDay: plan.all_day,
    endsAt: plan.ends_at,
    dueDay: plan.due_day,
    timezone: plan.timezone,
    reminderOffsets: plan.reminder_offsets,
    calendarSyncEnabled: plan.calendar_sync_enabled,
  });
}

function sameOptionalInstant(left: string | null, right: string | null) {
  if (left === null || right === null) return left === right;
  return new Date(left).getTime() === new Date(right).getTime();
}

/** Only recurrence-rule edits require replacing generated occurrences. */
export function hasRecurrenceRuleChanged(current: CreateRecurringPlan, next: CreateRecurringPlan) {
  return current.frequency !== next.frequency
    || current.intervalCount !== next.intervalCount
    || new Date(current.startsAt).getTime() !== new Date(next.startsAt).getTime()
    || !sameOptionalInstant(current.endsAt, next.endsAt);
}

function isActionableOccurrence(occurrence: Record<string, unknown>) {
  return ["scheduled", "due", "deferred"].includes(String(occurrence.status));
}

/** Business lifecycle for recurring plans and their generated occurrences. */
export function createRecurringService(repository: RecurringRepository) {
  async function getPlan(id: string) {
    const { data, error } = await repository.findPlan(id);
    if (error) throw databaseFailure("recurring plan retrieval", error);
    if (!data) throw new ResourceNotFoundError("Recurring plan");
    return data as Record<string, unknown>;
  }

  async function materialize(plan: Record<string, unknown>, now = new Date(), restoreSuperseded = false) {
    const planInput = databasePlanToInput(plan);
    const occurrenceDates = buildRecurringOccurrences(planInput, now);
    if (restoreSuperseded) {
      const restored = await repository.restoreSupersededOccurrences(String(plan.id), occurrenceDates);
      if (restored.error) throw databaseFailure("superseded occurrence restoration", restored.error);
    }
    const { error } = await repository.insertOccurrences(String(plan.id), occurrenceDates);
    if (error) throw databaseFailure("recurring occurrence creation", error);
    return occurrenceDates.length;
  }

  return {
    getPlan,

    async listPlans(status?: string) {
      const { data, error } = await repository.listPlans(status);
      if (error) throw databaseFailure("recurring plan retrieval", error);
      return data ?? [];
    },

    async createPlan(input: CreateRecurringPlan, now = new Date()) {
      const { data, error } = await repository.createPlan(input);
      if (error || !data) throw databaseFailure("recurring plan creation", error);
      const occurrenceCount = await materialize(data as Record<string, unknown>, now);
      return { plan: data, occurrenceCount };
    },

    async updatePlan(id: string, update: UpdateRecurringPlan, now = new Date()) {
      const current = await getPlan(id);
      // Re-validate the merged state: a partial edit must not turn a valid
      // payment plan into one without an amount or currency.
      const currentInput = databasePlanToInput(current);
      const merged = createRecurringPlanSchema.parse({ ...currentInput, ...update });
      const { data, error } = await repository.updatePlan(id, merged);
      if (error || !data) throw databaseFailure("recurring plan update", error);

      const recurrenceChanged = hasRecurrenceRuleChanged(currentInput, merged);
      if (recurrenceChanged) {
        const superseded = await repository.supersedeFutureOccurrences(id, now.toISOString());
        if (superseded.error) throw databaseFailure("future occurrence update", superseded.error);
      }
      const occurrences = await materialize(data as Record<string, unknown>, now, recurrenceChanged);
      const sync = await repository.markPlanOccurrencesForCalendarUpdate(id, now.toISOString());
      if (sync.error) throw databaseFailure("calendar sync update", sync.error);
      return { plan: data, occurrenceCount: occurrences };
    },

    async pausePlan(id: string) {
      await getPlan(id);
      const { data, error } = await repository.updatePlan(id, { status: "paused" });
      if (error || !data) throw databaseFailure("recurring plan pause", error);
      return data;
    },

    async resumePlan(id: string, now = new Date()) {
      const { data, error } = await repository.updatePlan(id, { status: "active" });
      if (error || !data) throw databaseFailure("recurring plan resume", error);
      const occurrenceCount = await materialize(data as Record<string, unknown>, now);
      // A paused plan may have had its device events deleted. Re-queue its
      // upcoming occurrences so the mobile calendar can recreate them.
      const sync = await repository.markPlanOccurrencesForCalendarUpdate(id, now.toISOString());
      if (sync.error) throw databaseFailure("calendar sync resume", sync.error);
      return { plan: data, occurrenceCount };
    },

    async cancelPlan(id: string, now = new Date()) {
      await getPlan(id);
      const { data, error } = await repository.updatePlan(id, { status: "cancelled" });
      if (error || !data) throw databaseFailure("recurring plan cancellation", error);
      const cancelled = await repository.deleteFutureOccurrences(id, now.toISOString());
      if (cancelled.error) throw databaseFailure("future occurrence cancellation", cancelled.error);
      return data;
    },

    async listOccurrences(planId: string) {
      await getPlan(planId);
      const { data, error } = await repository.listOccurrences(planId);
      if (error) throw databaseFailure("recurring occurrence retrieval", error);
      return data ?? [];
    },

    async listActionableOccurrences(planId: string) {
      await getPlan(planId);
      const { data, error } = await repository.listActionableOccurrences(planId);
      if (error) throw databaseFailure("recurring occurrence retrieval", error);
      // Keep this boundary defensive: a cancelled instance is historical data,
      // never an occurrence that an assistant may offer to change.
      return (data ?? []).filter((occurrence) => isActionableOccurrence(occurrence as Record<string, unknown>));
    },

    async completeOccurrence(occurrenceId: string) {
      const { data, error } = await repository.updateOccurrence(occurrenceId, { status: "completed", completed_at: new Date().toISOString(), calendar_sync_status: "pending_delete" });
      if (error) throw databaseFailure("recurring occurrence completion", error);
      if (!data) throw new ResourceNotFoundError("Recurring occurrence");
      return data;
    },

    async cancelOccurrence(occurrenceId: string) {
      const { data, error } = await repository.updateOccurrence(occurrenceId, {
        status: "cancelled", calendar_sync_status: "pending_delete",
      });
      if (error) throw databaseFailure("recurring occurrence cancellation", error);
      if (!data) throw new ResourceNotFoundError("Recurring occurrence");
      return data;
    },

    async markPaidOccurrence(occurrenceId: string, amount: number | null) {
      // The RPC keeps the occurrence status and recorded expense consistent:
      // either both changes commit, or neither does.
      const { data, error } = await repository.markPaymentOccurrencePaid(occurrenceId, amount);
      if (error) throw databaseFailure("recurring payment completion", error);
      if (!data) throw new ResourceNotFoundError("Recurring occurrence");
      return data;
    },

    async deferOccurrence(occurrenceId: string, deferDays: number) {
      const { data: current, error: loadError } = await repository.findOccurrence(occurrenceId);
      if (loadError) throw databaseFailure("recurring occurrence retrieval", loadError);
      if (!current) throw new ResourceNotFoundError("Recurring occurrence");
      const effectiveFor = new Date(current.effective_for);
      effectiveFor.setUTCDate(effectiveFor.getUTCDate() + deferDays);
      const { data, error } = await repository.updateOccurrence(occurrenceId, {
        status: "deferred", effective_for: effectiveFor.toISOString(), calendar_sync_status: "pending",
      });
      if (error || !data) throw databaseFailure("recurring occurrence deferral", error);
      return data;
    },

    async rescheduleOccurrence(occurrenceId: string, effectiveFor: string) {
      const { data, error } = await repository.updateOccurrence(occurrenceId, {
        status: "deferred", effective_for: effectiveFor, calendar_sync_status: "pending",
      });
      if (error || !data) throw databaseFailure("recurring occurrence reschedule", error);
      return data;
    },

    async createScheduledAgentTask(input: CreateScheduledAgentTask, now = new Date()) {
      const result = await this.createPlan({
        title: input.title,
        description: input.instructions,
        planType: "agent_task",
        amount: null,
        currency: null,
        frequency: input.frequency,
        intervalCount: input.intervalCount,
        startsAt: input.startsAt,
        durationMinutes: 60,
        allDay: false,
        endsAt: input.endsAt,
        dueDay: null,
        timezone: input.timezone,
        reminderOffsets: [],
        calendarSyncEnabled: false,
      }, now);
      const { data: settings, error } = await repository.createAgentTaskSettings(String(result.plan.id), input.instructions);
      if (error || !settings) throw databaseFailure("scheduled agent task settings creation", error);
      return { ...result, settings };
    },

    async getCalendarSyncCandidates(now = new Date(), days = 30) {
      const window = calendarWindow(now, days);
      const { plans, occurrences } = await repository.listCalendarSyncOccurrences(window.from, window.to);
      if (plans.error || occurrences.error) throw databaseFailure("calendar sync candidate retrieval", plans.error ?? occurrences.error);
      const plansById = new Map((plans.data ?? []).map((plan) => [plan.id, plan]));
      const candidates: Array<Record<string, unknown>> = [];
      for (const occurrence of occurrences.data ?? []) {
        const plan = plansById.get(occurrence.plan_id);
        if (!plan) continue;
        const shouldDelete = plan.status !== "active"
          || occurrence.status === "cancelled"
          || occurrence.status === "superseded"
          || occurrence.status === "completed"
          || occurrence.status === "paid";
        if (shouldDelete) {
          if (occurrence.calendar_event_id) candidates.push({
            ...occurrence,
            title: plan.title,
            duration_minutes: plan.duration_minutes,
            all_day: plan.all_day,
            reminder_offsets: plan.reminder_offsets,
            operation: "delete",
          });
          continue;
        }
        if (plan.calendar_sync_enabled && occurrence.calendar_sync_status !== "synced") {
          candidates.push({
            ...occurrence,
            title: plan.title,
            duration_minutes: plan.duration_minutes,
            all_day: plan.all_day,
            reminder_offsets: plan.reminder_offsets,
            operation: "upsert",
          });
        }
      }
      return candidates;
    },

    async recordCalendarSyncResult(occurrenceId: string, result: { deviceCalendarEventId: string | null; status: "synced" | "failed" | "deleted"; error: string | null }) {
      const { data, error } = await repository.recordCalendarSyncResult(occurrenceId, result);
      if (error) throw databaseFailure("calendar sync result update", error);
      if (!data) throw new ResourceNotFoundError("Recurring occurrence");
      return data;
    },
  };
}
