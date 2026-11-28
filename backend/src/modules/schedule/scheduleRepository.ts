import { createSupabaseClient } from "../../lib/supabase.js";

import type { AgendaRange, CreateScheduleItem, ImportedCalendarEvent, UpdateScheduleItem } from "./scheduleSchemas.js";

export type ScheduleRepository = ReturnType<typeof createScheduleRepository>;

type ImportedEventIdentity = {
  id: string;
  calendar_name: string;
  external_event_id: string;
};

function importedEventKey(calendarName: string, externalEventId: string) {
  return `${calendarName}\u0000${externalEventId}`;
}

/** Returns persisted imports absent from the device's complete sync snapshot. */
export function staleImportedEventIds(existing: ImportedEventIdentity[], snapshot: ImportedCalendarEvent[]) {
  const present = new Set(snapshot.map((event) => importedEventKey(event.calendarName, event.externalEventId)));
  return existing
    .filter((event) => !present.has(importedEventKey(event.calendar_name, event.external_event_id)))
    .map((event) => event.id);
}

/**
 * The repository is the only Schedule-layer code that knows Supabase table
 * names. Services above it work with application concepts, not SQL details.
 */
export function createScheduleRepository(accessToken: string, userId: string) {
  const client = createSupabaseClient(accessToken);

  return {
    async createItem(input: CreateScheduleItem) {
      return client.from("one_time_items").insert({
        user_id: userId,
        title: input.title,
        item_type: input.itemType,
        scheduled_at: input.scheduledAt,
        duration_minutes: input.durationMinutes,
        all_day: input.allDay,
        notes: input.notes,
        reminder_offsets: input.reminderOffsets,
        calendar_sync_enabled: input.calendarSyncEnabled,
        calendar_sync_status: input.calendarSyncEnabled ? "pending" : "not_requested",
      }).select().single();
    },

    async updateItem(id: string, input: UpdateScheduleItem) {
      const update: Record<string, unknown> = {};
      if (input.title !== undefined) update.title = input.title;
      if (input.itemType !== undefined) update.item_type = input.itemType;
      if (input.scheduledAt !== undefined) update.scheduled_at = input.scheduledAt;
      if (input.durationMinutes !== undefined) update.duration_minutes = input.durationMinutes;
      if (input.allDay !== undefined) update.all_day = input.allDay;
      if (input.notes !== undefined) update.notes = input.notes;
      if (input.reminderOffsets !== undefined) update.reminder_offsets = input.reminderOffsets;
      if (input.calendarSyncEnabled !== undefined) {
        update.calendar_sync_enabled = input.calendarSyncEnabled;
        update.calendar_sync_status = input.calendarSyncEnabled ? "pending" : "not_requested";
        update.calendar_sync_error = null;
      } else if (input.title !== undefined || input.scheduledAt !== undefined || input.durationMinutes !== undefined || input.allDay !== undefined || input.notes !== undefined || input.reminderOffsets !== undefined) {
        // Any event or alarm change needs a new device-calendar write, if sync is enabled.
        update.calendar_sync_status = "pending";
        update.calendar_sync_error = null;
      }
      return client.from("one_time_items").update(update).eq("id", id).eq("user_id", userId).select().maybeSingle();
    },

    async updateItemStatus(id: string, status: "scheduled" | "completed" | "cancelled") {
      // Preserve the product record but queue removal of its phone-calendar
      // copy. The native client performs that privileged device operation.
      return client.from("one_time_items").update({
        status,
        calendar_sync_status: status === "scheduled" ? "pending" : "pending_delete",
        calendar_sync_error: null,
      }).eq("id", id).eq("user_id", userId).select().maybeSingle();
    },

    async findItem(id: string) {
      return client.from("one_time_items").select().eq("id", id).eq("user_id", userId).maybeSingle();
    },

    async listAgenda(range: AgendaRange) {
      const [items, occurrences, importedEvents] = await Promise.all([
        client.from("one_time_items").select("id, title, item_type, scheduled_at, duration_minutes, all_day, notes, status, calendar_sync_enabled, calendar_sync_status")
          .eq("user_id", userId).neq("status", "cancelled").gte("scheduled_at", range.from).lt("scheduled_at", range.to)
          .order("scheduled_at", { ascending: true }),
        // Keep recurring occurrences in the same read boundary as one-time
        // items. A materialized occurrence is the authoritative record for a
        // particular day; the recurrence rule alone cannot tell us whether it
        // was deferred, completed, or cancelled.
        client.from("plan_occurrences").select("id, plan_id, scheduled_for, effective_for, status, recurring_plans!inner(id, title, description, plan_type, amount, currency, due_day, duration_minutes, all_day, status)")
          .eq("user_id", userId).in("status", ["scheduled", "due", "deferred", "completed", "paid"])
          .gte("effective_for", range.from).lt("effective_for", range.to)
          .order("effective_for", { ascending: true }),
        client.from("calendar_imported_events").select("id, title, calendar_name, starts_at, ends_at, all_day, location, notes, last_synced_at")
          .eq("user_id", userId).gte("starts_at", range.from).lt("starts_at", range.to)
          .order("starts_at", { ascending: true }),
      ]);
      return { items, occurrences, importedEvents };
    },

    async listAvailabilityCandidates(from: string, to: string, excludeItemId?: string, excludePlanId?: string) {
      let items = client.from("one_time_items")
        .select("id, title, scheduled_at, duration_minutes, all_day")
        .eq("user_id", userId).eq("status", "scheduled")
        .gte("scheduled_at", from).lte("scheduled_at", to);
      if (excludeItemId) items = items.neq("id", excludeItemId);
      let occurrences = client.from("plan_occurrences")
        .select("id, effective_for, recurring_plans!inner(title, duration_minutes, all_day, status)")
        .eq("user_id", userId).in("status", ["scheduled", "due", "deferred"])
        .eq("recurring_plans.status", "active")
        .gte("effective_for", from).lte("effective_for", to);
      if (excludePlanId) occurrences = occurrences.neq("plan_id", excludePlanId);

      return Promise.all([
        items.order("scheduled_at", { ascending: true }),
        occurrences.order("effective_for", { ascending: true }),
        client.from("calendar_imported_events")
          .select("id, title, starts_at, ends_at, all_day")
          .eq("user_id", userId).gte("starts_at", from).lte("starts_at", to)
          .order("starts_at", { ascending: true }),
      ]);
    },

    async listSyncCandidates(from: string, to: string) {
      return client.from("one_time_items").select("id, title, item_type, scheduled_at, duration_minutes, all_day, notes, reminder_offsets, calendar_sync_status, device_calendar_event_id")
        .eq("user_id", userId).eq("calendar_sync_enabled", true)
        .in("calendar_sync_status", ["pending", "failed", "pending_delete"]).gte("scheduled_at", from).lte("scheduled_at", to)
        .order("scheduled_at", { ascending: true });
    },

    async recordSyncResult(id: string, result: { deviceCalendarEventId: string | null; status: "synced" | "failed" | "deleted"; error: string | null }) {
      return client.from("one_time_items").update({
        device_calendar_event_id: result.status === "deleted" ? null : result.deviceCalendarEventId,
        calendar_sync_status: result.status,
        calendar_sync_error: result.status === "failed" ? result.error : null,
        last_calendar_synced_at: new Date().toISOString(),
      }).eq("id", id).eq("user_id", userId).select().maybeSingle();
    },

    async reconcileImportedEvents(events: ImportedCalendarEvent[], window: { windowStart: string; windowEnd: string }) {
      let imported: unknown[] = [];
      if (events.length > 0) {
        const { data, error } = await client.from("calendar_imported_events").upsert(events.map((event) => ({
          user_id: userId,
          external_event_id: event.externalEventId,
          calendar_name: event.calendarName,
          title: event.title,
          starts_at: event.startsAt,
          ends_at: event.endsAt,
          all_day: event.allDay,
          location: event.location,
          notes: event.notes,
          last_synced_at: new Date().toISOString(),
        })), { onConflict: "user_id,calendar_name,external_event_id" }).select();
        if (error) return { data: null, error };
        imported = data ?? [];
      }

      // The device sends a complete snapshot for this window. Removing rows
      // absent from that snapshot makes a device-calendar deletion visible in
      // the app, including the important empty-snapshot case.
      const { data: existing, error: existingError } = await client.from("calendar_imported_events")
        .select("id, calendar_name, external_event_id")
        .eq("user_id", userId)
        .gte("starts_at", window.windowStart)
        .lt("starts_at", window.windowEnd);
      if (existingError) return { data: null, error: existingError };

      const staleIds = staleImportedEventIds(existing ?? [], events);
      if (staleIds.length > 0) {
        const { error } = await client.from("calendar_imported_events").delete().eq("user_id", userId).in("id", staleIds);
        if (error) return { data: null, error };
      }

      return { data: imported, error: null };
    },
  };
}
