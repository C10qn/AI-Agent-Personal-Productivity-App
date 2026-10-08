import { describe, expect, it } from "vitest";

import { savingsGoalInputSchema, savingsGoalUpdateSchema } from "./savingsGoals.js";

describe("savings-goal input", () => {
  it("accepts a flexible product-backed goal with only the required fields", () => {
    const result = savingsGoalInputSchema.safeParse({
      title: "MacBook Air",
      targetAmount: 4800,
    });

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data).toMatchObject({
        savedAmount: 0,
        currency: "MYR",
        status: "active",
      });
    }
  });

  it("allows optional planning details to be omitted or cleared", () => {
    expect(savingsGoalInputSchema.safeParse({
      title: "Emergency fund",
      targetAmount: 1000,
      monthlyContribution: null,
      targetDate: null,
      description: null,
      referenceUrl: null,
    }).success).toBe(true);
  });

  it("rejects an empty update and invalid non-positive values", () => {
    expect(savingsGoalUpdateSchema.safeParse({}).success).toBe(false);
    expect(savingsGoalUpdateSchema.safeParse({ monthlyContribution: 0 }).success).toBe(false);
  });
});
