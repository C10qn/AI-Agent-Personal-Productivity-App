import { describe, expect, it } from "vitest";

import { buildRecurringOccurrences, calendarWindow } from "./occurrenceService.js";

describe("recurring occurrence generation", () => {
  it("anchors a monthly plan on its start-day while handling shorter months", () => {
    const occurrences = buildRecurringOccurrences({
      startsAt: "2026-01-31T10:00:00+08:00",
      endsAt: "2026-03-31T10:00:00+08:00",
      frequency: "monthly",
      intervalCount: 1,
    }, new Date("2026-01-01T00:00:00.000Z"));

    expect(occurrences).toHaveLength(3);
    expect(occurrences[1]).toContain("2026-02-28");
    expect(occurrences[2]).toContain("2026-03-31");
  });

  it("uses a bounded rolling calendar window", () => {
    const window = calendarWindow(new Date("2026-10-14T00:00:00.000Z"), 30);
    expect(window.from).toBe("2026-10-14T00:00:00.000Z");
    expect(window.to).toBe("2026-11-13T00:00:00.000Z");
  });
});
