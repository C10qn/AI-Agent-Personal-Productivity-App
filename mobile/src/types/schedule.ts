export const scheduleColors = [
  '#2D6A8A',
  '#D98B52',
  '#4F7A4F',
  '#7A5C9E',
  '#B54D5A',
  '#4E6E9E',
] as const;

export type ScheduleColor = (typeof scheduleColors)[number];
export type ScheduleItemStatus = 'scheduled' | 'completed' | 'cancelled';

export type ScheduleItem = {
  id: string;
  user_id: string;
  goal_id: string | null;
  title: string;
  description: string | null;
  start_at: string;
  end_at: string | null;
  reminder_at: string | null;
  status: ScheduleItemStatus;
  color: string;
  created_at: string;
  updated_at: string;
};

export type ScheduleFormValues = {
  title: string;
  description: string;
  startDate: string;
  startTime: string;
  endDate: string;
  endTime: string;
  reminderDate: string;
  reminderTime: string;
  color: ScheduleColor;
};
