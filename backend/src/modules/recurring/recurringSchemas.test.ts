import { describe, expect, it } from "vitest";

import { createRecurringPlanSchema, createScheduledAgentTaskSchema, updateRecurringPlanSchema } from "./recurringSchemas.js";

describe("recurring plan schemas", () => {
  const activity = {
    title: "Weekly gym", planType: "activity", frequency: "weekly", startsAt: "2026-10-19T19:00:00+08:00",
  };

  it("accepts a valid recurring activity", () => {
    const result = createRecurringPlanSchema.safeParse(activity);
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.calendarSyncEnabled).toBe(true);
  });

  it("rejects unsupported custom repeat rules instead of silently creating no occurrences", () => {
    expect(createRecurringPlanSchema.safeParse({ ...activity, frequency: "custom" }).success).toBe(false);
  });

  it("requires payment plans to include their amount and currency", () => {
    expect(createRecurringPlanSchema.safeParse({ ...activity, planType: "payment" }).success).toBe(false);
    expect(createRecurringPlanSchema.safeParse({ ...activity, planType: "payment", amount: 900, currency: "myr" }).success).toBe(true);
  });

  it("allows a focused partial update", () => {
    expect(updateRecurringPlanSchema.safeParse({ title: "Evening gym" }).success).toBe(true);
    expect(updateRecurringPlanSchema.safeParse({}).success).toBe(false);
  });

  it("validates an agent task's date range", () => {
    expect(createScheduledAgentTaskSchema.safeParse({
      title: "Morning AI news", instructions: "Summarize important AI news.", frequency: "daily",
      startsAt: "2026-10-15T07:00:00+08:00", endsAt: "2026-10-14T07:00:00+08:00",
    }).success).toBe(false);
  });
});
