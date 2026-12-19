import { createSupabaseClient } from "../../lib/supabase.js";

import type { CreateRecurringPlan, UpdateRecurringPlan } from "./recurringSchemas.js";

export type RecurringRepository = ReturnType<typeof createRecurringRepository>;

/** Keeps Supabase table details at the module boundary. */
export function createRecurringRepository(accessToken: string, userId: string) {
  const client = createSupabaseClient(accessToken);

  return {
    async createPlan(input: CreateRecurringPlan) {
      return client.from("recurring_plans").insert({
        user_id: userId,
        title: input.title,
        description: input.description,
        plan_type: input.planType,
        amount: input.amount,
        currency: input.currency,
        frequency: input.frequency,
        interval_count: input.intervalCount,
        starts_at: input.startsAt,
        duration_minutes: input.durationMinutes,
        all_day: input.allDay,
        ends_at: input.endsAt,
        due_day: input.dueDay,
        timezone: input.timezone,
        reminder_offsets: input.reminderOffsets,
        calendar_sync_enabled: input.calendarSyncEnabled,
        status: "active",
      }).select().single();
    },

    async findPlan(id: string) {
      return client.from("recurring_plans").select().eq("id", id).eq("user_id", userId).maybeSingle();
    },

    async listPlans(status?: string) {
      let query = client.from("recurring_plans").select(
        "id, title, description, plan_type, amount, currency, frequency, interval_count, starts_at, duration_minutes, all_day, ends_at, due_day, timezone, reminder_offsets, calendar_sync_enabled, status, created_at",
      ).eq("user_id", userId).order("starts_at", { ascending: true });
      if (status) query = query.eq("status", status);
      return query;
    },

    async updatePlan(id: string, input: UpdateRecurringPlan | Record<string, unknown>) {
      const update: Record<string, unknown> = {};
      const value = input as UpdateRecurringPlan;
      if (value.title !== undefined) update.title = value.title;
      if (value.description !== undefined) update.description = value.description;
      if (value.planType !== undefined) update.plan_type = value.planType;
      if (value.amount !== undefined) update.amount = value.amount;
      if (value.currency !== undefined) update.currency = value.currency;
      if (value.frequency !== undefined) update.frequency = value.frequency;
      if (value.intervalCount !== undefined) update.interval_count = value.intervalCount;
      if (value.startsAt !== undefined) update.starts_at = value.startsAt;
      if (value.durationMinutes !== undefined) update.duration_minutes = value.durationMinutes;
      if (value.allDay !== undefined) update.all_day = value.allDay;
      if (value.endsAt !== undefined) update.ends_at = value.endsAt;
      if (value.dueDay !== undefined) update.due_day = value.dueDay;
      if (value.timezone !== undefined) update.timezone = value.timezone;
      if (value.reminderOffsets !== undefined) update.reminder_offsets = value.reminderOffsets;
      if (value.calendarSyncEnabled !== undefined) update.calendar_sync_enabled = value.calendarSyncEnabled;
      if ("status" in input) update.status = (input as { status: string }).status;
      return client.from("recurring_plans").update(update).eq("id", id).eq("user_id", userId).select().maybeSingle();
    },

    async insertOccurrences(planId: string, scheduledFor: string[]) {
      if (scheduledFor.length === 0) return { data: [], error: null };
      return client.from("plan_occurrences").upsert(scheduledFor.map((scheduledAt) => ({
        plan_id: planId,
        user_id: userId,
        scheduled_for: scheduledAt,
        effective_for: scheduledAt,
        status: "scheduled",
        calendar_sync_status: "pending",
      })), { onConflict: "plan_id,scheduled_for", ignoreDuplicates: true }).select();
    },

    /**
     * A recurrence-rule edit first marks the old future schedule as
     * superseded. If a date is also part of the new rule, restore that exact
     * generated occurrence instead of letting the unique key silently retain
     * its superseded state. User-cancelled rows are deliberately not touched.
     */
    async restoreSupersededOccurrences(planId: string, scheduledFor: string[]) {
      if (scheduledFor.length === 0) return { data: [], error: null };
      return client.rpc("restore_superseded_recurring_occurrences", {
        p_plan_id: planId,
        p_scheduled_for: scheduledFor,
      });
    },

    async listOccurrences(planId: string) {
      return client.from("plan_occurrences").select(
        "id, plan_id, scheduled_for, effective_for, amount_override, status, completed_at, calendar_event_id, calendar_sync_status, calendar_sync_error",
      ).eq("plan_id", planId).eq("user_id", userId).order("effective_for", { ascending: true });
    },

    /**
     * A recurrence edit preserves superseded instances as cancelled history.
     * Action flows must never receive those rows, otherwise an agent can act
     * on the pre-edit time instead of the currently scheduled occurrence.
     */
    async listActionableOccurrences(planId: string) {
      return client.from("plan_occurrences").select(
        "id, plan_id, scheduled_for, effective_for, amount_override, status, completed_at, calendar_event_id, calendar_sync_status, calendar_sync_error",
      ).eq("plan_id", planId).eq("user_id", userId)
        .in("status", ["scheduled", "due", "deferred"])
        .order("effective_for", { ascending: true });
    },

    async findOccurrence(id: string) {
      return client.from("plan_occurrences").select().eq("id", id).eq("user_id", userId).maybeSingle();
    },

    async updateOccurrence(id: string, update: Record<string, unknown>) {
      return client.from("plan_occurrences").update(update).eq("id", id).eq("user_id", userId).select().maybeSingle();
    },

    /** Marks a payment occurrence paid and records its matching expense in one database transaction. */
    async markPaymentOccurrencePaid(id: string, amount: number | null) {
      return client.rpc("mark_recurring_payment_paid", {
        p_occurrence_id: id,
        p_amount: amount,
      });
    },

    async supersedeFutureOccurrences(planId: string, from: string) {
      // Keep a separate lifecycle state for generated instances replaced by a
      // recurrence edit. This must not be conflated with a user cancellation.
      return client.from("plan_occurrences").update({ status: "superseded", calendar_sync_status: "pending_delete" })
        .eq("plan_id", planId).eq("user_id", userId).in("status", ["scheduled", "due", "deferred"])
        .gte("effective_for", from);
    },

    async deleteFutureOccurrences(planId: string, from: string) {
      return client.from("plan_occurrences").update({ status: "cancelled", calendar_sync_status: "pending_delete" })
        .eq("plan_id", planId).eq("user_id", userId).in("status", ["scheduled", "due", "deferred"])
        .gte("effective_for", from);
    },

    async markPlanOccurrencesForCalendarUpdate(planId: string, from: string) {
      return client.from("plan_occurrences").update({ calendar_sync_status: "pending", calendar_sync_error: null })
        .eq("plan_id", planId).eq("user_id", userId).in("status", ["scheduled", "due", "deferred"])
        .gte("effective_for", from);
    },

    async createAgentTaskSettings(planId: string, instructions: string) {
      return client.from("agent_task_settings").insert({
        plan_id: planId,
        user_id: userId,
        task_kind: "agent_prompt",
        query: instructions,
      }).select().single();
    },

    async listCalendarSyncOccurrences(from: string, to: string) {
      const [plans, occurrences] = await Promise.all([
        client.from("recurring_plans").select("id, title, status, calendar_sync_enabled, duration_minutes, all_day, reminder_offsets")
          .eq("user_id", userId).in("status", ["active", "paused", "cancelled"]),
        client.from("plan_occurrences").select("id, plan_id, scheduled_for, effective_for, status, calendar_event_id, calendar_sync_status")
          .eq("user_id", userId).gte("effective_for", from).lte("effective_for", to)
          .in("calendar_sync_status", ["pending", "synced", "failed", "pending_delete"]),
      ]);
      return { plans, occurrences };
    },

    async recordCalendarSyncResult(id: string, result: { deviceCalendarEventId: string | null; status: "synced" | "failed" | "deleted"; error: string | null }) {
      return client.from("plan_occurrences").update({
        calendar_event_id: result.status === "deleted" ? null : result.deviceCalendarEventId,
        calendar_sync_status: result.status,
        calendar_sync_error: result.status === "failed" ? result.error : null,
        last_calendar_synced_at: new Date().toISOString(),
      }).eq("id", id).eq("user_id", userId).select().maybeSingle();
    },
  };
}
