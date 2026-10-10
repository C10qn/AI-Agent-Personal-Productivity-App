import type { RecurringPlan } from "../lib/agentApi";

export function startOfWeek(date: Date) {
  const start = new Date(date);
  start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
  start.setHours(0, 0, 0, 0);
  return start;
}

export function sameLocalDay(left: Date, right: Date) {
  return left.getFullYear() === right.getFullYear()
    && left.getMonth() === right.getMonth()
    && left.getDate() === right.getDate();
}

export function formatTime(value: string) {
  return new Date(value).toLocaleTimeString("en-MY", { hour: "numeric", minute: "2-digit" });
}

export function formatDate(value: string | null) {
  if (!value) return "Not set";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString("en-MY", { day: "numeric", month: "short", year: "numeric" });
}

export function greetingForNow() {
  const hour = new Date().getHours();
  return hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
}

export function repeatLabel(frequency: RecurringPlan["frequency"]) {
  return frequency === "daily" ? "Every day" : frequency === "weekly" ? "Every week" : frequency === "monthly" ? "Every month" : frequency === "yearly" ? "Every year" : "Custom repeat";
}
