import { describe, expect, it, vi } from "vitest";

import type { CreateRecurringPlan } from "./recurringSchemas.js";
import { createRecurringService, hasRecurrenceRuleChanged } from "./recurringService.js";
import type { RecurringRepository } from "./recurringRepository.js";

const plan: CreateRecurringPlan = {
  title: "Weekly review",
  description: null,
  planType: "activity",
  amount: null,
  currency: null,
  frequency: "weekly",
  intervalCount: 1,
  startsAt: "2026-11-07T09:00:00+08:00",
  durationMinutes: 60,
  allDay: false,
  endsAt: null,
  dueDay: null,
  timezone: "Asia/Kuala_Lumpur",
  reminderOffsets: [30],
  calendarSyncEnabled: true,
};

describe("recurring plan edit classification", () => {
  it("does not replace occurrences for a title-only edit", () => {
    expect(hasRecurrenceRuleChanged(plan, { ...plan, title: "Renamed weekly review" })).toBe(false);
  });

  it("treats equivalent timestamp offsets as the same start time", () => {
    expect(hasRecurrenceRuleChanged(plan, { ...plan, startsAt: "2026-11-07T01:00:00.000Z" })).toBe(false);
  });

  it("replaces occurrences when the actual recurrence rule changes", () => {
    expect(hasRecurrenceRuleChanged(plan, { ...plan, frequency: "daily" })).toBe(true);
    expect(hasRecurrenceRuleChanged(plan, { ...plan, startsAt: "2026-11-07T10:00:00+08:00" })).toBe(true);
  });

  it("does not expose cancelled pre-edit occurrences to an action flow", async () => {
    const listActionableOccurrences = vi.fn().mockResolvedValue({
      data: [
        { id: "old", status: "cancelled", effective_for: "2026-11-10T02:00:00.000Z" },
        { id: "current", status: "scheduled", effective_for: "2026-11-10T02:30:00.000Z" },
      ],
      error: null,
    });
    const repository = {
      findPlan: vi.fn().mockResolvedValue({ data: { id: "plan" }, error: null }),
      listActionableOccurrences,
    } as unknown as RecurringRepository;

    const occurrences = await createRecurringService(repository).listActionableOccurrences("plan");

    expect(listActionableOccurrences).toHaveBeenCalledWith("plan");
    expect(occurrences).toEqual([
      { id: "current", status: "scheduled", effective_for: "2026-11-10T02:30:00.000Z" },
    ]);
  });
});
