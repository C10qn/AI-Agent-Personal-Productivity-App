import { createSupabaseClient } from "../../lib/supabase.js";
import type { CreateFinancialTransaction, CreateSavingsGoal, UpdateFinancialTransaction, UpdateSavingsGoal } from "./financeSchemas.js";

/** Keeps the finance table and RPC details outside controllers and agent tools. */
export function createFinanceRepository(accessToken: string, userId: string) {
  const client = createSupabaseClient(accessToken);
  const transactionRow = (input: CreateFinancialTransaction | UpdateFinancialTransaction) => {
    const value = input as UpdateFinancialTransaction;
    const row: Record<string, unknown> = {};
    if (value.transactionType !== undefined) row.transaction_type = value.transactionType;
    if (value.title !== undefined) row.title = value.title;
    if (value.amount !== undefined) row.amount = value.amount;
    if (value.currency !== undefined) row.currency = value.currency;
    if ("category" in value) row.category = value.category;
    if (value.occurredAt !== undefined) row.occurred_at = value.occurredAt;
    if ("notes" in value) row.notes = value.notes;
    if ("planOccurrenceId" in value) row.plan_occurrence_id = value.planOccurrenceId;
    return row;
  };
  const goalRow = (input: CreateSavingsGoal | UpdateSavingsGoal) => {
    const value = input as UpdateSavingsGoal;
    const row: Record<string, unknown> = {};
    if (value.title !== undefined) row.title = value.title;
    if (value.targetAmount !== undefined) row.target_amount = value.targetAmount;
    if (value.savedAmount !== undefined) row.saved_amount = value.savedAmount;
    if (value.currency !== undefined) row.currency = value.currency;
    if ("monthlyContribution" in value) row.monthly_contribution = value.monthlyContribution;
    if ("targetDate" in value) row.target_date = value.targetDate;
    if ("description" in value) row.description = value.description;
    if ("referenceUrl" in value) row.reference_url = value.referenceUrl;
    if (value.status !== undefined) row.status = value.status;
    return row;
  };

  return {
    getFinancePreferences() {
      return client.from("profiles").select("monthly_salary, preferred_currency, income_payday, monthly_spending_target").eq("id", userId).maybeSingle();
    },
    /**
     * Materializes the profile salary in the normal transaction ledger. The
     * user/source key uniqueness constraint makes this safe to call whenever
     * a monthly summary is opened and prevents duplicate monthly credits.
     */
    materializeMonthlySalary(input: { amount: number; currency: string; occurredAt: string; sourceKey: string }) {
      return client.from("financial_transactions").upsert({
        user_id: userId,
        transaction_type: "income",
        title: "Monthly salary",
        amount: input.amount,
        currency: input.currency,
        category: "Other",
        occurred_at: input.occurredAt,
        notes: "Added automatically from your profile salary.",
        source_key: input.sourceKey,
      }, { onConflict: "user_id,source_key" });
    },
    removeMaterializedMonthlySalary(sourceKey: string) {
      return client.from("financial_transactions").delete().eq("user_id", userId).eq("source_key", sourceKey);
    },
    listTransactions(filters: { transactionType?: string; category?: string; from?: string; to?: string }) {
      let query = client.from("financial_transactions").select().eq("user_id", userId).order("occurred_at", { ascending: false });
      if (filters.transactionType) query = query.eq("transaction_type", filters.transactionType);
      if (filters.category) query = query.eq("category", filters.category);
      if (filters.from) query = query.gte("occurred_at", filters.from);
      if (filters.to) query = query.lte("occurred_at", filters.to);
      return query;
    },
    listTransactionsForRange(from: string, to: string) {
      return client.from("financial_transactions").select("transaction_type, amount, currency, category, occurred_at")
        .eq("user_id", userId).gte("occurred_at", from).lt("occurred_at", to);
    },
    createTransaction(input: CreateFinancialTransaction) {
      return client.from("financial_transactions").insert({ user_id: userId, ...transactionRow(input) }).select().single();
    },
    updateTransaction(id: string, input: UpdateFinancialTransaction) {
      return client.from("financial_transactions").update(transactionRow(input)).eq("id", id).eq("user_id", userId).select().maybeSingle();
    },
    deleteTransaction(id: string) {
      return client.from("financial_transactions").delete().eq("id", id).eq("user_id", userId).select("id").maybeSingle();
    },
    listGoals(status?: string) {
      let query = client.from("savings_goals").select().eq("user_id", userId).order("created_at", { ascending: false });
      if (status) query = query.eq("status", status);
      return query;
    },
    findGoal(id: string) {
      return client.from("savings_goals").select().eq("id", id).eq("user_id", userId).maybeSingle();
    },
    createGoal(input: CreateSavingsGoal) {
      return client.from("savings_goals").insert({ user_id: userId, ...goalRow(input) }).select().single();
    },
    updateGoal(id: string, input: UpdateSavingsGoal) {
      return client.from("savings_goals").update(goalRow(input)).eq("id", id).eq("user_id", userId).select().maybeSingle();
    },
    deleteGoal(id: string) {
      return client.from("savings_goals").delete().eq("id", id).eq("user_id", userId).select("id").maybeSingle();
    },
    addGoalContribution(goalId: string, amount: number, note: string | null, contributedAt: string | undefined) {
      return client.rpc("record_savings_goal_contribution", {
        p_goal_id: goalId, p_amount: amount, p_note: note, p_contributed_at: contributedAt ?? new Date().toISOString(),
      });
    },
    listGoalContributions(goalId: string) {
      return client.from("savings_goal_contributions").select("id, amount, currency, note, contributed_at")
        .eq("goal_id", goalId).eq("user_id", userId).order("contributed_at", { ascending: false });
    },
    listContributions() {
      return client.from("savings_goal_contributions").select("amount, currency").eq("user_id", userId);
    },
    listActiveRecurringPayments() {
      return client.from("recurring_plans")
        .select("id, title, amount, currency, due_day, frequency, starts_at, ends_at, reminder_offsets")
        .eq("user_id", userId).eq("plan_type", "payment").eq("status", "active")
        .order("starts_at", { ascending: true });
    },
  };
}
export type FinanceRepository = ReturnType<typeof createFinanceRepository>;
