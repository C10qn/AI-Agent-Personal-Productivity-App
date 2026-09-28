import type { Expense, ExpenseSummary } from '../types/finance';

function isCurrentMonth(isoDate: string) {
  const date = new Date(isoDate);
  const now = new Date();

  return date.getFullYear() === now.getFullYear() && date.getMonth() === now.getMonth();
}

export function buildExpenseSummary(expenses: Expense[]): ExpenseSummary {
  const currentMonthExpenses = expenses.filter((expense) => isCurrentMonth(expense.spent_at));
  const categoryMap = new Map<string, number>();

  let monthlyTotal = 0;
  let largestExpense: Expense | null = null;

  currentMonthExpenses.forEach((expense) => {
    monthlyTotal += expense.amount;
    categoryMap.set(expense.category, (categoryMap.get(expense.category) ?? 0) + expense.amount);

    if (!largestExpense || expense.amount > largestExpense.amount) {
      largestExpense = expense;
    }
  });

  const categoryTotals = Array.from(categoryMap.entries())
    .map(([category, total]) => ({ category, total }))
    .sort((first, second) => second.total - first.total);

  return {
    monthlyTotal,
    expenseCount: currentMonthExpenses.length,
    largestExpense,
    categoryTotals,
  };
}

export function formatCurrency(amount: number) {
  return `RM ${amount.toFixed(2)}`;
}

export function formatShortDate(isoDate: string) {
  return new Intl.DateTimeFormat('en-MY', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(new Date(isoDate));
}
