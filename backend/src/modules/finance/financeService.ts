import { malaysiaMonthKey, malaysiaMonthWindow, summarizeMoneyAllocation, summarizeMonthlySurplusHistory, summarizeMonthlyTransactions, summarizeSavingsGoal, toMoneyNumber } from "../../lib/finance.js";
import { ApplicationError, ResourceNotFoundError } from "../../shared/errors/applicationError.js";
import type { CreateFinancialTransaction, CreateSavingsGoal, TransactionCoachAdviceInput, UpdateFinancialTransaction, UpdateSavingsGoal } from "./financeSchemas.js";
import type { FinanceRepository } from "./financeRepository.js";

function databaseFailure(operation: string, cause: { message: string } | null) {
  return new ApplicationError("FINANCE_DATABASE_ERROR", `The ${operation} could not be completed.`, 500, {
    ...(process.env.NODE_ENV === "production" ? {} : { databaseMessage: cause?.message }),
  });
}

type CoachAdviceSummary = {
  coach: {
    configured: boolean;
    currency: string;
    monthlyRemainder: number | null;
    dailyGuide: number | null;
  };
};

type FinancePreferences = {
  monthly_salary: number | string | null;
  preferred_currency: string | null;
  income_payday: number | null;
  monthly_spending_target: number | string | null;
};

function malaysiaDateParts(now: Date) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kuala_Lumpur",
    year: "numeric",
    month: "numeric",
    day: "numeric",
  }).formatToParts(now);
  const value = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find((part) => part.type === type)?.value);
  return { year: value("year"), month: value("month"), day: value("day") };
}

function malaysiaMonthLength(year: number, month: number) {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/** The start of an individual Malaysia calendar day, stored as UTC. */
export function malaysiaDayStart(year: number, month: number, day: number) {
  return new Date(Date.UTC(year, month - 1, day - 1, 16)).toISOString();
}

/** Shared by HTTP and conversational flows so their financial warning is identical. */
export function buildTransactionCoachAdvice(summary: CoachAdviceSummary, input: TransactionCoachAdviceInput) {
  if (input.transactionType !== "expense") return null;
  const coach = summary.coach;
  if (!coach.configured || coach.currency !== input.currency || coach.dailyGuide === null) return null;
  const money = (value: number) => `${coach.currency} ${value.toFixed(2).replace(/\.00$/, "")}`;
  if (coach.monthlyRemainder !== null && coach.monthlyRemainder < 0) {
    return `Your current monthly plan is overcommitted by ${money(Math.abs(coach.monthlyRemainder))}. Review recurring payments or planned savings before adding more spending.`;
  }
  if (input.amount > coach.dailyGuide) {
    return `This ${money(input.amount)} expense is above your current daily guide of ${money(coach.dailyGuide)}. Consider spending less tomorrow to stay within your plan.`;
  }
  return null;
}

/** Business rules for recorded money and savings goals. Money is never inferred. */
export function createFinanceService(repository: FinanceRepository) {
  return {
    async getSummary(now = new Date()) {
      const { start, end } = malaysiaMonthWindow(now);
      const malaysiaNow = malaysiaDateParts(now);
      const historyStart = new Date(now);
      historyStart.setUTCMonth(historyStart.getUTCMonth() - 5, 1);
      historyStart.setUTCHours(0, 0, 0, 0);
      const { data: profileData, error: profileError } = await repository.getFinancePreferences();
      if (profileError) throw databaseFailure("finance preference retrieval", profileError);
      const preferences = (profileData ?? { monthly_salary: null, preferred_currency: "MYR", income_payday: 1, monthly_spending_target: null }) as FinancePreferences;
      const preferredCurrency = (preferences.preferred_currency ?? "MYR").toUpperCase();
      const payday = Math.min(Math.max(Number(preferences.income_payday ?? 1), 1), malaysiaMonthLength(malaysiaNow.year, malaysiaNow.month));
      const salarySourceKey = `profile-monthly-salary:${malaysiaMonthKey(now)}`;

      const monthlySalary = toMoneyNumber(preferences.monthly_salary);
      if (monthlySalary > 0 && malaysiaNow.day >= payday) {
        const { error: salaryPostingError } = await repository.materializeMonthlySalary({
          amount: monthlySalary,
          currency: preferredCurrency,
          occurredAt: malaysiaDayStart(malaysiaNow.year, malaysiaNow.month, payday),
          sourceKey: salarySourceKey,
        });
        if (salaryPostingError) throw databaseFailure("monthly salary posting", salaryPostingError);
      } else {
        // A profile change before payday must not leave a stale automatic
        // credit in the ledger. Manual income has no source key and is never touched.
        const { error: salaryRemovalError } = await repository.removeMaterializedMonthlySalary(salarySourceKey);
        if (salaryRemovalError) throw databaseFailure("monthly salary synchronisation", salaryRemovalError);
      }

      const [{ data: monthRows, error: monthError }, { data: allRows, error: allError }, { data: activeGoals, error: activeGoalsError }, { data: contributionRows, error: contributionsError }, { data: historyRows, error: historyError }, { data: recurringPayments, error: paymentsError }] = await Promise.all([
        repository.listTransactionsForRange(start, end),
        repository.listTransactionsForRange("1970-01-01T00:00:00.000Z", new Date("2100-01-01T00:00:00.000Z").toISOString()),
        repository.listGoals("active"),
        repository.listContributions(),
        repository.listTransactionsForRange(historyStart.toISOString(), end),
        repository.listActiveRecurringPayments(),
      ]);
      if (monthError || allError || activeGoalsError || contributionsError || historyError || paymentsError) throw databaseFailure("finance summary retrieval", monthError ?? allError ?? activeGoalsError ?? contributionsError ?? historyError ?? paymentsError);
      const allocation = summarizeMoneyAllocation(allRows ?? [], contributionRows ?? []);
      const primaryAllocation = allocation.find((balance) => balance.currency === preferredCurrency) ?? null;
      const monthTotals = summarizeMonthlyTransactions(monthRows ?? []);
      const primaryMonthTotal = monthTotals.find((total) => total.currency === preferredCurrency) ?? null;
      const currency = preferredCurrency;
      // Coach planning uses the same salary baseline shown in the monthly
      // summary, plus any additional income transactions recorded this month.
      const expectedMonthlyIncome = primaryMonthTotal && primaryMonthTotal.income > 0 ? primaryMonthTotal.income : null;
      const recurringPaymentTotal = (recurringPayments ?? []).filter((item) => item.currency === currency).reduce((sum, item) => sum + Number(item.amount), 0);
      const plannedGoalContributions = (activeGoals ?? []).filter((goal) => goal.currency === currency).reduce((sum, goal) => sum + (goal.monthly_contribution === null ? 0 : Number(goal.monthly_contribution)), 0);
      const monthlyRemainder = expectedMonthlyIncome === null ? null : Math.round((expectedMonthlyIncome - recurringPaymentTotal - plannedGoalContributions) * 100) / 100;
      const daysRemaining = Math.max(1, malaysiaMonthLength(malaysiaNow.year, malaysiaNow.month) - malaysiaNow.day + 1);
      const monthlySpendingTarget = preferences.monthly_spending_target === null ? null : toMoneyNumber(preferences.monthly_spending_target);
      const spentThisMonth = primaryMonthTotal?.currency === currency ? primaryMonthTotal.expenses : 0;
      return {
        // Existing goal progress may have been saved before this app was used,
        // but a recorded Add money contribution reserves current cash. Show
        // that contribution-adjusted amount as the available balance.
        profile: primaryAllocation
          ? { availableBalance: primaryAllocation.freeToUse, currency: primaryAllocation.currency }
          : primaryMonthTotal
            ? { availableBalance: primaryMonthTotal.net, currency: primaryMonthTotal.currency }
            : null,
        month: { start, end, totalsByCurrency: monthTotals },
        preferences: { currency, incomePayday: payday, monthlySpendingTarget },
        budget: monthlySpendingTarget === null ? null : {
          currency,
          target: monthlySpendingTarget,
          spent: spentThisMonth,
          remaining: Math.round((monthlySpendingTarget - spentThisMonth) * 100) / 100,
        },
        allocation: { byCurrency: allocation },
        monthlySurplusHistory: summarizeMonthlySurplusHistory(historyRows ?? []),
        savingsGoals: (activeGoals ?? []).map((goal) => summarizeSavingsGoal(goal, now)),
        coach: {
          configured: expectedMonthlyIncome !== null,
          currency,
          expectedMonthlyIncome,
          recurringPaymentTotal: Math.round(recurringPaymentTotal * 100) / 100,
          plannedGoalContributions: Math.round(plannedGoalContributions * 100) / 100,
          monthlyRemainder,
          dailyGuide: monthlyRemainder === null ? null : Math.max(0, Math.round((monthlyRemainder / daysRemaining) * 100) / 100),
          daysRemaining,
          feasible: monthlyRemainder === null ? null : monthlyRemainder >= 0,
          recurringPayments: recurringPayments ?? [],
        },
      };
    },
    async listTransactions(filters: { transactionType?: "income" | "expense"; category?: string; from?: string; to?: string }) {
      const { data, error } = await repository.listTransactions(filters);
      if (error) throw databaseFailure("financial transaction retrieval", error);
      return data ?? [];
    },
    async createTransaction(input: CreateFinancialTransaction) {
      const { data, error } = await repository.createTransaction(input);
      if (error || !data) throw databaseFailure("financial transaction creation", error);
      return data;
    },
    async updateTransaction(id: string, input: UpdateFinancialTransaction) {
      const { data, error } = await repository.updateTransaction(id, input);
      if (error) throw databaseFailure("financial transaction update", error);
      if (!data) throw new ResourceNotFoundError("Financial transaction");
      return data;
    },
    async deleteTransaction(id: string) {
      const { data, error } = await repository.deleteTransaction(id);
      if (error) throw databaseFailure("financial transaction deletion", error);
      if (!data) throw new ResourceNotFoundError("Financial transaction");
    },
    async listGoals(status?: "active" | "completed" | "archived") {
      const { data, error } = await repository.listGoals(status);
      if (error) throw databaseFailure("savings-goal retrieval", error);
      return data ?? [];
    },
    async createGoal(input: CreateSavingsGoal) {
      const { data, error } = await repository.createGoal(input);
      if (error || !data) throw databaseFailure("savings-goal creation", error);
      return data;
    },
    async updateGoal(id: string, input: UpdateSavingsGoal) {
      const { data, error } = await repository.updateGoal(id, input);
      if (error) throw databaseFailure("savings-goal update", error);
      if (!data) throw new ResourceNotFoundError("Savings goal");
      return data;
    },
    async deleteGoal(id: string) {
      const { data, error } = await repository.deleteGoal(id);
      if (error) throw databaseFailure("savings-goal deletion", error);
      if (!data) throw new ResourceNotFoundError("Savings goal");
    },
    async addGoalContribution(goalId: string, amount: number, note: string | null, contributedAt?: string) {
      const { data: goal, error: goalError } = await repository.findGoal(goalId);
      if (goalError) throw databaseFailure("savings-goal retrieval", goalError);
      if (!goal || goal.status !== "active") throw new ResourceNotFoundError("Active savings goal");

      const remaining = Number(goal.target_amount) - Number(goal.saved_amount);
      if (amount > remaining) {
        throw new ApplicationError("SAVINGS_GOAL_TARGET_EXCEEDED", "This contribution is larger than the amount remaining for this goal.", 400);
      }

      const summary = await this.getSummary();
      const balance = summary.allocation.byCurrency.find((item) => item.currency === goal.currency);
      const freeToUse = balance?.freeToUse ?? 0;
      if (amount > freeToUse) {
        throw new ApplicationError("SAVINGS_ALLOCATION_EXCEEDS_AVAILABLE", `Only ${goal.currency} ${Math.max(0, freeToUse).toFixed(2)} is available to allocate.`, 400);
      }

      const { data, error } = await repository.addGoalContribution(goalId, amount, note, contributedAt);
      if (error || !data) throw databaseFailure("savings contribution", error);
      return data;
    },
    async listGoalContributions(goalId: string) {
      const { data: goal, error: goalError } = await repository.findGoal(goalId);
      if (goalError) throw databaseFailure("savings-goal retrieval", goalError);
      if (!goal) throw new ResourceNotFoundError("Savings goal");
      const { data, error } = await repository.listGoalContributions(goalId);
      if (error) throw databaseFailure("savings contribution retrieval", error);
      return data ?? [];
    },
    /**
     * A fast, deterministic post-save guardrail. It uses the same user-owned
     * Finance Coach inputs exposed to the agent, so a manual save does not
     * need another slow and potentially speculative model request.
     */
    async getTransactionCoachAdvice(input: TransactionCoachAdviceInput) {
      const summary = await this.getSummary();
      return buildTransactionCoachAdvice(summary, input);
    },
  };
}
export type FinanceService = ReturnType<typeof createFinanceService>;
