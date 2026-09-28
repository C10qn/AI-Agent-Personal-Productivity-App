import { supabase } from '../lib/supabase';
import type { Expense } from '../types/finance';

type ExpenseMutationInput = {
  userId: string;
  title: string;
  amount: number;
  category: string;
  spentAt: string;
  notes?: string | null;
};

type ExpenseRow = Omit<Expense, 'amount'> & {
  amount: number | string;
};

function mapExpense(row: ExpenseRow): Expense {
  return {
    ...row,
    amount: Number(row.amount),
  };
}

export async function getExpenses(userId: string): Promise<Expense[]> {
  const { data, error } = await supabase
    .from('expenses')
    .select('*')
    .eq('user_id', userId)
    .order('spent_at', { ascending: false });

  if (error) {
    throw new Error(error.message);
  }

  return (data ?? []).map((row) => mapExpense(row as ExpenseRow));
}

export async function createExpense(input: ExpenseMutationInput): Promise<Expense> {
  const { data, error } = await supabase
    .from('expenses')
    .insert({
      user_id: input.userId,
      title: input.title,
      amount: input.amount,
      category: input.category,
      spent_at: input.spentAt,
      notes: input.notes,
    })
    .select('*')
    .single();

  if (error) {
    throw new Error(error.message);
  }

  return mapExpense(data as ExpenseRow);
}

export async function updateExpense(
  expenseId: string,
  input: ExpenseMutationInput,
): Promise<Expense> {
  const { data, error } = await supabase
    .from('expenses')
    .update({
      title: input.title,
      amount: input.amount,
      category: input.category,
      spent_at: input.spentAt,
      notes: input.notes,
    })
    .eq('id', expenseId)
    .eq('user_id', input.userId)
    .select('*')
    .single();

  if (error) {
    throw new Error(error.message);
  }

  return mapExpense(data as ExpenseRow);
}

export async function deleteExpense(expenseId: string, userId: string): Promise<void> {
  const { error } = await supabase
    .from('expenses')
    .delete()
    .eq('id', expenseId)
    .eq('user_id', userId);

  if (error) {
    throw new Error(error.message);
  }
}
