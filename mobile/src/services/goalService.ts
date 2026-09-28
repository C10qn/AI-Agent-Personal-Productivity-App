import { supabase } from '../lib/supabase';
import type { Goal, GoalFrequency, GoalStatus, GoalType } from '../types/goals';

type GoalMutationInput = {
  userId: string;
  title: string;
  description?: string | null;
  goalType: GoalType;
  targetValue?: number | null;
  currentValue: number;
  unit?: string | null;
  targetDate?: string | null;
  frequency: GoalFrequency;
  status?: GoalStatus;
};

type GoalRow = Omit<Goal, 'current_value' | 'target_value'> & {
  current_value: number | string;
  target_value: number | string | null;
};

function mapGoal(row: GoalRow): Goal {
  return {
    ...row,
    current_value: Number(row.current_value),
    target_value: row.target_value === null ? null : Number(row.target_value),
  };
}

export async function getGoals(userId: string): Promise<Goal[]> {
  const { data, error } = await supabase
    .from('goals')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false });

  if (error) {
    throw new Error(error.message);
  }

  return (data ?? []).map((row) => mapGoal(row as GoalRow));
}

export async function createGoal(input: GoalMutationInput): Promise<Goal> {
  const { data, error } = await supabase
    .from('goals')
    .insert({
      user_id: input.userId,
      title: input.title,
      description: input.description,
      goal_type: input.goalType,
      target_value: input.targetValue,
      current_value: input.currentValue,
      unit: input.unit,
      target_date: input.targetDate,
      frequency: input.frequency,
      status: input.status ?? 'active',
    })
    .select('*')
    .single();

  if (error) {
    throw new Error(error.message);
  }

  return mapGoal(data as GoalRow);
}

export async function updateGoal(goalId: string, input: GoalMutationInput): Promise<Goal> {
  const { data, error } = await supabase
    .from('goals')
    .update({
      title: input.title,
      description: input.description,
      goal_type: input.goalType,
      target_value: input.targetValue,
      current_value: input.currentValue,
      unit: input.unit,
      target_date: input.targetDate,
      frequency: input.frequency,
      status: input.status ?? 'active',
    })
    .eq('id', goalId)
    .eq('user_id', input.userId)
    .select('*')
    .single();

  if (error) {
    throw new Error(error.message);
  }

  return mapGoal(data as GoalRow);
}

export async function updateGoalStatus(
  goalId: string,
  userId: string,
  status: GoalStatus,
): Promise<Goal> {
  const { data, error } = await supabase
    .from('goals')
    .update({ status })
    .eq('id', goalId)
    .eq('user_id', userId)
    .select('*')
    .single();

  if (error) {
    throw new Error(error.message);
  }

  return mapGoal(data as GoalRow);
}

export async function deleteGoal(goalId: string, userId: string): Promise<void> {
  const { error } = await supabase.from('goals').delete().eq('id', goalId).eq('user_id', userId);

  if (error) {
    throw new Error(error.message);
  }
}
