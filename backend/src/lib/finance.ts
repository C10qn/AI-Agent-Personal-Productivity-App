export type SavingsGoalRecord = {
  id: string;
  title: string;
  target_amount: number | string;
  saved_amount: number | string;
  currency: string;
  monthly_contribution: number | string | null;
  target_date: string | null;
  description: string | null;
  reference_url: string | null;
  status: "active" | "completed" | "archived";
};

export function toMoneyNumber(value: number | string | null | undefined) {
  if (typeof value === "number") return value;
  if (typeof value === "string") return Number(value);
  return 0;
}

function roundMoney(value: number) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function addMonths(date: Date, months: number) {
  const result = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + months, 1));
  return result.toISOString().slice(0, 10);
}

/** Shapes database goals into data that can be shown consistently by API clients. */
export function summarizeSavingsGoal(goal: SavingsGoalRecord, now = new Date()) {
  const targetAmount = toMoneyNumber(goal.target_amount);
  const savedAmount = toMoneyNumber(goal.saved_amount);
  const monthlyContribution = goal.monthly_contribution === null
    ? null
    : toMoneyNumber(goal.monthly_contribution);
  const remainingAmount = Math.max(0, roundMoney(targetAmount - savedAmount));
  const progressPercent = targetAmount > 0
    ? Math.min(100, Math.round((savedAmount / targetAmount) * 1_000) / 10)
    : 0;
  const monthsToTarget = monthlyContribution && monthlyContribution > 0 && remainingAmount > 0
    ? Math.ceil(remainingAmount / monthlyContribution)
    : 0;

  return {
    id: goal.id,
    title: goal.title,
    targetAmount,
    savedAmount,
    remainingAmount,
    currency: goal.currency,
    monthlyContribution,
    targetDate: goal.target_date,
    estimatedCompletionDate: monthsToTarget > 0 ? addMonths(now, monthsToTarget) : null,
    progressPercent,
    description: goal.description,
    referenceUrl: goal.reference_url,
    status: goal.status,
  };
}

/** The month boundary in Malaysia, expressed in UTC for timestamptz queries. */
export function malaysiaMonthWindow(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kuala_Lumpur",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(now);
  const value = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((part) => part.type === type)?.value);
  const start = new Date(Date.UTC(value("year"), value("month") - 1, 0, 16));
  const end = new Date(Date.UTC(value("year"), value("month"), 0, 16));
  return { start: start.toISOString(), end: end.toISOString() };
}

export function summarizeMonthlyTransactions(
  transactions: Array<{ transaction_type: "income" | "expense"; amount: number | string; currency: string }>,
) {
  const totals = new Map<string, { income: number; expenses: number }>();
  for (const transaction of transactions) {
    const current = totals.get(transaction.currency) ?? { income: 0, expenses: 0 };
    if (transaction.transaction_type === "income") current.income += toMoneyNumber(transaction.amount);
    else current.expenses += toMoneyNumber(transaction.amount);
    totals.set(transaction.currency, current);
  }

  return [...totals.entries()].map(([currency, total]) => ({
    currency,
    income: roundMoney(total.income),
    expenses: roundMoney(total.expenses),
    net: roundMoney(total.income - total.expenses),
  }));
}
