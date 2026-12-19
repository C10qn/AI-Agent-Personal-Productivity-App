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

  it("restores only superseded dates that overlap a new recurrence rule", async () => {
    const current = {
      id: "plan", title: plan.title, description: plan.description, plan_type: plan.planType,
      amount: plan.amount, currency: plan.currency, frequency: plan.frequency,
      interval_count: plan.intervalCount, starts_at: "2026-12-01T07:00:00.000Z",
      duration_minutes: plan.durationMinutes, all_day: plan.allDay, ends_at: plan.endsAt,
      due_day: plan.dueDay, timezone: plan.timezone, reminder_offsets: plan.reminderOffsets,
      calendar_sync_enabled: plan.calendarSyncEnabled,
    };
    const updated = { ...current, frequency: "daily" };
    const repository = {
      findPlan: vi.fn().mockResolvedValue({ data: current, error: null }),
      updatePlan: vi.fn().mockResolvedValue({ data: updated, error: null }),
      supersedeFutureOccurrences: vi.fn().mockResolvedValue({ error: null }),
      restoreSupersededOccurrences: vi.fn().mockResolvedValue({ error: null }),
      insertOccurrences: vi.fn().mockResolvedValue({ error: null }),
      markPlanOccurrencesForCalendarUpdate: vi.fn().mockResolvedValue({ error: null }),
    } as unknown as RecurringRepository;

    await createRecurringService(repository).updatePlan("plan", { frequency: "daily" }, new Date("2026-12-01T00:00:00.000Z"));

    expect(repository.supersedeFutureOccurrences).toHaveBeenCalledWith("plan", "2026-12-01T00:00:00.000Z");
    expect(repository.restoreSupersededOccurrences).toHaveBeenCalledWith("plan", expect.arrayContaining([
      "2026-12-01T07:00:00.000Z", "2026-12-02T07:00:00.000Z", "2026-12-08T07:00:00.000Z",
    ]));
    expect(repository.insertOccurrences).toHaveBeenCalledWith("plan", expect.any(Array));
  });

  it("resumes a paused plan without restoring superseded occurrences", async () => {
    const pausedPlan = {
      id: "plan", title: plan.title, description: plan.description, plan_type: plan.planType,
      amount: plan.amount, currency: plan.currency, frequency: plan.frequency,
      interval_count: plan.intervalCount, starts_at: plan.startsAt,
      duration_minutes: plan.durationMinutes, all_day: plan.allDay, ends_at: plan.endsAt,
      due_day: plan.dueDay, timezone: plan.timezone, reminder_offsets: plan.reminderOffsets,
      calendar_sync_enabled: plan.calendarSyncEnabled, status: "paused",
    };
    const repository = {
      updatePlan: vi.fn().mockResolvedValue({ data: { ...pausedPlan, status: "active" }, error: null }),
      restoreSupersededOccurrences: vi.fn(),
      insertOccurrences: vi.fn().mockResolvedValue({ error: null }),
      markPlanOccurrencesForCalendarUpdate: vi.fn().mockResolvedValue({ error: null }),
    } as unknown as RecurringRepository;

    await createRecurringService(repository).resumePlan("plan", new Date("2026-12-01T00:00:00.000Z"));

    expect(repository.restoreSupersededOccurrences).not.toHaveBeenCalled();
    expect(repository.insertOccurrences).toHaveBeenCalledWith("plan", expect.any(Array));
    expect(repository.markPlanOccurrencesForCalendarUpdate).toHaveBeenCalledWith("plan", "2026-12-01T00:00:00.000Z");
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
