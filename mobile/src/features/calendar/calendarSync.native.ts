// Expo Go does not currently bundle Expo Calendar's object-oriented API.
// The explicit legacy entry remains supported there and keeps this feature
// usable during Expo Go development; a standalone build can migrate later.
import * as Calendar from "expo-calendar/legacy";

import {
  importDeviceCalendarEvents,
  loadRecurringCalendarSyncCandidates,
  loadScheduleCalendarSyncCandidates,
  recordRecurringCalendarSyncResult,
  recordScheduleCalendarSyncResult,
  type ImportedDeviceCalendarEvent,
} from "../../lib/agentApi";

export type CalendarSyncOutcome = { supported: true; imported: number; synced: number; failed: number };

const SYNC_WINDOW_DAYS = 30;
const APP_EVENT_MARKER = "[AI_AGENT_PRODUCTIVITY]";
const MAX_CONCURRENT_SYNC_OPERATIONS = 3;

function windowFromNow() {
  const start = new Date();
  const end = new Date(start);
  end.setDate(end.getDate() + SYNC_WINDOW_DAYS);
  return { start, end };
}

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message.slice(0, 500) : "Calendar operation failed.";
}

async function writableCalendarId() {
  const calendars = await Calendar.getCalendarsAsync(Calendar.EntityTypes.EVENT);
  const writable = calendars.find((calendar) => calendar.allowsModifications);
  if (!writable) throw new Error("No writable device calendar is available.");
  return writable.id;
}

function eventEnd(start: Date, durationMinutes: number) {
  return new Date(start.getTime() + durationMinutes * 60 * 1000);
}

async function upsertEvent(calendarId: string, existingId: string | null, input: { title: string; start: Date; durationMinutes: number; allDay: boolean; notes: string | null; reminderOffsets: number[] }) {
  const details = {
    title: input.title,
    startDate: input.start,
    endDate: eventEnd(input.start, input.allDay ? 1_440 : input.durationMinutes),
    allDay: input.allDay,
    notes: [APP_EVENT_MARKER, input.notes].filter(Boolean).join("\n"),
    // Calendar alarms are native phone notifications. Negative offsets mean
    // minutes before the event starts; all-day activities intentionally have
    // no clock-time notification.
    alarms: input.allDay ? [] : input.reminderOffsets.map((offset) => ({ relativeOffset: -offset })),
  };
  if (existingId) {
    try {
      await Calendar.updateEventAsync(existingId, details);
      return existingId;
    } catch {
      // The event may have been deleted in the calendar; recreate it below.
    }
  }
  return Calendar.createEventAsync(calendarId, details);
}

/**
 * Calendar work crosses both the native bridge and the backend. Processing a
 * month of events strictly one by one can keep the bridge busy for minutes,
 * which in turn causes unrelated requests to be cancelled on iOS. A small,
 * bounded worker pool shortens the queue without flooding either side.
 */
async function forEachWithConcurrency<T>(items: T[], worker: (item: T) => Promise<void>) {
  let nextIndex = 0;
  const workerCount = Math.min(MAX_CONCURRENT_SYNC_OPERATIONS, items.length);
  await Promise.all(Array.from({ length: workerCount }, async () => {
    while (nextIndex < items.length) {
      const index = nextIndex;
      nextIndex += 1;
      await worker(items[index]);
    }
  }));
}

/**
 * Imports visible device events into the read-only agenda and applies the
 * backend's user-scoped sync queue. The phone, not the server, owns calendar
 * permissions and event writes.
 */
export async function syncDeviceCalendar(accessToken: string): Promise<CalendarSyncOutcome> {
  const existingPermission = await Calendar.getCalendarPermissionsAsync();
  const permission = existingPermission.status === "undetermined"
    ? await Calendar.requestCalendarPermissionsAsync()
    : existingPermission;
  if (permission.status !== "granted") {
    throw new Error("Calendar permission is required to sync your schedule.");
  }

  const calendarId = await writableCalendarId();
  const { start, end } = windowFromNow();
  let imported = 0;
  let synced = 0;
  let failed = 0;

  // Import calendar events as read-only records. Do not import events created
  // by this app: app-managed copies are already present in our own schedule.
  const calendars = await Calendar.getCalendarsAsync(Calendar.EntityTypes.EVENT);
  const events = await Calendar.getEventsAsync(calendars.map((calendar) => calendar.id), start, end);
  const importedEvents: ImportedDeviceCalendarEvent[] = events
    .filter((event) => event.id && event.title && !event.notes?.startsWith(APP_EVENT_MARKER))
    .map((event) => ({
      externalEventId: event.id,
      calendarName: calendars.find((calendar) => calendar.id === event.calendarId)?.title ?? "Device calendar",
      title: event.title,
      startsAt: new Date(event.startDate).toISOString(),
      endsAt: event.endDate ? new Date(event.endDate).toISOString() : null,
      allDay: event.allDay ?? false,
      location: event.location ?? null,
      notes: event.notes ?? null,
    }));
  // Always submit the complete window, even if it is empty. The backend uses
  // it as a snapshot to remove imports deleted in the device calendar.
  await importDeviceCalendarEvents(accessToken, importedEvents, {
    windowStart: start.toISOString(),
    windowEnd: end.toISOString(),
  });
  imported = importedEvents.length;

  const [scheduleItems, occurrences] = await Promise.all([
    loadScheduleCalendarSyncCandidates(accessToken),
    loadRecurringCalendarSyncCandidates(accessToken),
  ]);

  await forEachWithConcurrency(scheduleItems, async (item) => {
    try {
      if (item.operation === "delete") {
        if (item.device_calendar_event_id) {
          try { await Calendar.deleteEventAsync(item.device_calendar_event_id); } catch { /* Event may already be absent. */ }
        }
        await recordScheduleCalendarSyncResult(accessToken, item.id, { deviceCalendarEventId: null, status: "deleted", error: null });
      } else {
        const eventId = await upsertEvent(calendarId, item.device_calendar_event_id, {
          title: item.title,
          start: new Date(item.scheduled_at),
          durationMinutes: item.all_day ? 1_440 : item.duration_minutes,
          allDay: item.all_day,
          notes: item.notes,
          reminderOffsets: item.reminder_offsets,
        });
        await recordScheduleCalendarSyncResult(accessToken, item.id, { deviceCalendarEventId: eventId, status: "synced", error: null });
      }
      synced += 1;
    } catch (error) {
      await recordScheduleCalendarSyncResult(accessToken, item.id, { deviceCalendarEventId: item.device_calendar_event_id, status: "failed", error: errorMessage(error) });
      failed += 1;
    }
  });

  await forEachWithConcurrency(occurrences, async (occurrence) => {
    try {
      if (occurrence.operation === "delete") {
        if (occurrence.calendar_event_id) {
          try { await Calendar.deleteEventAsync(occurrence.calendar_event_id); } catch { /* Event may already be absent. */ }
        }
        await recordRecurringCalendarSyncResult(accessToken, occurrence.id, { deviceCalendarEventId: null, status: "deleted", error: null });
      } else {
        const eventId = await upsertEvent(calendarId, occurrence.calendar_event_id, {
          title: occurrence.title,
          start: new Date(occurrence.effective_for),
          durationMinutes: occurrence.all_day ? 1_440 : occurrence.duration_minutes,
          allDay: occurrence.all_day,
          notes: null,
          reminderOffsets: occurrence.reminder_offsets,
        });
        await recordRecurringCalendarSyncResult(accessToken, occurrence.id, { deviceCalendarEventId: eventId, status: "synced", error: null });
      }
      synced += 1;
    } catch (error) {
      await recordRecurringCalendarSyncResult(accessToken, occurrence.id, { deviceCalendarEventId: occurrence.calendar_event_id, status: "failed", error: errorMessage(error) });
      failed += 1;
    }
  });

  return { supported: true, imported, synced, failed };
}
