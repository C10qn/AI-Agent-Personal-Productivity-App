export const expenseCategories = [
  'Food',
  'Transport',
  'Shopping',
  'Bills',
  'Health',
  'Education',
  'Entertainment',
  'Other',
] as const;

export type ExpenseCategory = (typeof expenseCategories)[number];

export type Expense = {
  id: string;
  user_id: string;
  title: string;
  amount: number;
  category: string;
  spent_at: string;
  notes: string | null;
  created_at: string;
  updated_at: string;
};

export type ExpenseFormValues = {
  title: string;
  amount: string;
  category: ExpenseCategory;
  spentAt: string;
  notes: string;
};

export type ExpenseSummary = {
  monthlyTotal: number;
  expenseCount: number;
  largestExpense: Expense | null;
  categoryTotals: Array<{
    category: string;
    total: number;
  }>;
};
