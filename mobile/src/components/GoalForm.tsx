import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { DatePickerField } from './DatePickerField';
import { colors } from '../theme/colors';
import type { Goal, GoalFormValues, GoalFrequency, GoalType } from '../types/goals';
import { goalFrequencies, goalTypes } from '../types/goals';
import { formatGoalLabel } from '../utils/goalSummary';

type GoalFormProps = {
  goal?: Goal | null;
  isSubmitting: boolean;
  onCancel: () => void;
  onSubmit: (values: GoalFormValues) => void;
};

function getDefaultTargetDate() {
  const date = new Date();
  date.setMonth(date.getMonth() + 1);
  const year = date.getFullYear();
  const month = `${date.getMonth() + 1}`.padStart(2, '0');
  const day = `${date.getDate()}`.padStart(2, '0');

  return `${year}-${month}-${day}`;
}

export function GoalForm({ goal, isSubmitting, onCancel, onSubmit }: GoalFormProps) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [goalType, setGoalType] = useState<GoalType>('general');
  const [targetValue, setTargetValue] = useState('');
  const [currentValue, setCurrentValue] = useState('0');
  const [unit, setUnit] = useState('');
  const [targetDate, setTargetDate] = useState(getDefaultTargetDate());
  const [frequency, setFrequency] = useState<GoalFrequency>('one_time');

  useEffect(() => {
    if (!goal) {
      setTitle('');
      setDescription('');
      setGoalType('general');
      setTargetValue('');
      setCurrentValue('0');
      setUnit('');
      setTargetDate(getDefaultTargetDate());
      setFrequency('one_time');
      return;
    }

    setTitle(goal.title);
    setDescription(goal.description ?? '');
    setGoalType(goal.goal_type);
    setTargetValue(goal.target_value === null ? '' : String(goal.target_value));
    setCurrentValue(String(goal.current_value));
    setUnit(goal.unit ?? '');
    setTargetDate(goal.target_date ?? '');
    setFrequency(goal.frequency);
  }, [goal]);

  return (
    <View style={styles.card}>
      <Text style={styles.title}>{goal ? 'Edit goal' : 'Add goal'}</Text>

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

      <Text style={styles.label}>Goal Type</Text>
      <View style={styles.optionGrid}>
        {goalTypes.map((type) => (
          <Pressable
            accessibilityRole="button"
            key={type}
            onPress={() => setGoalType(type)}
            style={[styles.optionButton, type === goalType && styles.optionButtonActive]}
          >
            <Text style={[styles.optionText, type === goalType && styles.optionTextActive]}>
              {formatGoalLabel(type)}
            </Text>
          </Pressable>
        ))}
      </View>

      <View style={styles.twoColumn}>
        <TextInput
          keyboardType="decimal-pad"
          onChangeText={setTargetValue}
          placeholder="Target value"
          placeholderTextColor={colors.mutedText}
          style={[styles.input, styles.flexInput]}
          value={targetValue}
        />
        <TextInput
          keyboardType="decimal-pad"
          onChangeText={setCurrentValue}
          placeholder="Current value"
          placeholderTextColor={colors.mutedText}
          style={[styles.input, styles.flexInput]}
          value={currentValue}
        />
      </View>

      <View style={styles.twoColumn}>
        <TextInput
          onChangeText={setUnit}
          placeholder="Unit"
          placeholderTextColor={colors.mutedText}
          style={[styles.input, styles.flexInput]}
          value={unit}
        />
        <DatePickerField
          allowClear
          containerStyle={styles.flexInput}
          onChange={setTargetDate}
          placeholder="Target date"
          value={targetDate}
        />
      </View>

      <Text style={styles.label}>Frequency</Text>
      <View style={styles.optionGrid}>
        {goalFrequencies.map((item) => (
          <Pressable
            accessibilityRole="button"
            key={item}
            onPress={() => setFrequency(item)}
            style={[styles.optionButton, item === frequency && styles.optionButtonActive]}
          >
            <Text style={[styles.optionText, item === frequency && styles.optionTextActive]}>
              {formatGoalLabel(item)}
            </Text>
          </Pressable>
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
              goalType,
              targetValue,
              currentValue,
              unit,
              targetDate,
              frequency,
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
  optionGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  optionButton: {
    minHeight: 38,
    justifyContent: 'center',
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
    backgroundColor: colors.surface,
  },
  optionButtonActive: {
    borderColor: colors.primary,
    backgroundColor: colors.primarySoft,
  },
  optionText: {
    color: colors.mutedText,
    fontSize: 14,
    fontWeight: '600',
  },
  optionTextActive: {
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
