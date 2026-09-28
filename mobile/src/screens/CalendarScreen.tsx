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

import { ScheduleItemForm } from '../components/ScheduleItemForm';
import { ScreenContainer } from '../components/ScreenContainer';
import { useAuth } from '../context/AuthContext';
import {
  createScheduleItem,
  deleteScheduleItem,
  getScheduleItems,
  updateScheduleItem,
  updateScheduleItemStatus,
} from '../services/scheduleService';
import { colors } from '../theme/colors';
import type { ScheduleFormValues, ScheduleItem } from '../types/schedule';
import {
  buildDateTime,
  getCalendarDays,
  getDateInputValue,
  getDayLabel,
  getMonthLabel,
  getTimeLabel,
  getTodayDateKey,
  groupScheduleColorsByDate,
} from '../utils/scheduleDates';

const weekDays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function parseScheduleForm(values: ScheduleFormValues) {
  const title = values.title.trim();
  const startAt = buildDateTime(values.startDate, values.startTime);
  const endAt =
    values.endDate.trim() || values.endTime.trim()
      ? buildDateTime(values.endDate || values.startDate, values.endTime)
      : null;
  const reminderAt =
    values.reminderDate.trim() || values.reminderTime.trim()
      ? buildDateTime(values.reminderDate || values.startDate, values.reminderTime)
      : null;
  const description = values.description.trim();

  if (!title) {
    throw new Error('Please enter an activity title.');
  }

  if (!startAt) {
    throw new Error('Please enter start date and time using YYYY-MM-DD and HH:mm.');
  }

  if ((values.endDate.trim() || values.endTime.trim()) && !endAt) {
    throw new Error('Please enter a valid end date and time.');
  }

  if ((values.reminderDate.trim() || values.reminderTime.trim()) && !reminderAt) {
    throw new Error('Please enter a valid reminder date and time.');
  }

  if (endAt && endAt < startAt) {
    throw new Error('End time must be after start time.');
  }

  return {
    title,
    description: description || null,
    startAt: startAt.toISOString(),
    endAt: endAt?.toISOString() ?? null,
    reminderAt: reminderAt?.toISOString() ?? null,
    color: values.color,
  };
}

export function CalendarScreen() {
  const { user } = useAuth();
  const [items, setItems] = useState<ScheduleItem[]>([]);
  const [selectedDate, setSelectedDate] = useState(getTodayDateKey());
  const [visibleMonth, setVisibleMonth] = useState(() => new Date());
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<ScheduleItem | null>(null);
  const [detailItem, setDetailItem] = useState<ScheduleItem | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const calendarDays = useMemo(() => getCalendarDays(visibleMonth), [visibleMonth]);
  const colorsByDate = useMemo(() => groupScheduleColorsByDate(items), [items]);
  const selectedDayItems = useMemo(
    () =>
      items
        .filter((item) => getDateInputValue(item.start_at) === selectedDate)
        .sort((first, second) => first.start_at.localeCompare(second.start_at)),
    [items, selectedDate],
  );
  const todayItems = useMemo(
    () => items.filter((item) => getDateInputValue(item.start_at) === getTodayDateKey()),
    [items],
  );
  const upcomingItems = useMemo(
    () =>
      items.filter(
        (item) => item.status === 'scheduled' && new Date(item.start_at) >= new Date(),
      ),
    [items],
  );
  const completedItems = useMemo(
    () => items.filter((item) => item.status === 'completed'),
    [items],
  );

  const loadItems = useCallback(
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
        const records = await getScheduleItems(user.id);
        setItems(records);
      } catch (error) {
        setErrorMessage(error instanceof Error ? error.message : 'Failed to load schedule.');
      } finally {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    },
    [user],
  );

  useEffect(() => {
    loadItems();
  }, [loadItems]);

  function moveMonth(direction: -1 | 1) {
    setVisibleMonth((currentMonth) => {
      const nextMonth = new Date(currentMonth);
      nextMonth.setMonth(currentMonth.getMonth() + direction);
      return nextMonth;
    });
  }

  function openNewItemForm() {
    setEditingItem(null);
    setDetailItem(null);
    setIsFormOpen(true);
    setErrorMessage(null);
  }

  function openEditItemForm(item: ScheduleItem) {
    setEditingItem(item);
    setDetailItem(null);
    setIsFormOpen(true);
    setErrorMessage(null);
  }

  function closeForm() {
    setEditingItem(null);
    setIsFormOpen(false);
  }

  async function handleSubmit(values: ScheduleFormValues) {
    if (!user) {
      return;
    }

    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      const parsed = parseScheduleForm(values);
      const savedItem = editingItem
        ? await updateScheduleItem(editingItem.id, {
            userId: user.id,
            status: editingItem.status,
            ...parsed,
          })
        : await createScheduleItem({ userId: user.id, ...parsed });

      setSelectedDate(getDateInputValue(savedItem.start_at));
      setItems((currentItems) => {
        if (!editingItem) {
          return [...currentItems, savedItem].sort((first, second) =>
            first.start_at.localeCompare(second.start_at),
          );
        }

        return currentItems.map((item) => (item.id === savedItem.id ? savedItem : item));
      });
      closeForm();
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Failed to save activity.');
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleComplete(item: ScheduleItem) {
    if (!user) {
      return;
    }

    try {
      const savedItem = await updateScheduleItemStatus(item.id, user.id, 'completed');
      setItems((currentItems) =>
        currentItems.map((currentItem) =>
          currentItem.id === savedItem.id ? savedItem : currentItem,
        ),
      );
      setDetailItem(savedItem);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Failed to update activity.');
    }
  }

  async function handleDelete(item: ScheduleItem) {
    if (!user) {
      return;
    }

    const deleteRecord = async () => {
      setErrorMessage(null);

      try {
        await deleteScheduleItem(item.id, user.id);
        setItems((currentItems) => currentItems.filter((currentItem) => currentItem.id !== item.id));
        setDetailItem(null);
      } catch (error) {
        setErrorMessage(error instanceof Error ? error.message : 'Failed to delete activity.');
      }
    };

    const browserConfirm = (globalThis as { confirm?: (message: string) => boolean }).confirm;

    if (browserConfirm) {
      if (browserConfirm(`Delete "${item.title}"?`)) {
        await deleteRecord();
      }
      return;
    }

    Alert.alert('Delete activity', `Delete "${item.title}"?`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: deleteRecord },
    ]);
  }

  return (
    <ScreenContainer
      refreshControl={<RefreshControl refreshing={isRefreshing} onRefresh={() => loadItems(true)} />}
    >
      <View style={styles.header}>
        <View>
          <Text style={styles.title}>Calendar</Text>
          <Text style={styles.subtitle}>Plan activities and review each day's timeline.</Text>
        </View>
        <Pressable
          accessibilityRole="button"
          onPress={openNewItemForm}
          style={({ pressed }) => [styles.iconButton, pressed && styles.buttonPressed]}
        >
          <Ionicons name="add" size={24} color={colors.surface} />
        </Pressable>
      </View>

      {isFormOpen ? (
        <ScheduleItemForm
          item={editingItem}
          isSubmitting={isSubmitting}
          onCancel={closeForm}
          onSubmit={handleSubmit}
          selectedDate={selectedDate}
        />
      ) : null}

      {errorMessage ? <Text style={styles.errorText}>{errorMessage}</Text> : null}

      <View style={styles.summaryGrid}>
        <View style={styles.summaryCard}>
          <Text style={styles.summaryLabel}>Today</Text>
          <Text style={styles.summaryValue}>{todayItems.length}</Text>
        </View>
        <View style={styles.summaryCard}>
          <Text style={styles.summaryLabel}>Upcoming</Text>
          <Text style={styles.summaryValue}>{upcomingItems.length}</Text>
        </View>
        <View style={styles.summaryCard}>
          <Text style={styles.summaryLabel}>Completed</Text>
          <Text style={styles.summaryValue}>{completedItems.length}</Text>
        </View>
      </View>

      <View style={styles.section}>
        <View style={styles.monthHeader}>
          <Pressable
            accessibilityRole="button"
            onPress={() => moveMonth(-1)}
            style={({ pressed }) => [styles.monthButton, pressed && styles.buttonPressed]}
          >
            <Ionicons name="chevron-back" size={20} color={colors.text} />
          </Pressable>
          <Text style={styles.sectionTitle}>{getMonthLabel(visibleMonth)}</Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => moveMonth(1)}
            style={({ pressed }) => [styles.monthButton, pressed && styles.buttonPressed]}
          >
            <Ionicons name="chevron-forward" size={20} color={colors.text} />
          </Pressable>
        </View>

        <View style={styles.weekRow}>
          {weekDays.map((day) => (
            <Text key={day} style={styles.weekDay}>
              {day}
            </Text>
          ))}
        </View>

        <View style={styles.calendarGrid}>
          {calendarDays.map((day) => {
            const dayColors = colorsByDate[day.dateKey] ?? [];
            const isSelected = day.dateKey === selectedDate;
            const isToday = day.dateKey === getTodayDateKey();

            return (
              <Pressable
                accessibilityRole="button"
                key={day.dateKey}
                onPress={() => setSelectedDate(day.dateKey)}
                style={({ pressed }) => [
                  styles.dayCell,
                  !day.isCurrentMonth && styles.dayCellMuted,
                  isSelected && styles.dayCellSelected,
                  pressed && styles.buttonPressed,
                ]}
              >
                <Text
                  style={[
                    styles.dayNumber,
                    !day.isCurrentMonth && styles.dayNumberMuted,
                    isSelected && styles.dayNumberSelected,
                    isToday && !isSelected && styles.todayNumber,
                  ]}
                >
                  {day.dayNumber}
                </Text>
                <View style={styles.dotRow}>
                  {dayColors.map((dotColor) => (
                    <View key={dotColor} style={[styles.dot, { backgroundColor: dotColor }]} />
                  ))}
                </View>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View style={styles.section}>
        <View style={styles.timelineHeader}>
          <View>
            <Text style={styles.sectionTitle}>Day Timeline</Text>
            <Text style={styles.dateLabel}>{getDayLabel(selectedDate)}</Text>
          </View>
          {isLoading ? <ActivityIndicator color={colors.primary} /> : null}
        </View>

        {!isLoading && selectedDayItems.length === 0 ? (
          <Text style={styles.emptyText}>No activities for this day.</Text>
        ) : null}

        {selectedDayItems.map((item) => (
          <Pressable
            accessibilityRole="button"
            key={item.id}
            onPress={() => setDetailItem(item)}
            style={({ pressed }) => [styles.timelineItem, pressed && styles.buttonPressed]}
          >
            <View style={[styles.timelineAccent, { backgroundColor: item.color }]} />
            <View style={styles.timelineContent}>
              <Text style={styles.timelineTime}>{getTimeLabel(item.start_at)}</Text>
              <Text style={styles.timelineTitle}>{item.title}</Text>
              <Text style={styles.timelineMeta}>
                {item.end_at ? `Ends ${getTimeLabel(item.end_at)} · ` : ''}
                {item.reminder_at ? `Reminder ${getTimeLabel(item.reminder_at)} · ` : ''}
                {item.status}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.mutedText} />
          </Pressable>
        ))}
      </View>

      {detailItem ? (
        <View style={styles.detailOverlay}>
          <View style={styles.detailCard}>
            <View style={styles.detailHeader}>
              <View style={[styles.detailColor, { backgroundColor: detailItem.color }]} />
              <View style={styles.detailTitleGroup}>
                <Text style={styles.detailTitle}>{detailItem.title}</Text>
                <Text style={styles.detailStatus}>{detailItem.status}</Text>
              </View>
              <Pressable
                accessibilityRole="button"
                onPress={() => setDetailItem(null)}
                style={({ pressed }) => [styles.closeButton, pressed && styles.buttonPressed]}
              >
                <Ionicons name="close" size={20} color={colors.text} />
              </Pressable>
            </View>

            {detailItem.description ? (
              <Text style={styles.detailDescription}>{detailItem.description}</Text>
            ) : null}

            <Text style={styles.detailLine}>
              Start: {getDayLabel(getDateInputValue(detailItem.start_at))}, {getTimeLabel(detailItem.start_at)}
            </Text>
            <Text style={styles.detailLine}>
              End: {detailItem.end_at ? getTimeLabel(detailItem.end_at) : 'Not set'}
            </Text>
            <Text style={styles.detailLine}>
              Reminder: {detailItem.reminder_at ? getTimeLabel(detailItem.reminder_at) : 'Not set'}
            </Text>

            <View style={styles.detailActions}>
              <Pressable
                accessibilityRole="button"
                onPress={() => openEditItemForm(detailItem)}
                style={({ pressed }) => [styles.secondaryAction, pressed && styles.buttonPressed]}
              >
                <Ionicons name="create-outline" size={18} color={colors.primary} />
                <Text style={styles.secondaryActionText}>Edit</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                onPress={() => handleComplete(detailItem)}
                style={({ pressed }) => [styles.secondaryAction, pressed && styles.buttonPressed]}
              >
                <Ionicons name="checkmark" size={18} color={colors.primary} />
                <Text style={styles.secondaryActionText}>Complete</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                onPress={() => handleDelete(detailItem)}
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
  sectionTitle: {
    color: colors.text,
    fontSize: 18,
    fontWeight: '700',
  },
  monthHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    marginBottom: 14,
  },
  monthButton: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
    backgroundColor: colors.surface,
  },
  weekRow: {
    flexDirection: 'row',
    marginBottom: 8,
  },
  weekDay: {
    flex: 1,
    textAlign: 'center',
    color: colors.mutedText,
    fontSize: 12,
    fontWeight: '700',
  },
  calendarGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  dayCell: {
    width: `${100 / 7}%`,
    minHeight: 56,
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
  dayNumber: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '700',
  },
  dayNumberMuted: {
    color: colors.mutedText,
  },
  dayNumberSelected: {
    color: colors.primary,
  },
  todayNumber: {
    color: colors.accent,
  },
  dotRow: {
    minHeight: 8,
    flexDirection: 'row',
    gap: 3,
    marginTop: 5,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  timelineHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  dateLabel: {
    marginTop: 4,
    color: colors.mutedText,
    fontSize: 14,
  },
  emptyText: {
    marginTop: 12,
    color: colors.mutedText,
    fontSize: 15,
    lineHeight: 22,
  },
  timelineItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
    backgroundColor: colors.background,
  },
  timelineAccent: {
    width: 5,
    alignSelf: 'stretch',
    borderRadius: 3,
  },
  timelineContent: {
    flex: 1,
    minWidth: 0,
  },
  timelineTime: {
    color: colors.primary,
    fontSize: 13,
    fontWeight: '800',
  },
  timelineTitle: {
    marginTop: 3,
    color: colors.text,
    fontSize: 16,
    fontWeight: '700',
  },
  timelineMeta: {
    marginTop: 4,
    color: colors.mutedText,
    fontSize: 13,
    lineHeight: 18,
    textTransform: 'capitalize',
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
  detailColor: {
    width: 12,
    height: 42,
    borderRadius: 6,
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
    textTransform: 'capitalize',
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
