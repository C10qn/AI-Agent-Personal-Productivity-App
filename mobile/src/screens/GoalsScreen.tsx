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

import { GoalForm } from '../components/GoalForm';
import { ScreenContainer } from '../components/ScreenContainer';
import { useAuth } from '../context/AuthContext';
import { createGoal, deleteGoal, getGoals, updateGoal, updateGoalStatus } from '../services/goalService';
import { colors } from '../theme/colors';
import type { Goal, GoalFormValues, GoalStatus } from '../types/goals';
import {
  buildGoalSummary,
  formatGoalDate,
  formatGoalLabel,
  formatGoalValue,
  getGoalProgress,
} from '../utils/goalSummary';

function parseGoalForm(values: GoalFormValues) {
  const title = values.title.trim();
  const targetValueText = values.targetValue.trim();
  const currentValueText = values.currentValue.trim();
  const targetValue = targetValueText ? Number(targetValueText) : null;
  const currentValue = currentValueText ? Number(currentValueText) : 0;
  const targetDate = values.targetDate.trim();

  if (!title) {
    throw new Error('Please enter a goal title.');
  }

  if (targetValue !== null && (!Number.isFinite(targetValue) || targetValue < 0)) {
    throw new Error('Please enter a valid target value.');
  }

  if (!Number.isFinite(currentValue) || currentValue < 0) {
    throw new Error('Please enter a valid current value.');
  }

  if (targetDate && !/^\d{4}-\d{2}-\d{2}$/.test(targetDate)) {
    throw new Error('Please enter target date using YYYY-MM-DD format.');
  }

  return {
    title,
    description: values.description.trim() || null,
    goalType: values.goalType,
    targetValue,
    currentValue: Number(currentValue.toFixed(2)),
    unit: values.unit.trim() || null,
    targetDate: targetDate || null,
    frequency: values.frequency,
  };
}

export function GoalsScreen() {
  const { user } = useAuth();
  const [goals, setGoals] = useState<Goal[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingGoal, setEditingGoal] = useState<Goal | null>(null);
  const [detailGoal, setDetailGoal] = useState<Goal | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const summary = useMemo(() => buildGoalSummary(goals), [goals]);
  const activeGoals = useMemo(
    () => goals.filter((goal) => goal.status !== 'cancelled'),
    [goals],
  );

  const loadGoals = useCallback(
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
        const records = await getGoals(user.id);
        setGoals(records);
      } catch (error) {
        setErrorMessage(error instanceof Error ? error.message : 'Failed to load goals.');
      } finally {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    },
    [user],
  );

  useEffect(() => {
    loadGoals();
  }, [loadGoals]);

  function openNewGoalForm() {
    setEditingGoal(null);
    setDetailGoal(null);
    setIsFormOpen(true);
    setErrorMessage(null);
  }

  function openEditGoalForm(goal: Goal) {
    setEditingGoal(goal);
    setDetailGoal(null);
    setIsFormOpen(true);
    setErrorMessage(null);
  }

  function closeForm() {
    setEditingGoal(null);
    setIsFormOpen(false);
  }

  async function handleSubmit(values: GoalFormValues) {
    if (!user) {
      return;
    }

    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      const parsed = parseGoalForm(values);
      const savedGoal = editingGoal
        ? await updateGoal(editingGoal.id, { userId: user.id, status: editingGoal.status, ...parsed })
        : await createGoal({ userId: user.id, ...parsed });

      setGoals((currentGoals) => {
        if (!editingGoal) {
          return [savedGoal, ...currentGoals];
        }

        return currentGoals.map((goal) => (goal.id === savedGoal.id ? savedGoal : goal));
      });
      closeForm();
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Failed to save goal.');
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleStatusChange(goal: Goal, status: GoalStatus) {
    if (!user) {
      return;
    }

    setErrorMessage(null);

    try {
      const savedGoal = await updateGoalStatus(goal.id, user.id, status);
      setGoals((currentGoals) =>
        currentGoals.map((currentGoal) => (currentGoal.id === savedGoal.id ? savedGoal : currentGoal)),
      );
      setDetailGoal(savedGoal);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Failed to update goal.');
    }
  }

  async function handleDelete(goal: Goal) {
    if (!user) {
      return;
    }

    const deleteRecord = async () => {
      setErrorMessage(null);

      try {
        await deleteGoal(goal.id, user.id);
        setGoals((currentGoals) => currentGoals.filter((currentGoal) => currentGoal.id !== goal.id));
        setDetailGoal(null);
      } catch (error) {
        setErrorMessage(error instanceof Error ? error.message : 'Failed to delete goal.');
      }
    };

    const browserConfirm = (globalThis as { confirm?: (message: string) => boolean }).confirm;

    if (browserConfirm) {
      if (browserConfirm(`Delete "${goal.title}"?`)) {
        await deleteRecord();
      }
      return;
    }

    Alert.alert('Delete goal', `Delete "${goal.title}"?`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: deleteRecord },
    ]);
  }

  return (
    <ScreenContainer
      refreshControl={<RefreshControl refreshing={isRefreshing} onRefresh={() => loadGoals(true)} />}
    >
      <View style={styles.header}>
        <View>
          <Text style={styles.title}>Goals</Text>
          <Text style={styles.subtitle}>Track financial, habit, payment, and long-term goals.</Text>
        </View>
        <Pressable
          accessibilityRole="button"
          onPress={openNewGoalForm}
          style={({ pressed }) => [styles.iconButton, pressed && styles.buttonPressed]}
        >
          <Ionicons name="add" size={24} color={colors.surface} />
        </Pressable>
      </View>

      {isFormOpen ? (
        <GoalForm
          goal={editingGoal}
          isSubmitting={isSubmitting}
          onCancel={closeForm}
          onSubmit={handleSubmit}
        />
      ) : null}

      {errorMessage ? <Text style={styles.errorText}>{errorMessage}</Text> : null}

      <View style={styles.summaryGrid}>
        <View style={styles.summaryCard}>
          <Text style={styles.summaryLabel}>Active</Text>
          <Text style={styles.summaryValue}>{summary.active}</Text>
        </View>
        <View style={styles.summaryCard}>
          <Text style={styles.summaryLabel}>Completed</Text>
          <Text style={styles.summaryValue}>{summary.completed}</Text>
        </View>
        <View style={styles.summaryCard}>
          <Text style={styles.summaryLabel}>Paused</Text>
          <Text style={styles.summaryValue}>{summary.paused}</Text>
        </View>
      </View>

      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Goal List</Text>
          {isLoading ? <ActivityIndicator color={colors.primary} /> : null}
        </View>

        {!isLoading && activeGoals.length === 0 ? (
          <Text style={styles.emptyText}>No goals yet.</Text>
        ) : null}

        {activeGoals.map((goal) => (
          <GoalListItem goal={goal} key={goal.id} onPress={setDetailGoal} />
        ))}
      </View>

      {detailGoal ? (
        <View style={styles.detailOverlay}>
          <View style={styles.detailCard}>
            <View style={styles.detailHeader}>
              <View style={styles.detailTitleGroup}>
                <Text style={styles.detailTitle}>{detailGoal.title}</Text>
                <Text style={styles.detailStatus}>
                  {formatGoalLabel(detailGoal.goal_type)} · {formatGoalLabel(detailGoal.status)}
                </Text>
              </View>
              <Pressable
                accessibilityRole="button"
                onPress={() => setDetailGoal(null)}
                style={({ pressed }) => [styles.closeButton, pressed && styles.buttonPressed]}
              >
                <Ionicons name="close" size={20} color={colors.text} />
              </Pressable>
            </View>

            {detailGoal.description ? (
              <Text style={styles.detailDescription}>{detailGoal.description}</Text>
            ) : null}

            <GoalProgress goal={detailGoal} />

            <Text style={styles.detailLine}>Frequency: {formatGoalLabel(detailGoal.frequency)}</Text>
            <Text style={styles.detailLine}>Target date: {formatGoalDate(detailGoal.target_date)}</Text>

            <View style={styles.detailActions}>
              <Pressable
                accessibilityRole="button"
                onPress={() => openEditGoalForm(detailGoal)}
                style={({ pressed }) => [styles.secondaryAction, pressed && styles.buttonPressed]}
              >
                <Ionicons name="create-outline" size={18} color={colors.primary} />
                <Text style={styles.secondaryActionText}>Edit</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                onPress={() => handleStatusChange(detailGoal, 'completed')}
                style={({ pressed }) => [styles.secondaryAction, pressed && styles.buttonPressed]}
              >
                <Ionicons name="checkmark" size={18} color={colors.primary} />
                <Text style={styles.secondaryActionText}>Complete</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                onPress={() =>
                  handleStatusChange(detailGoal, detailGoal.status === 'paused' ? 'active' : 'paused')
                }
                style={({ pressed }) => [styles.secondaryAction, pressed && styles.buttonPressed]}
              >
                <Ionicons
                  name={detailGoal.status === 'paused' ? 'play-outline' : 'pause-outline'}
                  size={18}
                  color={colors.primary}
                />
                <Text style={styles.secondaryActionText}>
                  {detailGoal.status === 'paused' ? 'Resume' : 'Pause'}
                </Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                onPress={() => handleStatusChange(detailGoal, 'cancelled')}
                style={({ pressed }) => [styles.deleteAction, pressed && styles.buttonPressed]}
              >
                <Ionicons name="ban-outline" size={18} color={colors.accent} />
                <Text style={styles.deleteActionText}>Cancel</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                onPress={() => handleDelete(detailGoal)}
                style={({ pressed }) => [styles.deleteAction, pressed && styles.buttonPressed]}
              >
                <Ionicons name="trash-outline" size={18} color={colors.accent} />
                <Text style={styles.deleteActionText}>Delete</Text>
              </Pressable>
            </View>
          </View>
        </View>
      ) : null}
    </ScreenContainer>
  );
}

type GoalListItemProps = {
  goal: Goal;
  onPress: (goal: Goal) => void;
};

function GoalListItem({ goal, onPress }: GoalListItemProps) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => onPress(goal)}
      style={({ pressed }) => [styles.goalItem, pressed && styles.buttonPressed]}
    >
      <View style={styles.goalItemHeader}>
        <View style={styles.goalItemTitleGroup}>
          <Text style={styles.goalTitle}>{goal.title}</Text>
          <Text style={styles.goalMeta}>
            {formatGoalLabel(goal.goal_type)} · {formatGoalLabel(goal.frequency)} ·{' '}
            {formatGoalLabel(goal.status)}
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color={colors.mutedText} />
      </View>
      <GoalProgress goal={goal} />
      <Text style={styles.targetDate}>Target date: {formatGoalDate(goal.target_date)}</Text>
    </Pressable>
  );
}

function GoalProgress({ goal }: { goal: Goal }) {
  const progress = getGoalProgress(goal);

  return (
    <View style={styles.progressBlock}>
      <View style={styles.progressTextRow}>
        <Text style={styles.progressText}>
          {formatGoalValue(goal.current_value, goal.unit)} /{' '}
          {formatGoalValue(goal.target_value, goal.unit)}
        </Text>
        <Text style={styles.progressPercent}>
          {progress === null ? 'No target' : `${Math.round(progress)}%`}
        </Text>
      </View>
      <View style={styles.progressTrack}>
        <View style={[styles.progressFill, { width: `${progress ?? 0}%` }]} />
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
    flexBasis: 104,
    minHeight: 82,
    justifyContent: 'space-between',
    padding: 14,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
    backgroundColor: colors.surface,
  },
  summaryLabel: {
    color: colors.mutedText,
    fontSize: 12,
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
  emptyText: {
    marginTop: 12,
    color: colors.mutedText,
    fontSize: 15,
    lineHeight: 22,
  },
  goalItem: {
    marginTop: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
    backgroundColor: colors.background,
  },
  goalItemHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  goalItemTitleGroup: {
    flex: 1,
    minWidth: 0,
  },
  goalTitle: {
    color: colors.text,
    fontSize: 16,
    fontWeight: '800',
  },
  goalMeta: {
    marginTop: 4,
    color: colors.mutedText,
    fontSize: 13,
    lineHeight: 18,
  },
  progressBlock: {
    marginTop: 12,
  },
  progressTextRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
  },
  progressText: {
    flex: 1,
    color: colors.text,
    fontSize: 13,
    fontWeight: '700',
  },
  progressPercent: {
    color: colors.primary,
    fontSize: 13,
    fontWeight: '800',
  },
  progressTrack: {
    height: 8,
    marginTop: 8,
    overflow: 'hidden',
    borderRadius: 4,
    backgroundColor: colors.border,
  },
  progressFill: {
    height: '100%',
    borderRadius: 4,
    backgroundColor: colors.primary,
  },
  targetDate: {
    marginTop: 10,
    color: colors.mutedText,
    fontSize: 13,
  },
  detailOverlay: {
    marginTop: 18,
    padding: 14,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
    backgroundColor: colors.primarySoft,
  },
  detailCard: {
    padding: 16,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
    backgroundColor: colors.surface,
  },
  detailHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  detailTitleGroup: {
    flex: 1,
    minWidth: 0,
  },
  detailTitle: {
    color: colors.text,
    fontSize: 18,
    fontWeight: '800',
  },
  detailStatus: {
    marginTop: 3,
    color: colors.mutedText,
    fontSize: 13,
  },
  closeButton: {
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
    backgroundColor: colors.surface,
  },
  detailDescription: {
    marginTop: 14,
    color: colors.text,
    fontSize: 15,
    lineHeight: 22,
  },
  detailLine: {
    marginTop: 10,
    color: colors.mutedText,
    fontSize: 14,
    lineHeight: 20,
  },
  detailActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 16,
  },
  secondaryAction: {
    minHeight: 40,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
    backgroundColor: colors.surface,
  },
  secondaryActionText: {
    color: colors.primary,
    fontSize: 14,
    fontWeight: '700',
  },
  deleteAction: {
    minHeight: 40,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: colors.accent,
    borderRadius: 8,
    backgroundColor: colors.surface,
  },
  deleteActionText: {
    color: colors.accent,
    fontSize: 14,
    fontWeight: '700',
  },
});
