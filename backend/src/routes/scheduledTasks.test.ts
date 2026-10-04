import { describe, expect, it } from "vitest";

import { scheduledTaskInputSchema } from "./scheduledTasks.js";

describe("scheduled task input", () => {
  it("accepts a general daily agent instruction", () => {
    expect(scheduledTaskInputSchema.safeParse({
      title: "Morning AI update",
      instructions: "Find and summarize important AI news with source links.",
      frequency: "daily",
      startsAt: "2026-10-05T07:00:00+08:00",
    }).success).toBe(true);
  });

  it("rejects an end date before the schedule begins", () => {
    expect(scheduledTaskInputSchema.safeParse({
      title: "Morning update",
      instructions: "Send an update.",
      frequency: "daily",
      startsAt: "2026-10-05T07:00:00+08:00",
      endsAt: "2026-10-04T07:00:00+08:00",
    }).success).toBe(false);
  });
});
