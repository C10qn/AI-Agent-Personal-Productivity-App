import { describe, expect, it } from "vitest";

import { assertFutureScheduleTime, createScheduleItemTool, getTodayAgendaTool, rescheduleScheduleItemTool, updateScheduleItemTool } from "./scheduleTools.js";

describe("schedule agent tools", () => {
  it("exposes only validated tools with user-facing descriptions", () => {
    expect(getTodayAgendaTool.name).toBe("get_today_agenda");
    expect(getTodayAgendaTool.description).toContain("Read-only");
    expect(createScheduleItemTool.inputSchema.safeParse({
      title: "Database Systems", itemType: "appointment", scheduledAt: "2026-10-13T10:00:00+08:00",
    }).success).toBe(true);
  });

  it("rejects an unconfirmed update with no actual fields", () => {
    expect(updateScheduleItemTool.inputSchema.safeParse({
      itemId: "123e4567-e89b-12d3-a456-426614174000", update: {},
    }).success).toBe(false);
  });

  it("accepts a validated reschedule request", () => {
    expect(rescheduleScheduleItemTool.inputSchema.safeParse({
      itemId: "123e4567-e89b-12d3-a456-426614174000", scheduledAt: "2026-10-14T10:00:00+08:00",
    }).success).toBe(true);
  });

  it("does not allow the agent to create or move an item into the past", () => {
    const now = new Date("2026-10-26T10:15:00.000Z");
    expect(() => assertFutureScheduleTime("2026-10-26T18:00:00+08:00", now)).toThrow("must be in the future");
    expect(() => assertFutureScheduleTime("2026-10-26T19:00:00+08:00", now)).not.toThrow();
  });
});
