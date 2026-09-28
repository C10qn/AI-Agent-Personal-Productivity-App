import type { ScheduleItem } from '../types/schedule';

export function toDateKey(date: Date) {
  const year = date.getFullYear();
  const month = `${date.getMonth() + 1}`.padStart(2, '0');
  const day = `${date.getDate()}`.padStart(2, '0');

  return `${year}-${month}-${day}`;
}

export function getTodayDateKey() {
  return toDateKey(new Date());
}

export function getTimeInputValue(date: Date) {
  return date.toTimeString().slice(0, 5);
}

export function getMonthLabel(date: Date) {
  return new Intl.DateTimeFormat('en-MY', {
    month: 'long',
    year: 'numeric',
  }).format(date);
}

export function getDayLabel(dateKey: string) {
  return new Intl.DateTimeFormat('en-MY', {
    weekday: 'long',
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  }).format(new Date(`${dateKey}T12:00:00`));
}

export function getTimeLabel(isoDate: string) {
  return new Intl.DateTimeFormat('en-MY', {
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(isoDate));
}

export function getDateInputValue(isoDate: string) {
  return toDateKey(new Date(isoDate));
}

export function getTimeInputFromIso(isoDate: string) {
  return getTimeInputValue(new Date(isoDate));
}

export function buildDateTime(dateValue: string, timeValue: string) {
  const date = dateValue.trim();
  const time = timeValue.trim() || '00:00';

  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time)) {
    return null;
  }

  const parsed = new Date(`${date}T${time}:00`);

  if (Number.isNaN(parsed.getTime())) {
    return null;
  }

  return parsed;
}

export function getCalendarDays(monthDate: Date) {
  const year = monthDate.getFullYear();
  const month = monthDate.getMonth();
  const firstDay = new Date(year, month, 1);
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const startOffset = firstDay.getDay();
  const cells: Array<{ dateKey: string; dayNumber: number; isCurrentMonth: boolean }> = [];

  for (let index = 0; index < startOffset; index += 1) {
    const date = new Date(year, month, index - startOffset + 1);
    cells.push({
      dateKey: toDateKey(date),
      dayNumber: date.getDate(),
      isCurrentMonth: false,
    });
  }

  for (let day = 1; day <= daysInMonth; day += 1) {
    const date = new Date(year, month, day);
    cells.push({
      dateKey: toDateKey(date),
      dayNumber: day,
      isCurrentMonth: true,
    });
  }

  let nextMonthDay = 1;

  while (cells.length % 7 !== 0) {
    const nextDate = new Date(year, month + 1, nextMonthDay);
    cells.push({
      dateKey: toDateKey(nextDate),
      dayNumber: nextDate.getDate(),
      isCurrentMonth: false,
    });
    nextMonthDay += 1;
  }

  return cells;
}

export function groupScheduleColorsByDate(items: ScheduleItem[]) {
  return items.reduce<Record<string, string[]>>((groups, item) => {
    const key = getDateInputValue(item.start_at);
    const colors = groups[key] ?? [];

    if (!colors.includes(item.color)) {
      groups[key] = [...colors, item.color].slice(0, 3);
    }

    return groups;
  }, {});
}
