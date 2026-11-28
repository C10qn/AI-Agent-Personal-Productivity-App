import { ApplicationError, ResourceNotFoundError } from "../../shared/errors/applicationError.js";
import type { ProfileRepository } from "./profileRepository.js";
import type { UpdateProfile } from "./profileSchemas.js";

type ProfileRow = {
  username: string;
  email: string;
  university_name: string | null;
  programme: string | null;
  country: string | null;
  state_region: string | null;
  city: string | null;
  occupation: string | null;
  age: number | null;
  monthly_salary: number | string | null;
  preferred_currency: string;
  income_payday: number;
  monthly_spending_target: number | string | null;
  default_task_duration_minutes: number;
  default_reminder_minutes: number;
  response_style: "concise" | "detailed";
  proactive_suggestions_enabled: boolean;
  show_action_trace: boolean;
  calendar_sync_enabled: boolean;
};

function databaseFailure(operation: string, cause: { message: string } | null) {
  return new ApplicationError("PROFILE_DATABASE_ERROR", `The ${operation} could not be completed.`, 500, {
    ...(process.env.NODE_ENV === "production" ? {} : { databaseMessage: cause?.message }),
  });
}

/** Maps database naming to the small, client-safe profile contract. */
export function mapProfile(row: ProfileRow) {
  return {
    displayName: row.username,
    email: row.email,
    universityName: row.university_name,
    programme: row.programme,
    country: row.country,
    stateRegion: row.state_region,
    city: row.city,
    occupation: row.occupation,
    age: row.age,
    monthlySalary: row.monthly_salary === null ? null : Number(row.monthly_salary),
    preferredCurrency: row.preferred_currency,
    incomePayday: row.income_payday,
    monthlySpendingTarget: row.monthly_spending_target === null ? null : Number(row.monthly_spending_target),
    defaultTaskDurationMinutes: row.default_task_duration_minutes,
    defaultReminderMinutes: row.default_reminder_minutes,
    responseStyle: row.response_style,
    proactiveSuggestionsEnabled: row.proactive_suggestions_enabled,
    showActionTrace: row.show_action_trace,
    calendarSyncEnabled: row.calendar_sync_enabled,
  };
}

export function createProfileService(repository: ProfileRepository) {
  const read = async (operation: string, request: () => ReturnType<ProfileRepository["get"]> | ReturnType<ProfileRepository["update"]>) => {
    const { data, error } = await request();
    if (error) throw databaseFailure(operation, error);
    if (!data) throw new ResourceNotFoundError("Profile");
    return mapProfile(data as ProfileRow);
  };

  return {
    get: () => read("profile retrieval", () => repository.get()),
    update: (input: UpdateProfile) => read("profile update", () => repository.update(input)),
  };
}
