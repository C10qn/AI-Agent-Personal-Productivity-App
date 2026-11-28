import { describe, expect, it } from "vitest";

import { addGoalContributionSchema, createFinancialTransactionSchema, createSavingsGoalSchema } from "./financeSchemas.js";

describe("finance schemas", () => {
  it("accepts an explicit financial transaction with safe defaults", () => {
    const transaction = createFinancialTransactionSchema.parse({
      transactionType: "expense", title: "Dinner", amount: 13, occurredAt: "2026-10-15T12:00:00+08:00",
    });
    expect(transaction).toMatchObject({ currency: "MYR", category: null, notes: null, planOccurrenceId: null });
  });

  it("rejects a transaction with an invented or unsupported category", () => {
    expect(createFinancialTransactionSchema.safeParse({
      transactionType: "expense", title: "Dinner", amount: 13, category: "Cryptocurrency", occurredAt: "2026-10-15T12:00:00+08:00",
    }).success).toBe(false);
  });

  it("requires a savings target but permits an unknown completion date", () => {
    expect(createSavingsGoalSchema.safeParse({ title: "Laptop", targetAmount: 3_000 }).success).toBe(true);
    expect(createSavingsGoalSchema.safeParse({ title: "Laptop", targetAmount: 0 }).success).toBe(false);
  });

  it("never accepts zero or negative savings contributions", () => {
    expect(addGoalContributionSchema.safeParse({ amount: 0 }).success).toBe(false);
    expect(addGoalContributionSchema.safeParse({ amount: 50 }).success).toBe(true);
  });
});
