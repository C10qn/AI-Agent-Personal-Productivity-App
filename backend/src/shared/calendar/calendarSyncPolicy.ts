import type { RuntimeConfig } from "../../config/runtimeConfig.js";

export const importedCalendarFields = [
  "title",
  "startsAt",
  "endsAt",
  "allDay",
  "location",
  "notes",
  "calendarName",
  "externalEventId",
] as const;

export const excludedCalendarFields = ["attendees", "attachments", "videoCallLinks", "deviceReminders"] as const;

/** Product policy shared by the later mobile integration and calendar-sync module. */
export function calendarSyncPolicy(config: RuntimeConfig) {
  return {
    importWindowDays: config.CALENDAR_SYNC_WINDOW_DAYS,
    importedFields: importedCalendarFields,
    excludedFields: excludedCalendarFields,
    importedEventsAreReadOnly: true,
  };
}
