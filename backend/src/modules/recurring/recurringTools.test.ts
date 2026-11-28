import { describe, expect, it } from "vitest";

import { cancelRecurringOccurrenceTool, cancelRecurringPlanTool, createRecurringPlanTool, deferRecurringOccurrenceTool, listRecurringOccurrencesTool, listRecurringPlansTool } from "./recurringTools.js";

describe("recurring agent tools", () => {
  it("defines a private-data retrieval tool with a validated filter", () => {
    expect(listRecurringPlansTool.name).toBe("list_recurring_plans");
    expect(listRecurringPlansTool.inputSchema.safeParse({ status: "paused" }).success).toBe(true);
  });

  it("validates a confirmed recurring plan before any database action", () => {
    expect(createRecurringPlanTool.inputSchema.safeParse({
      title: "Weekly gym", planType: "activity", frequency: "weekly", startsAt: "2026-10-19T19:00:00+08:00",
    }).success).toBe(true);
  });

  it("validates a safe occurrence deferral", () => {
    expect(deferRecurringOccurrenceTool.inputSchema.safeParse({
      occurrenceId: "123e4567-e89b-12d3-a456-426614174000", deferDays: 2,
    }).success).toBe(true);
  });

  it("exposes separate cancellation tools for one occurrence and a whole plan", () => {
    expect(cancelRecurringPlanTool.inputSchema.safeParse({ planId: "123e4567-e89b-12d3-a456-426614174000" }).success).toBe(true);
    expect(listRecurringOccurrencesTool.name).toBe("list_recurring_occurrences");
    expect(cancelRecurringOccurrenceTool.inputSchema.safeParse({ occurrenceId: "123e4567-e89b-12d3-a456-426614174000" }).success).toBe(true);
  });
});
