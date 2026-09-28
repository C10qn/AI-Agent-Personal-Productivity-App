import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { ExpenseForm } from '../components/ExpenseForm';
import { ScreenContainer } from '../components/ScreenContainer';
import { useAuth } from '../context/AuthContext';
import {
  createExpense,
  deleteExpense,
  getExpenses,
  updateExpense,
} from '../services/expenseService';
import { colors } from '../theme/colors';
import type { Expense, ExpenseFormValues } from '../types/finance';
import { buildExpenseSummary, formatCurrency, formatShortDate } from '../utils/financeSummary';

function parseExpenseForm(values: ExpenseFormValues) {
  const title = values.title.trim();
  const amount = Number(values.amount.trim());
  const spentAtDate = new Date(`${values.spentAt.trim()}T12:00:00`);
  const notes = values.notes.trim();

  if (!title) {
    throw new Error('Please enter an expense title.');
  }

  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error('Please enter a valid amount.');
  }

  if (Number.isNaN(spentAtDate.getTime())) {
    throw new Error('Please enter the date using YYYY-MM-DD format.');
  }

  return {
    title,
    amount: Number(amount.toFixed(2)),
    category: values.category,
    spentAt: spentAtDate.toISOString(),
    notes: notes || null,
  };
}

export function FinanceScreen() {
  const { user } = useAuth();
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);

  const summary = useMemo(() => buildExpenseSummary(expenses), [expenses]);
  const categoryExpenses = useMemo(() => {
    if (!selectedCategory) {
      return [];
    }

    return expenses.filter((expense) => expense.category === selectedCategory);
  }, [expenses, selectedCategory]);

  const loadExpenses = useCallback(
    async (refreshing = false) => {
      if (!user) {
        return;
      }

      if (refreshing) {
        setIsRefreshing(true);
      } else {
        setIsLoading(true);
      }

      setErrorMessage(null);

      try {
        const records = await getExpenses(user.id);
        setExpenses(records);
      } catch (error) {
        setErrorMessage(error instanceof Error ? error.message : 'Failed to load expenses.');
      } finally {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    },
    [user],
  );

  useEffect(() => {
    loadExpenses();
  }, [loadExpenses]);

  function openNewExpenseForm() {
    setEditingExpense(null);
    setIsFormOpen(true);
    setSelectedCategory(null);
    setErrorMessage(null);
  }

  function openEditExpenseForm(expense: Expense) {
    setEditingExpense(expense);
    setIsFormOpen(true);
    setErrorMessage(null);
  }

  function closeForm() {
    setEditingExpense(null);
    setIsFormOpen(false);
  }

  function openCategoryDetail(category: string) {
    setSelectedCategory(category);
    setIsFormOpen(false);
    setEditingExpense(null);
    setErrorMessage(null);
  }

  function closeCategoryDetail() {
    setSelectedCategory(null);
    setErrorMessage(null);
  }

  async function handleSubmit(values: ExpenseFormValues) {
    if (!user) {
      return;
    }

    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      const parsed = parseExpenseForm(values);
      const savedExpense = editingExpense
        ? await updateExpense(editingExpense.id, { userId: user.id, ...parsed })
        : await createExpense({ userId: user.id, ...parsed });

      setExpenses((currentExpenses) => {
        if (!editingExpense) {
          return [savedExpense, ...currentExpenses];
        }

        return currentExpenses.map((expense) =>
          expense.id === savedExpense.id ? savedExpense : expense,
        );
      });
      closeForm();
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Failed to save expense.');
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleDelete(expense: Expense) {
    if (!user) {
      return;
    }

    const deleteRecord = async () => {
      setErrorMessage(null);

      try {
        await deleteExpense(expense.id, user.id);
        setExpenses((currentExpenses) =>
          currentExpenses.filter((currentExpense) => currentExpense.id !== expense.id),
        );
      } catch (error) {
        setErrorMessage(error instanceof Error ? error.message : 'Failed to delete expense.');
      }
    };

    const browserConfirm = (globalThis as { confirm?: (message: string) => boolean }).confirm;

    if (browserConfirm) {
      if (browserConfirm(`Delete "${expense.title}"?`)) {
        await deleteRecord();
      }
      return;
    }

    Alert.alert('Delete expense', `Delete "${expense.title}"?`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: deleteRecord },
    ]);
  }

  if (selectedCategory) {
    return (
      <ScreenContainer
        refreshControl={
          <RefreshControl refreshing={isRefreshing} onRefresh={() => loadExpenses(true)} />
        }
      >
        <View style={styles.detailHeader}>
          <Pressable
            accessibilityRole="button"
            onPress={closeCategoryDetail}
            style={({ pressed }) => [styles.backButton, pressed && styles.buttonPressed]}
          >
            <Ionicons name="arrow-back" size={22} color={colors.text} />
          </Pressable>
          <View style={styles.detailTitleGroup}>
            <Text style={styles.title}>{selectedCategory} Expenses</Text>
            <Text style={styles.subtitle}>
              {categoryExpenses.length} spending record{categoryExpenses.length === 1 ? '' : 's'}
            </Text>
          </View>
        </View>

        {errorMessage ? <Text style={styles.errorText}>{errorMessage}</Text> : null}

        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Expenses</Text>
            {isLoading ? <ActivityIndicator color={colors.primary} /> : null}
          </View>

          {!isLoading && categoryExpenses.length === 0 ? (
            <Text style={styles.emptyText}>No expenses in this category.</Text>
          ) : null}

          {categoryExpenses.map((expense) => (
            <ExpenseListItem
              expense={expense}
              key={expense.id}
              onDelete={handleDelete}
              onEdit={openEditExpenseForm}
            />
          ))}
        </View>
      </ScreenContainer>
    );
  }

  return (
    <ScreenContainer
      refreshControl={
        <RefreshControl refreshing={isRefreshing} onRefresh={() => loadExpenses(true)} />
      }
    >
      <View style={styles.header}>
        <View>
          <Text style={styles.title}>Finance</Text>
          <Text style={styles.subtitle}>Track spending records and monthly totals.</Text>
        </View>
        <Pressable
          accessibilityRole="button"
          onPress={openNewExpenseForm}
          style={({ pressed }) => [styles.iconButton, pressed && styles.buttonPressed]}
        >
          <Ionicons name="add" size={24} color={colors.surface} />
        </Pressable>
      </View>

      {isFormOpen ? (
        <ExpenseForm
          expense={editingExpense}
          isSubmitting={isSubmitting}
          onCancel={closeForm}
          onSubmit={handleSubmit}
        />
      ) : null}

      {errorMessage ? <Text style={styles.errorText}>{errorMessage}</Text> : null}

      <View style={styles.summaryGrid}>
        <View style={styles.summaryCard}>
          <Text style={styles.summaryLabel}>This Month</Text>
          <Text style={styles.summaryValue}>{formatCurrency(summary.monthlyTotal)}</Text>
        </View>
        <View style={styles.summaryCard}>
          <Text style={styles.summaryLabel}>Expenses</Text>
          <Text style={styles.summaryValue}>{summary.expenseCount}</Text>
        </View>
        <View style={styles.summaryCard}>
          <Text style={styles.summaryLabel}>Largest</Text>
          <Text style={styles.summaryValue}>
            {summary.largestExpense ? formatCurrency(summary.largestExpense.amount) : 'RM 0.00'}
          </Text>
        </View>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Category Summary</Text>
        {summary.categoryTotals.length > 0 ? (
          summary.categoryTotals.map((item) => (
            <Pressable
              accessibilityRole="button"
              key={item.category}
              onPress={() => openCategoryDetail(item.category)}
              style={({ pressed }) => [styles.categoryRow, pressed && styles.categoryRowPressed]}
            >
              <Text style={styles.categoryName}>{item.category}</Text>
              <View style={styles.categorySide}>
                <Text style={styles.categoryAmount}>{formatCurrency(item.total)}</Text>
                <Ionicons name="chevron-forward" size={17} color={colors.mutedText} />
              </View>
            </Pressable>
          ))
        ) : (
          <Text style={styles.emptyText}>No spending recorded for this month.</Text>
        )}
      </View>

      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Recent Expenses</Text>
          {isLoading ? <ActivityIndicator color={colors.primary} /> : null}
        </View>

        {!isLoading && expenses.length === 0 ? (
          <Text style={styles.emptyText}>No expenses yet.</Text>
        ) : null}

        {expenses.map((expense) => (
          <ExpenseListItem
            expense={expense}
            key={expense.id}
            onDelete={handleDelete}
            onEdit={openEditExpenseForm}
          />
        ))}
      </View>
    </ScreenContainer>
  );
}

type ExpenseListItemProps = {
  expense: Expense;
  onDelete: (expense: Expense) => void;
  onEdit: (expense: Expense) => void;
};

function ExpenseListItem({ expense, onDelete, onEdit }: ExpenseListItemProps) {
  return (
    <View style={styles.expenseItem}>
      <View style={styles.expenseMain}>
        <Text style={styles.expenseTitle}>{expense.title}</Text>
        <Text style={styles.expenseMeta}>
          {expense.category} · {formatShortDate(expense.spent_at)}
        </Text>
        {expense.notes ? <Text style={styles.expenseNotes}>{expense.notes}</Text> : null}
      </View>
      <View style={styles.expenseSide}>
        <Text style={styles.expenseAmount}>{formatCurrency(expense.amount)}</Text>
        <View style={styles.rowActions}>
          <Pressable
            accessibilityRole="button"
            onPress={() => onEdit(expense)}
            style={({ pressed }) => [styles.smallIconButton, pressed && styles.buttonPressed]}
          >
            <Ionicons name="create-outline" size={18} color={colors.primary} />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={() => onDelete(expense)}
            style={({ pressed }) => [styles.smallIconButton, pressed && styles.buttonPressed]}
          >
            <Ionicons name="trash-outline" size={18} color={colors.accent} />
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 14,
    marginBottom: 18,
  },
  detailHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 18,
  },
  detailTitleGroup: {
    flex: 1,
    minWidth: 0,
  },
  backButton: {
    width: 42,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
    backgroundColor: colors.surface,
  },
  title: {
    color: colors.text,
    fontSize: 26,
    fontWeight: '800',
  },
  subtitle: {
    marginTop: 4,
    color: colors.mutedText,
    fontSize: 15,
  },
  iconButton: {
    width: 46,
    height: 46,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
    backgroundColor: colors.primary,
  },
  buttonPressed: {
    opacity: 0.72,
  },
  errorText: {
    marginTop: 14,
    color: colors.accent,
    fontSize: 14,
    lineHeight: 20,
  },
  summaryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 18,
  },
  summaryCard: {
    flexGrow: 1,
    flexBasis: 145,
    minHeight: 92,
    justifyContent: 'space-between',
    padding: 16,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
    backgroundColor: colors.surface,
  },
  summaryLabel: {
    color: colors.mutedText,
    fontSize: 13,
    fontWeight: '700',
    textTransform: 'uppercase',
  },
  summaryValue: {
    color: colors.text,
    fontSize: 22,
    fontWeight: '800',
  },
  section: {
    marginTop: 18,
    padding: 18,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
    backgroundColor: colors.surface,
  },
  sectionHeader: {
    minHeight: 24,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  sectionTitle: {
    color: colors.text,
    fontSize: 18,
    fontWeight: '700',
  },
  categoryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 14,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  categoryRowPressed: {
    opacity: 0.72,
  },
  categorySide: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  categoryName: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '600',
  },
  categoryAmount: {
    color: colors.primary,
    fontSize: 15,
    fontWeight: '700',
  },
  emptyText: {
    marginTop: 12,
    color: colors.mutedText,
    fontSize: 15,
    lineHeight: 22,
  },
  expenseItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  expenseMain: {
    flex: 1,
    minWidth: 0,
  },
  expenseTitle: {
    color: colors.text,
    fontSize: 16,
    fontWeight: '700',
  },
  expenseMeta: {
    marginTop: 4,
    color: colors.mutedText,
    fontSize: 13,
  },
  expenseNotes: {
    marginTop: 6,
    color: colors.mutedText,
    fontSize: 14,
    lineHeight: 20,
  },
  expenseSide: {
    alignItems: 'flex-end',
    gap: 10,
  },
  expenseAmount: {
    color: colors.text,
    fontSize: 16,
    fontWeight: '800',
  },
  rowActions: {
    flexDirection: 'row',
    gap: 8,
  },
  smallIconButton: {
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
    backgroundColor: colors.surface,
  },
});
