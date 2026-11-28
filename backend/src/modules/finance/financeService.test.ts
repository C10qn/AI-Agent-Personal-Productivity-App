import { describe, expect, it, vi } from "vitest";

import { createFinanceService } from "./financeService.js";

describe("finance service payday income", () => {
  it("posts the profile salary once on or after the configured Malaysia payday", async () => {
    const salaryRow = { transaction_type: "income" as const, amount: 1_100, currency: "MYR", category: "Other", occurred_at: "2026-10-31T16:00:00.000Z" };
    const oldIncome = { transaction_type: "income" as const, amount: 200, currency: "MYR", category: "Other", occurred_at: "2026-10-01T00:00:00.000Z" };
    const expense = { transaction_type: "expense" as const, amount: 41, currency: "MYR", category: "Food", occurred_at: "2026-10-15T00:00:00.000Z" };
    const repository = {
      getFinancePreferences: vi.fn().mockResolvedValue({ data: { monthly_salary: 1_100, preferred_currency: "MYR", income_payday: 1, monthly_spending_target: 900 }, error: null }),
      materializeMonthlySalary: vi.fn().mockResolvedValue({ data: null, error: null }),
      removeMaterializedMonthlySalary: vi.fn().mockResolvedValue({ error: null }),
      listTransactionsForRange: vi.fn()
        .mockResolvedValueOnce({ data: [salaryRow], error: null })
        .mockResolvedValueOnce({ data: [oldIncome, expense, salaryRow], error: null })
        .mockResolvedValueOnce({ data: [oldIncome, expense, salaryRow], error: null }),
      listGoals: vi.fn().mockResolvedValue({ data: [], error: null }),
      listContributions: vi.fn().mockResolvedValue({ data: [{ amount: 100, currency: "MYR" }], error: null }),
      listActiveRecurringPayments: vi.fn().mockResolvedValue({ data: [], error: null }),
    };

    const summary = await createFinanceService(repository as never).getSummary(new Date("2026-11-02T04:00:00.000Z"));

    expect(repository.materializeMonthlySalary).toHaveBeenCalledWith({
      amount: 1_100,
      currency: "MYR",
      occurredAt: "2026-10-31T16:00:00.000Z",
      sourceKey: "profile-monthly-salary:2026-11",
    });
    expect(summary.profile).toEqual({ availableBalance: 1_159, currency: "MYR" });
    expect(summary.month.totalsByCurrency).toEqual([{ currency: "MYR", income: 1_100, expenses: 0, net: 1_100 }]);
  });

  it("does not credit the salary before payday and removes a stale automatic posting", async () => {
    const repository = {
      getFinancePreferences: vi.fn().mockResolvedValue({ data: { monthly_salary: 1_100, preferred_currency: "MYR", income_payday: 15, monthly_spending_target: null }, error: null }),
      materializeMonthlySalary: vi.fn(),
      removeMaterializedMonthlySalary: vi.fn().mockResolvedValue({ error: null }),
      listTransactionsForRange: vi.fn()
        .mockResolvedValueOnce({ data: [], error: null })
        .mockResolvedValueOnce({ data: [], error: null })
        .mockResolvedValueOnce({ data: [], error: null }),
      listGoals: vi.fn().mockResolvedValue({ data: [], error: null }),
      listContributions: vi.fn().mockResolvedValue({ data: [], error: null }),
      listActiveRecurringPayments: vi.fn().mockResolvedValue({ data: [], error: null }),
    };

    const summary = await createFinanceService(repository as never).getSummary(new Date("2026-11-14T04:00:00.000Z"));

    expect(repository.materializeMonthlySalary).not.toHaveBeenCalled();
    expect(repository.removeMaterializedMonthlySalary).toHaveBeenCalledWith("profile-monthly-salary:2026-11");
    expect(summary.month.totalsByCurrency).toEqual([]);
  });
});
