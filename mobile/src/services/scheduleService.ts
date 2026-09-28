import { supabase } from '../lib/supabase';
import type { ScheduleItem, ScheduleItemStatus } from '../types/schedule';

type ScheduleMutationInput = {
  userId: string;
  title: string;
  description?: string | null;
  startAt: string;
  endAt?: string | null;
  reminderAt?: string | null;
  color: string;
  status?: ScheduleItemStatus;
};

export async function getScheduleItems(userId: string): Promise<ScheduleItem[]> {
  const { data, error } = await supabase
    .from('schedule_items')
    .select('*')
    .eq('user_id', userId)
    .order('start_at', { ascending: true });

  if (error) {
    throw new Error(error.message);
  }

  return (data ?? []) as ScheduleItem[];
}

export async function createScheduleItem(input: ScheduleMutationInput): Promise<ScheduleItem> {
  const { data, error } = await supabase
    .from('schedule_items')
    .insert({
      user_id: input.userId,
      goal_id: null,
      title: input.title,
      description: input.description,
      start_at: input.startAt,
      end_at: input.endAt,
      reminder_at: input.reminderAt,
      color: input.color,
      status: input.status ?? 'scheduled',
    })
    .select('*')
    .single();

  if (error) {
    throw new Error(error.message);
  }

  return data as ScheduleItem;
}

export async function updateScheduleItem(
  scheduleItemId: string,
  input: ScheduleMutationInput,
): Promise<ScheduleItem> {
  const { data, error } = await supabase
    .from('schedule_items')
    .update({
      title: input.title,
      description: input.description,
      start_at: input.startAt,
      end_at: input.endAt,
      reminder_at: input.reminderAt,
      color: input.color,
      status: input.status ?? 'scheduled',
    })
    .eq('id', scheduleItemId)
    .eq('user_id', input.userId)
    .select('*')
    .single();

  if (error) {
    throw new Error(error.message);
  }

  return data as ScheduleItem;
}

export async function updateScheduleItemStatus(
  scheduleItemId: string,
  userId: string,
  status: ScheduleItemStatus,
): Promise<ScheduleItem> {
  const { data, error } = await supabase
    .from('schedule_items')
    .update({ status })
    .eq('id', scheduleItemId)
    .eq('user_id', userId)
    .select('*')
    .single();

  if (error) {
    throw new Error(error.message);
  }

  return data as ScheduleItem;
}

export async function deleteScheduleItem(scheduleItemId: string, userId: string): Promise<void> {
  const { error } = await supabase
    .from('schedule_items')
    .delete()
    .eq('id', scheduleItemId)
    .eq('user_id', userId);

  if (error) {
    throw new Error(error.message);
  }
}
