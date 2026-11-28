import { describe, expect, it } from "vitest";

import { isActionableAgendaEntry, mapImportedAgendaItem, mapOneTimeAgendaItem } from "./scheduleService.js";

describe("agenda lifecycle filtering", () => {
  it("keeps only entries the Agent can still act on", () => {
    expect(isActionableAgendaEntry({ status: "scheduled" })).toBe(true);
    expect(isActionableAgendaEntry({ status: "due" })).toBe(true);
    expect(isActionableAgendaEntry({ status: "deferred" })).toBe(true);
    expect(isActionableAgendaEntry({ status: "completed" })).toBe(false);
    expect(isActionableAgendaEntry({ status: "paid" })).toBe(false);
    expect(isActionableAgendaEntry({ status: "cancelled" })).toBe(false);
    expect(isActionableAgendaEntry({ status: "skipped" })).toBe(false);
  });
});

describe("agenda API mapping", () => {
  it("preserves an app-owned all-day item in the camelCase client contract", () => {
    const item = mapOneTimeAgendaItem({
      id: "item-1",
      title: "Submit Capstone Chapter 4",
      item_type: "task",
      scheduled_at: "2026-11-20T00:00:00+08:00",
      duration_minutes: 1_440,
      all_day: true,
      notes: null,
      status: "scheduled",
    });

    expect(item).toMatchObject({
      source: "single",
      allDay: true,
      durationMinutes: 1_440,
      effectiveFor: "2026-11-20T00:00:00+08:00",
    });
    expect(item).not.toHaveProperty("all_day");
  });

  it("preserves an imported calendar all-day flag for its read-only agenda entry", () => {
    const item = mapImportedAgendaItem({
      id: "import-1",
      title: "University holiday",
      calendar_name: "Personal",
      starts_at: "2026-11-20T00:00:00+08:00",
      ends_at: "2026-11-21T00:00:00+08:00",
      all_day: true,
      location: null,
      notes: null,
      last_synced_at: "2026-11-01T00:00:00.000Z",
    });

    expect(item).toMatchObject({ source: "device_calendar", allDay: true, readOnly: true });
    expect(item).not.toHaveProperty("all_day");
  });
});
