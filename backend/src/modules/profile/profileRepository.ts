import { createSupabaseClient } from "../../lib/supabase.js";
import type { UpdateProfile } from "./profileSchemas.js";

const profileFields = "username, email, about_me, monthly_salary, preferred_currency, income_payday, monthly_spending_target, default_task_duration_minutes, default_reminder_minutes, response_style, proactive_suggestions_enabled, show_action_trace, calendar_sync_enabled";

/** Isolates profile persistence from HTTP and AI orchestration. */
export function createProfileRepository(accessToken: string, userId: string) {
  const client = createSupabaseClient(accessToken);

  const profileRow = (input: UpdateProfile) => {
    const row: Record<string, unknown> = {};
    if (input.displayName !== undefined) row.username = input.displayName;
    if (input.aboutMe !== undefined) row.about_me = input.aboutMe;
    if ("monthlySalary" in input) row.monthly_salary = input.monthlySalary;
    if (input.preferredCurrency !== undefined) row.preferred_currency = input.preferredCurrency;
    if (input.incomePayday !== undefined) row.income_payday = input.incomePayday;
    if ("monthlySpendingTarget" in input) row.monthly_spending_target = input.monthlySpendingTarget;
    if (input.defaultTaskDurationMinutes !== undefined) row.default_task_duration_minutes = input.defaultTaskDurationMinutes;
    if (input.defaultReminderMinutes !== undefined) row.default_reminder_minutes = input.defaultReminderMinutes;
    if (input.responseStyle !== undefined) row.response_style = input.responseStyle;
    if (input.proactiveSuggestionsEnabled !== undefined) row.proactive_suggestions_enabled = input.proactiveSuggestionsEnabled;
    if (input.showActionTrace !== undefined) row.show_action_trace = input.showActionTrace;
    if (input.calendarSyncEnabled !== undefined) row.calendar_sync_enabled = input.calendarSyncEnabled;
    return row;
  };

  return {
    get() {
      return client.from("profiles").select(profileFields).eq("id", userId).maybeSingle();
    },
    update(input: UpdateProfile) {
      return client.from("profiles").update(profileRow(input)).eq("id", userId).select(profileFields).maybeSingle();
    },
  };
}

export type ProfileRepository = ReturnType<typeof createProfileRepository>;
