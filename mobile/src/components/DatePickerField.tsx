import { useMemo, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { ViewStyle } from 'react-native';

import { colors } from '../theme/colors';
import {
  getCalendarDays,
  getMonthLabel,
  getTodayDateKey,
} from '../utils/scheduleDates';

type DatePickerFieldProps = {
  allowClear?: boolean;
  containerStyle?: ViewStyle;
  label?: string;
  onChange: (value: string) => void;
  placeholder: string;
  value: string;
};

const weekDays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function getMonthFromValue(value: string) {
  if (!value) {
    return new Date();
  }

  return new Date(`${value}T12:00:00`);
}

export function DatePickerField({
  allowClear = false,
  containerStyle,
  label,
  onChange,
  placeholder,
  value,
}: DatePickerFieldProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [visibleMonth, setVisibleMonth] = useState(() => getMonthFromValue(value));
  const days = useMemo(() => getCalendarDays(visibleMonth), [visibleMonth]);
  const today = getTodayDateKey();

  function moveMonth(direction: -1 | 1) {
    setVisibleMonth((currentMonth) => {
      const nextMonth = new Date(currentMonth);
      nextMonth.setMonth(currentMonth.getMonth() + direction);
      return nextMonth;
    });
  }

  function selectDate(dateKey: string) {
    onChange(dateKey);
    setVisibleMonth(getMonthFromValue(dateKey));
    setIsOpen(false);
  }

  function openPicker() {
    setVisibleMonth(getMonthFromValue(value));
    setIsOpen(true);
  }

  return (
    <>
      <View style={[styles.container, containerStyle]}>
        {label ? <Text style={styles.label}>{label}</Text> : null}
        <View style={styles.field}>
          <Pressable
            accessibilityRole="button"
            onPress={openPicker}
            style={({ pressed }) => [styles.fieldTrigger, pressed && styles.buttonPressed]}
          >
            <Ionicons name="calendar-outline" size={18} color={colors.primary} />
            <Text style={[styles.fieldText, !value && styles.placeholderText]}>
              {value || placeholder}
            </Text>
          </Pressable>
          {allowClear && value ? (
            <Pressable
              accessibilityLabel="Clear selected date"
              accessibilityRole="button"
              onPress={() => onChange('')}
              style={({ pressed }) => [styles.clearButton, pressed && styles.buttonPressed]}
            >
              <Ionicons name="close" size={16} color={colors.mutedText} />
            </Pressable>
          ) : (
            <Ionicons name="chevron-down" size={17} color={colors.mutedText} />
          )}
        </View>
      </View>

      <Modal
        animationType="fade"
        onRequestClose={() => setIsOpen(false)}
        transparent
        visible={isOpen}
      >
        <View style={styles.modalLayer}>
          <Pressable
            accessibilityLabel="Close date picker"
            accessibilityRole="button"
            onPress={() => setIsOpen(false)}
            style={styles.backdrop}
          />
          <View accessibilityViewIsModal style={styles.calendarPanel}>
            <View style={styles.monthHeader}>
              <Pressable
                accessibilityRole="button"
                onPress={() => moveMonth(-1)}
                style={({ pressed }) => [styles.monthButton, pressed && styles.buttonPressed]}
              >
                <Ionicons name="chevron-back" size={18} color={colors.text} />
              </Pressable>
              <Text style={styles.monthLabel}>{getMonthLabel(visibleMonth)}</Text>
              <Pressable
                accessibilityRole="button"
                onPress={() => moveMonth(1)}
                style={({ pressed }) => [styles.monthButton, pressed && styles.buttonPressed]}
              >
                <Ionicons name="chevron-forward" size={18} color={colors.text} />
              </Pressable>
            </View>

            <View style={styles.weekRow}>
              {weekDays.map((day) => (
                <Text key={day} style={styles.weekDay}>
                  {day}
                </Text>
              ))}
            </View>

            <View style={styles.dayGrid}>
              {days.map((day) => {
                const isSelected = day.dateKey === value;
                const isToday = day.dateKey === today;

                return (
                  <Pressable
                    accessibilityRole="button"
                    key={day.dateKey}
                    onPress={() => selectDate(day.dateKey)}
                    style={({ pressed }) => [
                      styles.dayCell,
                      !day.isCurrentMonth && styles.dayCellMuted,
                      isSelected && styles.dayCellSelected,
                      pressed && styles.buttonPressed,
                    ]}
                  >
                    <Text
                      style={[
                      styles.dayText,
                      !day.isCurrentMonth && styles.dayTextMuted,
                      isSelected && styles.dayTextSelected,
                      isToday && !isSelected && styles.dayTextToday,
                      ]}
                    >
                      {day.dayNumber}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'relative',
  },
  label: {
    marginTop: 14,
    marginBottom: 8,
    color: colors.mutedText,
    fontSize: 13,
    fontWeight: '700',
    textTransform: 'uppercase',
  },
  field: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 12,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
    backgroundColor: colors.surface,
  },
  fieldTrigger: {
    flex: 1,
    minHeight: 46,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
  },
  fieldText: {
    flex: 1,
    color: colors.text,
    fontSize: 16,
  },
  placeholderText: {
    color: colors.mutedText,
  },
  clearButton: {
    width: 42,
    height: 46,
    alignItems: 'center',
    justifyContent: 'center',
  },
  calendarPanel: {
    width: '100%',
    maxWidth: 440,
    padding: 12,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
    backgroundColor: colors.surface,
    elevation: 8,
  },
  modalLayer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  backdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(15, 23, 42, 0.32)',
  },
  monthHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 10,
  },
  monthButton: {
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
    backgroundColor: colors.surface,
  },
  monthLabel: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '800',
  },
  weekRow: {
    flexDirection: 'row',
    marginBottom: 6,
  },
  weekDay: {
    flex: 1,
    textAlign: 'center',
    color: colors.mutedText,
    fontSize: 11,
    fontWeight: '700',
  },
  dayGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  dayCell: {
    width: `${100 / 7}%`,
    minHeight: 38,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
  },
  dayCellMuted: {
    opacity: 0.42,
  },
  dayCellSelected: {
    backgroundColor: colors.primarySoft,
  },
  dayText: {
    color: colors.text,
    fontSize: 13,
    fontWeight: '700',
  },
  dayTextMuted: {
    color: colors.mutedText,
  },
  dayTextSelected: {
    color: colors.primary,
  },
  dayTextToday: {
    color: colors.accent,
  },
  buttonPressed: {
    opacity: 0.72,
  },
});
