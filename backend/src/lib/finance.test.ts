import { describe, expect, it } from "vitest";

import {
  malaysiaMonthKey,
  malaysiaMonthWindow,
  summarizeMoneyAllocation,
  summarizeMonthlySurplusHistory,
  summarizeMonthlyTransactions,
  summarizeSavingsGoal,
} from "./finance.js";

describe("finance summaries", () => {
  it("shows goal progress and estimates completion from a monthly contribution", () => {
    expect(summarizeSavingsGoal({
      id: "goal-1",
      title: "MacBook Air",
      target_amount: "4800",
      saved_amount: "800",
      currency: "MYR",
      monthly_contribution: "400",
      target_date: null,
      description: null,
      reference_url: null,
      status: "active",
    }, new Date("2026-10-08T00:00:00.000Z"))).toMatchObject({
      remainingAmount: 4000,
      progressPercent: 16.7,
      estimatedCompletionDate: "2027-08-01",
    });
  });

  it("keeps monthly totals separate by currency instead of combining unlike values", () => {
    expect(summarizeMonthlyTransactions([
      { transaction_type: "income", amount: "1000", currency: "MYR" },
      { transaction_type: "expense", amount: "125.5", currency: "MYR" },
      { transaction_type: "expense", amount: "20", currency: "USD" },
    ])).toEqual([
      { currency: "MYR", income: 1000, expenses: 125.5, net: 874.5 },
      { currency: "USD", income: 0, expenses: 20, net: -20 },
    ]);
  });

  it("uses Malaysia calendar months for transaction queries", () => {
    expect(malaysiaMonthWindow(new Date("2026-10-08T00:00:00.000Z"))).toEqual({
      start: "2026-09-30T16:00:00.000Z",
      end: "2026-10-31T16:00:00.000Z",
    });
  });

  it("builds a stable Malaysia month key for monthly salary idempotency", () => {
    expect(malaysiaMonthKey(new Date("2026-10-31T16:30:00.000Z"))).toBe("2026-11");
  });

  it("keeps unallocated money separate from recorded savings contributions", () => {
    expect(summarizeMoneyAllocation([
      { transaction_type: "income", amount: 1000, currency: "MYR" },
      { transaction_type: "expense", amount: 250, currency: "MYR" },
    ], [
      { currency: "MYR", amount: 300 },
    ])).toEqual([{
      currency: "MYR", availableBalance: 750, allocatedToGoals: 300, freeToUse: 450, unallocatedMoney: 450, allocationShortfall: 0,
    }]);
  });

  it("groups surplus history by Malaysia month without mixing currencies", () => {
    expect(summarizeMonthlySurplusHistory([
      { transaction_type: "income", amount: 500, currency: "MYR", occurred_at: "2026-09-30T16:30:00.000Z" },
      { transaction_type: "expense", amount: 120, currency: "MYR", occurred_at: "2026-10-15T04:00:00.000Z" },
      { transaction_type: "income", amount: 10, currency: "USD", occurred_at: "2026-10-15T04:00:00.000Z" },
    ])).toEqual([
      { month: "2026-10", currency: "MYR", income: 500, expenses: 120, net: 380 },
      { month: "2026-10", currency: "USD", income: 10, expenses: 0, net: 10 },
    ]);
  });
});
