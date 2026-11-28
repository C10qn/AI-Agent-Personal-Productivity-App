import { describe, expect, it } from "vitest";

import {
  agendaRangeSchema,
  createScheduleItemSchema,
  importDeviceCalendarEventsSchema,
  recordCalendarSyncResultSchema,
  updateScheduleItemSchema,
} from "./scheduleSchemas.js";

describe("schedule schemas", () => {
  it("normalizes a date-only schedule item to Malaysia midnight", () => {
    const result = createScheduleItemSchema.parse({
      title: "Submit database assignment",
      itemType: "task",
      scheduledAt: "2026-10-13",
    });
    expect(result.scheduledAt).toBe("2026-10-13T00:00:00+08:00");
    expect(result.calendarSyncEnabled).toBe(true);
  });

  it("requires a meaningful schedule-item update", () => {
    expect(updateScheduleItemSchema.safeParse({}).success).toBe(false);
    expect(updateScheduleItemSchema.safeParse({ title: "Updated task" }).success).toBe(true);
  });

  it("rejects imported calendar events ending before they begin", () => {
    expect(importDeviceCalendarEventsSchema.safeParse({
      windowStart: "2026-10-13T00:00:00+08:00",
      windowEnd: "2026-11-13T00:00:00+08:00",
      events: [{
      externalEventId: "event-1", calendarName: "Personal", title: "Class",
      startsAt: "2026-10-13T12:00:00+08:00", endsAt: "2026-10-13T10:00:00+08:00",
      }],
    }).success).toBe(false);
  });

  it("accepts an empty calendar snapshot so device deletions can be reconciled", () => {
    expect(importDeviceCalendarEventsSchema.safeParse({
      windowStart: "2026-10-13T00:00:00+08:00",
      windowEnd: "2026-11-13T00:00:00+08:00",
      events: [],
    }).success).toBe(true);
    expect(importDeviceCalendarEventsSchema.safeParse({
      windowStart: "2026-11-13T00:00:00+08:00",
      windowEnd: "2026-10-13T00:00:00+08:00",
      events: [],
    }).success).toBe(false);
  });

  it("does not accept a sync success without a device event ID", () => {
    expect(recordCalendarSyncResultSchema.safeParse({ status: "synced", deviceCalendarEventId: null }).success).toBe(false);
    expect(recordCalendarSyncResultSchema.safeParse({ status: "failed", deviceCalendarEventId: null, error: "Permission denied" }).success).toBe(true);
    expect(recordCalendarSyncResultSchema.safeParse({ status: "deleted", deviceCalendarEventId: null, error: null }).success).toBe(true);
  });

  it("requires an ordered agenda range", () => {
    expect(agendaRangeSchema.safeParse({ from: "2026-10-14T00:00:00+08:00", to: "2026-10-13T00:00:00+08:00" }).success).toBe(false);
  });
});
