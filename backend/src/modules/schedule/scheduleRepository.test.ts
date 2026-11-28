import { describe, expect, it } from "vitest";

import { staleImportedEventIds } from "./scheduleRepository.js";

describe("device calendar import reconciliation", () => {
  it("removes only imported events absent from a complete device snapshot", () => {
    const stale = staleImportedEventIds([
      { id: "keep", calendar_name: "Personal", external_event_id: "event-1" },
      { id: "remove", calendar_name: "Personal", external_event_id: "event-2" },
      { id: "same-id-other-calendar", calendar_name: "Work", external_event_id: "event-1" },
    ], [{
      externalEventId: "event-1",
      calendarName: "Personal",
      title: "Class",
      startsAt: "2026-11-10T09:00:00+08:00",
      endsAt: null,
      allDay: false,
      location: null,
      notes: null,
    }]);

    expect(stale).toEqual(["remove", "same-id-other-calendar"]);
  });

  it("removes every persisted import for an empty device snapshot", () => {
    expect(staleImportedEventIds([
      { id: "one", calendar_name: "Personal", external_event_id: "event-1" },
    ], [])).toEqual(["one"]);
  });
});
