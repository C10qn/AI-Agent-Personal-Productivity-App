import { describe, expect, it } from "vitest";

import {
  financialTransactionInputSchema,
  financialTransactionUpdateSchema,
} from "./financialTransactions.js";

describe("financial transaction input", () => {
  it("accepts an expense and normalizes its currency", () => {
    const result = financialTransactionInputSchema.safeParse({
      transactionType: "expense",
      title: "Groceries",
      amount: 42.5,
      currency: "myr",
      category: "Food",
      occurredAt: "2026-09-30T12:00:00+08:00",
    });

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.currency).toBe("MYR");
    }
  });

  it("rejects zero or negative amounts", () => {
    expect(
      financialTransactionInputSchema.safeParse({
        transactionType: "income",
        title: "Allowance",
        amount: 0,
        occurredAt: "2026-09-30T12:00:00+08:00",
      }).success,
    ).toBe(false);
  });

  it("requires at least one change in an update", () => {
    expect(financialTransactionUpdateSchema.safeParse({}).success).toBe(false);
    expect(financialTransactionUpdateSchema.safeParse({ category: "Transport" }).success).toBe(true);
  });
});
