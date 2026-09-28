import type { Goal, GoalSummary } from '../types/goals';

export function buildGoalSummary(goals: Goal[]): GoalSummary {
  return goals.reduce(
    (summary, goal) => ({
      active: summary.active + (goal.status === 'active' ? 1 : 0),
      completed: summary.completed + (goal.status === 'completed' ? 1 : 0),
      paused: summary.paused + (goal.status === 'paused' ? 1 : 0),
    }),
    { active: 0, completed: 0, paused: 0 },
  );
}

export function getGoalProgress(goal: Goal) {
  if (!goal.target_value || goal.target_value <= 0) {
    return null;
  }

  return Math.min(100, Math.max(0, (goal.current_value / goal.target_value) * 100));
}

export function formatGoalValue(value: number | null, unit: string | null) {
  if (value === null) {
    return 'No target';
  }

  return `${Number.isInteger(value) ? value.toFixed(0) : value.toFixed(2)}${unit ? ` ${unit}` : ''}`;
}

export function formatGoalDate(dateValue: string | null) {
  if (!dateValue) {
    return 'No target date';
  }

  return new Intl.DateTimeFormat('en-MY', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(new Date(`${dateValue}T12:00:00`));
}

export function formatGoalLabel(value: string) {
  return value
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}
