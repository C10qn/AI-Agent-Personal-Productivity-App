import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { DatePickerField } from './DatePickerField';
import { colors } from '../theme/colors';
import type { Expense, ExpenseCategory, ExpenseFormValues } from '../types/finance';
import { expenseCategories } from '../types/finance';
import { getDateInputValue, getTodayDateKey } from '../utils/scheduleDates';

type ExpenseFormProps = {
  expense?: Expense | null;
  isSubmitting: boolean;
  onCancel: () => void;
  onSubmit: (values: ExpenseFormValues) => void;
};

function getTodayInputDate() {
  return getTodayDateKey();
}

function getInputDateFromExpense(expense: Expense) {
  return getDateInputValue(expense.spent_at);
}

export function ExpenseForm({ expense, isSubmitting, onCancel, onSubmit }: ExpenseFormProps) {
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState<ExpenseCategory>('Food');
  const [spentAt, setSpentAt] = useState(getTodayInputDate());
  const [notes, setNotes] = useState('');

  useEffect(() => {
    if (!expense) {
      setTitle('');
      setAmount('');
      setCategory('Food');
      setSpentAt(getTodayInputDate());
      setNotes('');
      return;
    }

    setTitle(expense.title);
    setAmount(expense.amount.toFixed(2));
    setCategory(
      expenseCategories.includes(expense.category as ExpenseCategory)
        ? (expense.category as ExpenseCategory)
        : 'Other',
    );
    setSpentAt(getInputDateFromExpense(expense));
    setNotes(expense.notes ?? '');
  }, [expense]);

  return (
    <View style={styles.card}>
      <Text style={styles.title}>{expense ? 'Edit expense' : 'Add expense'}</Text>

      <TextInput
        onChangeText={setTitle}
        placeholder="Title"
        placeholderTextColor={colors.mutedText}
        style={styles.input}
        value={title}
      />

      <TextInput
        keyboardType="decimal-pad"
        onChangeText={setAmount}
        placeholder="Amount"
        placeholderTextColor={colors.mutedText}
        style={styles.input}
        value={amount}
      />

      <Text style={styles.label}>Category</Text>
      <View style={styles.categoryGrid}>
        {expenseCategories.map((item) => (
          <Pressable
            accessibilityRole="button"
            key={item}
            onPress={() => setCategory(item)}
            style={[styles.categoryButton, item === category && styles.categoryButtonActive]}
          >
            <Text
              style={[styles.categoryButtonText, item === category && styles.categoryButtonTextActive]}
            >
              {item}
            </Text>
          </Pressable>
        ))}
      </View>

      <DatePickerField
        onChange={setSpentAt}
        placeholder="Select date"
        value={spentAt}
      />

      <TextInput
        multiline
        onChangeText={setNotes}
        placeholder="Notes"
        placeholderTextColor={colors.mutedText}
        style={[styles.input, styles.notesInput]}
        textAlignVertical="top"
        value={notes}
      />

      <View style={styles.actions}>
        <Pressable
          accessibilityRole="button"
          disabled={isSubmitting}
          onPress={onCancel}
          style={({ pressed }) => [styles.secondaryButton, pressed && styles.buttonPressed]}
        >
          <Text style={styles.secondaryButtonText}>Cancel</Text>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          disabled={isSubmitting}
          onPress={() => onSubmit({ title, amount, category, spentAt, notes })}
          style={({ pressed }) => [
            styles.primaryButton,
            (pressed || isSubmitting) && styles.buttonPressed,
          ]}
        >
          <Text style={styles.primaryButtonText}>{isSubmitting ? 'Saving...' : 'Save'}</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: 18,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
    backgroundColor: colors.surface,
  },
  title: {
    color: colors.text,
    fontSize: 18,
    fontWeight: '700',
  },
  input: {
    minHeight: 48,
    marginTop: 12,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
    color: colors.text,
    backgroundColor: colors.surface,
    fontSize: 16,
  },
  notesInput: {
    minHeight: 86,
    paddingTop: 12,
  },
  label: {
    marginTop: 14,
    marginBottom: 8,
    color: colors.mutedText,
    fontSize: 13,
    fontWeight: '700',
    textTransform: 'uppercase',
  },
  categoryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  categoryButton: {
    minHeight: 38,
    justifyContent: 'center',
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
    backgroundColor: colors.surface,
  },
  categoryButtonActive: {
    borderColor: colors.primary,
    backgroundColor: colors.primarySoft,
  },
  categoryButtonText: {
    color: colors.mutedText,
    fontSize: 14,
    fontWeight: '600',
  },
  categoryButtonTextActive: {
    color: colors.primary,
  },
  actions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 16,
  },
  primaryButton: {
    flex: 1,
    minHeight: 46,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
    backgroundColor: colors.primary,
  },
  secondaryButton: {
    flex: 1,
    minHeight: 46,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
    backgroundColor: colors.surface,
  },
  buttonPressed: {
    opacity: 0.75,
  },
  primaryButtonText: {
    color: colors.surface,
    fontSize: 15,
    fontWeight: '700',
  },
  secondaryButtonText: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '700',
  },
});
