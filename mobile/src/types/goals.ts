export const goalTypes = ['finance', 'schedule', 'habit', 'payment', 'health', 'general'] as const;
export const goalFrequencies = ['one_time', 'daily', 'weekly', 'monthly', 'yearly', 'custom'] as const;
export const goalStatuses = ['active', 'paused', 'completed', 'cancelled'] as const;

export type GoalType = (typeof goalTypes)[number];
export type GoalFrequency = (typeof goalFrequencies)[number];
export type GoalStatus = (typeof goalStatuses)[number];

export type Goal = {
  id: string;
  user_id: string;
  title: string;
  description: string | null;
  goal_type: GoalType;
  target_value: number | null;
  current_value: number;
  unit: string | null;
  target_date: string | null;
  frequency: GoalFrequency;
  status: GoalStatus;
  created_at: string;
  updated_at: string;
};

export type GoalFormValues = {
  title: string;
  description: string;
  goalType: GoalType;
  targetValue: string;
  currentValue: string;
  unit: string;
  targetDate: string;
  frequency: GoalFrequency;
};

export type GoalSummary = {
  active: number;
  completed: number;
  paused: number;
};
