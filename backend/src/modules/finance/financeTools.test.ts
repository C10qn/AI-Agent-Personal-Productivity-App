import { describe, expect, it } from "vitest";

import { addSavingsContributionTool, createFinancialTransactionTool, createSavingsGoalTool, deleteFinancialTransactionTool, deleteSavingsGoalTool, getFinanceSummaryTool, listFinancialTransactionsTool } from "./financeTools.js";

describe("finance agent tools", () => {
  it("exposes validated, explicitly named finance actions", () => {
    expect(getFinanceSummaryTool.name).toBe("get_finance_summary");
    expect(createFinancialTransactionTool.inputSchema.safeParse({
      transactionType: "income", title: "Allowance", amount: 500, occurredAt: "2026-10-15T09:00:00+08:00",
    }).success).toBe(true);
    expect(createSavingsGoalTool.inputSchema.safeParse({ title: "Laptop", targetAmount: 3_000 }).success).toBe(true);
    expect(addSavingsContributionTool.name).toBe("add_savings_contribution");
    expect(listFinancialTransactionsTool.inputSchema.safeParse({ category: "Food" }).success).toBe(true);
    expect(deleteFinancialTransactionTool.inputSchema.safeParse({ id: "123e4567-e89b-12d3-a456-426614174000" }).success).toBe(true);
    expect(deleteSavingsGoalTool.name).toBe("delete_savings_goal");
    expect(deleteSavingsGoalTool.inputSchema.safeParse({ id: "123e4567-e89b-12d3-a456-426614174000" }).success).toBe(true);
  });
});
