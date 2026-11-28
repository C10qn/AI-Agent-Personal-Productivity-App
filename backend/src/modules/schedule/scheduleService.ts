import { ApplicationError, ResourceNotFoundError } from "../../shared/errors/applicationError.js";

import type { ScheduleRepository } from "./scheduleRepository.js";
import type { AgendaRange, CreateScheduleItem, ImportedCalendarEvent, ScheduleAvailability, UpdateScheduleItem } from "./scheduleSchemas.js";

export type ScheduleService = ReturnType<typeof createScheduleService>;

function databaseFailure(operation: string, cause: { message: string } | null) {
  return new ApplicationError("SCHEDULE_DATABASE_ERROR", `The ${operation} could not be completed.`, 500, {
    ...(process.env.NODE_ENV === "production" ? {} : { databaseMessage: cause?.message }),
  });
}

type BusyInterval = { id: string; source: "schedule" | "recurring" | "device_calendar"; title: string; startsAt: string; endsAt: string };

type AgendaEntryStatus = { status: string };

/**
 * Convert persistence-shaped rows to the API's public agenda contract.
 *
 * Keeping this translation at the service boundary prevents database column
 * names (such as `all_day`) from leaking into mobile clients, which use the
 * camelCase `DashboardReminder` contract for every agenda source.
 */
export function mapOneTimeAgendaItem(item: {
  id: string;
  title: string;
  item_type: string;
  scheduled_at: string;
  duration_minutes: number | null;
  all_day: boolean;
  notes: string | null;
  status: string;
}) {
  return {
    id: item.id,
    source: "single" as const,
    planId: null,
    title: item.title,
    planType: item.item_type,
    amount: null,
    currency: null,
    dueDay: null,
    scheduledFor: item.scheduled_at,
    effectiveFor: item.scheduled_at,
    startsAt: item.scheduled_at,
    durationMinutes: item.duration_minutes,
    allDay: item.all_day,
    notes: item.notes,
    status: item.status,
    readOnly: false,
  };
}

export function mapImportedAgendaItem(event: {
  id: string;
  title: string;
  calendar_name: string;
  starts_at: string;
  ends_at: string | null;
  all_day: boolean;
  location: string | null;
  notes: string | null;
  last_synced_at: string;
}) {
  return {
    id: event.id,
    source: "device_calendar" as const,
    planId: null,
    title: event.title,
    planType: "appointment" as const,
    amount: null,
    currency: null,
    dueDay: null,
    scheduledFor: event.starts_at,
    effectiveFor: event.starts_at,
    startsAt: event.starts_at,
    durationMinutes: null,
    allDay: event.all_day,
    notes: event.notes,
    status: "scheduled" as const,
    readOnly: true,
  };
}

/**
 * The dashboard needs completed entries to calculate today's progress, while
 * an assistant answering "what is on my agenda" must only receive items the
 * user can still act on. Both views derive from the same agenda query.
 */
export function isActionableAgendaEntry(entry: AgendaEntryStatus) {
  return !["completed", "paid", "cancelled", "skipped"].includes(entry.status);
}

function addMinutes(iso: string, minutes: number) {
  return new Date(new Date(iso).getTime() + minutes * 60_000).toISOString();
}

function intervalsOverlap(leftStart: string, leftEnd: string, rightStart: string, rightEnd: string) {
  return new Date(leftStart).getTime() < new Date(rightEnd).getTime()
    && new Date(leftEnd).getTime() > new Date(rightStart).getTime();
}

function dayEndInMalaysia(iso: string) {
  return new Date(`${iso.slice(0, 10)}T23:59:59+08:00`).toISOString();
}

function nextHalfHour(iso: string) {
  const candidate = new Date(iso);
  candidate.setUTCSeconds(0, 0);
  const minute = candidate.getUTCMinutes();
  candidate.setUTCMinutes(minute <= 30 ? 30 : 60);
  return candidate;
}

/** Business rules for app-managed schedules and read-only calendar imports. */
export function createScheduleService(repository: ScheduleRepository) {
  return {
    async createItem(input: CreateScheduleItem) {
      const { data, error } = await repository.createItem(input);
      if (error || !data) throw databaseFailure("schedule item creation", error);
      return data;
    },

    async updateItem(id: string, input: UpdateScheduleItem) {
      const { data, error } = await repository.updateItem(id, input);
      if (error) throw databaseFailure("schedule item update", error);
      if (!data) throw new ResourceNotFoundError("Schedule item");
      return data;
    },

    async getItem(id: string) {
      const { data, error } = await repository.findItem(id);
      if (error) throw databaseFailure("schedule item retrieval", error);
      if (!data) throw new ResourceNotFoundError("Schedule item");
      return data;
    },

    async completeItem(id: string) {
      const { data, error } = await repository.updateItemStatus(id, "completed");
      if (error) throw databaseFailure("schedule item completion", error);
      if (!data) throw new ResourceNotFoundError("Schedule item");
      return data;
    },

    async cancelItem(id: string) {
      const { data, error } = await repository.updateItemStatus(id, "cancelled");
      if (error) throw databaseFailure("schedule item cancellation", error);
      if (!data) throw new ResourceNotFoundError("Schedule item");
      return data;
    },

    async rescheduleItem(id: string, scheduledAt: string) {
      return this.updateItem(id, { scheduledAt });
    },

    async deferItem(id: string, deferDays: number) {
      const current = await this.getItem(id);
      const deferredTo = new Date(current.scheduled_at);
      deferredTo.setUTCDate(deferredTo.getUTCDate() + deferDays);
      return this.rescheduleItem(id, deferredTo.toISOString());
    },

    /**
     * The single definition of an agenda used by both the dashboard and the
     * agent. It deliberately works from saved occurrences rather than
     * inferring dates from a recurrence rule, so a deferred or cancelled day
     * is represented truthfully everywhere.
     */
    async getAgenda(range: AgendaRange) {
      const { items, occurrences, importedEvents } = await repository.listAgenda(range);
      if (items.error || occurrences.error || importedEvents.error) {
        throw databaseFailure("agenda retrieval", items.error ?? occurrences.error ?? importedEvents.error);
      }

      return [
        // The agenda's actionable source must match the reminder-action API.
        // "single" means an app-owned one-time item.
        ...(items.data ?? []).map(mapOneTimeAgendaItem),
        ...(occurrences.data ?? []).flatMap((occurrence) => {
          const plan = occurrence.recurring_plans as unknown as {
            id: string; title: string; description: string | null; plan_type: string;
            amount: number | null; currency: string | null; due_day: number | null;
            duration_minutes: number | null; all_day: boolean; status: string;
          } | null;
          // Paused and cancelled plans retain completed history, but unfinished
          // occurrences must not reappear as actionable agenda entries.
          if (!plan || (plan.status !== "active" && !["completed", "paid"].includes(occurrence.status))) return [];
          return [{
            id: occurrence.id,
            source: "recurring" as const,
            planId: occurrence.plan_id,
            title: plan.title,
            planType: plan.plan_type,
            amount: plan.amount,
            currency: plan.currency,
            dueDay: plan.due_day,
            scheduledFor: occurrence.scheduled_for,
            effectiveFor: occurrence.effective_for,
            startsAt: occurrence.effective_for,
            durationMinutes: plan.duration_minutes,
            allDay: plan.all_day,
            notes: plan.description,
            status: occurrence.status,
            readOnly: false,
          }];
        }),
        ...(importedEvents.data ?? []).map(mapImportedAgendaItem),
      ].sort((left, right) => left.startsAt.localeCompare(right.startsAt));
    },

    /** Current agenda for planning and agent actions, excluding lifecycle history. */
    async getActionableAgenda(range: AgendaRange) {
      return (await this.getAgenda(range)).filter(isActionableAgendaEntry);
    },

    async checkAvailability(input: ScheduleAvailability) {
      // Day-level reminders do not reserve a clock-time slot. Likewise, they
      // must not make a later timed activity look unavailable.
      if (input.allDay) return { conflicts: [], suggestions: [] };
      const requestedEnd = addMinutes(input.scheduledAt, input.durationMinutes);
      // Include intervals which began before the requested slot. A 24-hour
      // look-back covers imported all-day events and the maximum app duration.
      const from = new Date(new Date(input.scheduledAt).getTime() - 24 * 60 * 60_000).toISOString();
      const to = dayEndInMalaysia(input.scheduledAt);
      const [itemsResult, occurrencesResult, importedResult] = await repository.listAvailabilityCandidates(
        from,
        to,
        input.excludeItemId,
        input.excludePlanId,
      );
      if (itemsResult.error || occurrencesResult.error || importedResult.error) {
        throw databaseFailure("schedule availability check", itemsResult.error ?? occurrencesResult.error ?? importedResult.error);
      }

      const intervals: BusyInterval[] = [
        ...(itemsResult.data ?? []).filter((item) => !item.all_day).map((item) => ({
          id: item.id,
          source: "schedule" as const,
          title: item.title,
          startsAt: item.scheduled_at,
          endsAt: addMinutes(item.scheduled_at, item.all_day ? 24 * 60 : item.duration_minutes ?? 60),
        })),
        ...(occurrencesResult.data ?? []).flatMap((occurrence) => {
          const plan = occurrence.recurring_plans as unknown as { title?: string; duration_minutes?: number; all_day?: boolean } | null;
          return plan && !plan.all_day ? [{
            id: occurrence.id,
            source: "recurring" as const,
            title: plan.title ?? "Recurring activity",
            startsAt: occurrence.effective_for,
            endsAt: addMinutes(occurrence.effective_for, plan.duration_minutes ?? 60),
          }] : [];
        }),
        ...(importedResult.data ?? []).filter((event) => !event.all_day).map((event) => ({
          id: event.id,
          source: "device_calendar" as const,
          title: event.title,
          startsAt: event.starts_at,
          endsAt: event.ends_at ?? addMinutes(event.starts_at, event.all_day ? 24 * 60 : 60),
        })),
      ];
      const conflicts = intervals.filter((interval) => intervalsOverlap(input.scheduledAt, requestedEnd, interval.startsAt, interval.endsAt));
      if (conflicts.length === 0) return { conflicts: [], suggestions: [] };

      const suggestions: string[] = [];
      const dayEnd = new Date(dayEndInMalaysia(input.scheduledAt)).getTime();
      let candidate = nextHalfHour(input.scheduledAt);
      while (suggestions.length < 3 && candidate.getTime() + input.durationMinutes * 60_000 <= dayEnd) {
        const candidateStart = candidate.toISOString();
        const candidateEnd = addMinutes(candidateStart, input.durationMinutes);
        if (!intervals.some((interval) => intervalsOverlap(candidateStart, candidateEnd, interval.startsAt, interval.endsAt))) {
          suggestions.push(candidateStart);
        }
        candidate = new Date(candidate.getTime() + 30 * 60_000);
      }
      return { conflicts, suggestions };
    },

    async getCalendarSyncCandidates(from: string, to: string) {
      const { data, error } = await repository.listSyncCandidates(from, to);
      if (error) throw databaseFailure("calendar sync candidate retrieval", error);
      return (data ?? []).map((item) => ({
        ...item,
        operation: item.calendar_sync_status === "pending_delete" ? "delete" as const : "upsert" as const,
      }));
    },

    async recordCalendarSyncResult(id: string, result: { deviceCalendarEventId: string | null; status: "synced" | "failed" | "deleted"; error: string | null }) {
      const { data, error } = await repository.recordSyncResult(id, result);
      if (error) throw databaseFailure("calendar sync result update", error);
      if (!data) throw new ResourceNotFoundError("Schedule item");
      return data;
    },

    async importDeviceCalendarEvents(events: ImportedCalendarEvent[], window: { windowStart: string; windowEnd: string }) {
      const { data, error } = await repository.reconcileImportedEvents(events, window);
      if (error) throw databaseFailure("device calendar import", error);
      return data ?? [];
    },
  };
}
