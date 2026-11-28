import { describe, expect, it } from "vitest";

import {
  isAllDayItemOverdue,
  isReminderAfterMalaysiaDay,
  isReminderOnMalaysiaDay,
  malaysiaTodayWindow,
} from "./dashboard.js";

describe("Malaysia dashboard day window", () => {
  it("uses the Malaysia calendar day even when UTC is on the previous date", () => {
    expect(malaysiaTodayWindow(new Date("2026-10-03T16:30:00.000Z"))).toEqual({
      start: "2026-10-03T16:00:00.000Z",
      end: "2026-10-04T16:00:00.000Z",
    });
  });

  it("does not put tomorrow's all-day activity in today's checklist", () => {
    const start = "2026-11-06T16:00:00.000Z";
    const end = "2026-11-07T16:00:00.000Z";
    const tomorrow = { effectiveFor: "2026-11-07T16:00:00+00:00", allDay: true };

    expect(isReminderOnMalaysiaDay(tomorrow, start, end, "2026-11-07")).toBe(false);
    expect(isReminderAfterMalaysiaDay(tomorrow, end, "2026-11-07")).toBe(true);
  });

  it("keeps today's all-day activity in today regardless of its stored UTC date", () => {
    expect(isReminderOnMalaysiaDay(
      { effectiveFor: "2026-11-06T16:00:00+00:00", allDay: true },
      "2026-11-06T16:00:00.000Z",
      "2026-11-07T16:00:00.000Z",
      "2026-11-07",
    )).toBe(true);
  });

  it("only considers an all-day item overdue after its Malaysia date", () => {
    expect(isAllDayItemOverdue("2026-11-07T16:00:00+00:00", "2026-11-07")).toBe(false);
    expect(isAllDayItemOverdue("2026-11-06T16:00:00+00:00", "2026-11-08")).toBe(true);
  });
});
