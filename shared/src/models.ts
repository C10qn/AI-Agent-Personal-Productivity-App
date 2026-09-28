export type ISODateTimeString = string;
export type ISODateString = string;

export type GoalType = 'finance' | 'schedule' | 'habit' | 'payment' | 'health' | 'general';
export type GoalFrequency = 'one_time' | 'daily' | 'weekly' | 'monthly' | 'yearly' | 'custom';
export type GoalStatus = 'active' | 'paused' | 'completed' | 'cancelled';

export type ScheduleItemStatus = 'scheduled' | 'completed' | 'cancelled';

export type ChatMessageRole = 'user' | 'assistant' | 'system';

export type AiActionType = 'create' | 'update' | 'delete';
export type AiEntityType = 'expense' | 'schedule_item' | 'goal' | 'profile';
export type AiActionStatus = 'pending' | 'confirmed' | 'cancelled' | 'expired';

export type Profile = {
  id: string;
  username: string;
  email: string;
  created_at: ISODateTimeString;
  updated_at: ISODateTimeString;
};

export type Expense = {
  id: string;
  user_id: string;
  title: string;
  amount: number;
  category: string;
  spent_at: ISODateTimeString;
  notes: string | null;
  created_at: ISODateTimeString;
  updated_at: ISODateTimeString;
};

export type Goal = {
  id: string;
  user_id: string;
  title: string;
  description: string | null;
  goal_type: GoalType;
  target_value: number | null;
  current_value: number;
  unit: string | null;
  target_date: ISODateString | null;
  frequency: GoalFrequency;
  status: GoalStatus;
  created_at: ISODateTimeString;
  updated_at: ISODateTimeString;
};

export type ScheduleItem = {
  id: string;
  user_id: string;
  goal_id: string | null;
  title: string;
  description: string | null;
  start_at: ISODateTimeString;
  end_at: ISODateTimeString | null;
  reminder_at: ISODateTimeString | null;
  status: ScheduleItemStatus;
  color: string;
  created_at: ISODateTimeString;
  updated_at: ISODateTimeString;
};

export type ChatMessage = {
  id: string;
  user_id: string;
  role: ChatMessageRole;
  content: string;
  created_at: ISODateTimeString;
};

export type AiActionProposal = {
  id: string;
  user_id: string;
  action_type: AiActionType;
  entity_type: AiEntityType;
  payload: Record<string, unknown>;
  status: AiActionStatus;
  created_at: ISODateTimeString;
  confirmed_at: ISODateTimeString | null;
};
