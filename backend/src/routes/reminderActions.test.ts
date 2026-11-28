import { describe, expect, it } from "vitest";

import {
  isReadOnlyReminderSource,
  reminderActionParamsSchema,
  reminderDeferSchema,
  reminderRescheduleSchema,
} from "./reminderActions.js";

describe("reminder dashboard actions", () => {
  it("accepts a valid reminder source and ID", () => {
    expect(reminderActionParamsSchema.safeParse({
      source: "single",
      id: "123e4567-e89b-12d3-a456-426614174000",
    }).success).toBe(true);
  });

  it("accepts imported calendar entries but identifies them as read-only", () => {
    expect(reminderActionParamsSchema.safeParse({
      source: "device_calendar",
      id: "123e4567-e89b-12d3-a456-426614174000",
    }).success).toBe(true);
    expect(isReadOnlyReminderSource("device_calendar")).toBe(true);
    expect(isReadOnlyReminderSource("single")).toBe(false);
    expect(isReadOnlyReminderSource("recurring")).toBe(false);
  });

  it("normalizes a date-only reschedule request to Malaysia midnight", () => {
    const result = reminderRescheduleSchema.safeParse({ scheduledAt: "2026-10-08" });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.scheduledAt).toBe("2026-10-08T00:00:00+08:00");
    }
  });

  it("accepts a safe number of days to defer a reminder", () => {
    expect(reminderDeferSchema.safeParse({ deferDays: 1 }).success).toBe(true);
    expect(reminderDeferSchema.safeParse({ deferDays: 0 }).success).toBe(false);
  });
});
