import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { DatePickerField } from './DatePickerField';
import { colors } from '../theme/colors';
import type { ScheduleColor, ScheduleFormValues, ScheduleItem } from '../types/schedule';
import { scheduleColors } from '../types/schedule';
import {
  getDateInputValue,
  getTimeInputFromIso,
  getTimeInputValue,
  getTodayDateKey,
} from '../utils/scheduleDates';

type ScheduleItemFormProps = {
  item?: ScheduleItem | null;
  selectedDate: string;
  isSubmitting: boolean;
  onCancel: () => void;
  onSubmit: (values: ScheduleFormValues) => void;
};

function getDefaultTime() {
  const date = new Date();
  date.setMinutes(0, 0, 0);
  date.setHours(date.getHours() + 1);
  return getTimeInputValue(date);
}

export function ScheduleItemForm({
  item,
  selectedDate,
  isSubmitting,
  onCancel,
  onSubmit,
}: ScheduleItemFormProps) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [startDate, setStartDate] = useState(selectedDate);
  const [startTime, setStartTime] = useState(getDefaultTime());
  const [endDate, setEndDate] = useState('');
  const [endTime, setEndTime] = useState('');
  const [reminderDate, setReminderDate] = useState('');
  const [reminderTime, setReminderTime] = useState('');
  const [color, setColor] = useState<ScheduleColor>(scheduleColors[0]);

  useEffect(() => {
    if (!item) {
      setTitle('');
      setDescription('');
      setStartDate(selectedDate || getTodayDateKey());
      setStartTime(getDefaultTime());
      setEndDate('');
      setEndTime('');
      setReminderDate('');
      setReminderTime('');
      setColor(scheduleColors[0]);
      return;
    }

    setTitle(item.title);
    setDescription(item.description ?? '');
    setStartDate(getDateInputValue(item.start_at));
    setStartTime(getTimeInputFromIso(item.start_at));
    setEndDate(item.end_at ? getDateInputValue(item.end_at) : '');
    setEndTime(item.end_at ? getTimeInputFromIso(item.end_at) : '');
    setReminderDate(item.reminder_at ? getDateInputValue(item.reminder_at) : '');
    setReminderTime(item.reminder_at ? getTimeInputFromIso(item.reminder_at) : '');
    setColor(scheduleColors.includes(item.color as ScheduleColor) ? (item.color as ScheduleColor) : scheduleColors[0]);
  }, [item, selectedDate]);

  return (
    <View style={styles.card}>
      <Text style={styles.title}>{item ? 'Edit activity' : 'Add activity'}</Text>

      <TextInput
        onChangeText={setTitle}
        placeholder="Title"
        placeholderTextColor={colors.mutedText}
        style={styles.input}
        value={title}
      />

      <TextInput
        multiline
        onChangeText={setDescription}
        placeholder="Description"
        placeholderTextColor={colors.mutedText}
        style={[styles.input, styles.descriptionInput]}
        textAlignVertical="top"
        value={description}
      />

      <View style={styles.twoColumn}>
        <DatePickerField
          containerStyle={styles.flexInput}
          onChange={setStartDate}
          placeholder="Start date"
          value={startDate}
        />
        <TextInput
          onChangeText={setStartTime}
          placeholder="Start time"
          placeholderTextColor={colors.mutedText}
          style={[styles.input, styles.flexInput]}
          value={startTime}
        />
      </View>

      <View style={styles.twoColumn}>
        <DatePickerField
          allowClear
          containerStyle={styles.flexInput}
          onChange={setEndDate}
          placeholder="End date"
          value={endDate}
        />
        <TextInput
          onChangeText={setEndTime}
          placeholder="End time"
          placeholderTextColor={colors.mutedText}
          style={[styles.input, styles.flexInput]}
          value={endTime}
        />
      </View>

      <View style={styles.twoColumn}>
        <DatePickerField
          allowClear
          containerStyle={styles.flexInput}
          onChange={setReminderDate}
          placeholder="Reminder date"
          value={reminderDate}
        />
        <TextInput
          onChangeText={setReminderTime}
          placeholder="Reminder time"
          placeholderTextColor={colors.mutedText}
          style={[styles.input, styles.flexInput]}
          value={reminderTime}
        />
      </View>

      <Text style={styles.label}>Color</Text>
      <View style={styles.colorRow}>
        {scheduleColors.map((itemColor) => (
          <Pressable
            accessibilityRole="button"
            key={itemColor}
            onPress={() => setColor(itemColor)}
            style={[
              styles.colorButton,
              { backgroundColor: itemColor },
              itemColor === color && styles.colorButtonActive,
            ]}
          />
        ))}
      </View>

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
          onPress={() =>
            onSubmit({
              title,
              description,
              startDate,
              startTime,
              endDate,
              endTime,
              reminderDate,
              reminderTime,
              color,
            })
          }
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
  descriptionInput: {
    minHeight: 80,
    paddingTop: 12,
  },
  twoColumn: {
    flexDirection: 'row',
    gap: 10,
  },
  flexInput: {
    flex: 1,
  },
  label: {
    marginTop: 14,
    marginBottom: 8,
    color: colors.mutedText,
    fontSize: 13,
    fontWeight: '700',
    textTransform: 'uppercase',
  },
  colorRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  colorButton: {
    width: 34,
    height: 34,
    borderWidth: 2,
    borderColor: colors.surface,
    borderRadius: 8,
  },
  colorButtonActive: {
    borderColor: colors.text,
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
