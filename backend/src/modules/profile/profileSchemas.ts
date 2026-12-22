import { z } from "zod";

/** Only user-editable profile preferences live here. Regional defaults are fixed by the application. */
export const updateProfileSchema = z.object({
  displayName: z.string().trim().min(2).max(50).optional(),
  aboutMe: z.string().trim().max(4000).optional(),
  monthlySalary: z.number().positive().max(1_000_000_000).nullable().optional(),
  preferredCurrency: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/, "Use a three-letter currency code.").optional(),
  incomePayday: z.number().int().min(1).max(31).optional(),
  monthlySpendingTarget: z.number().positive().max(1_000_000_000).nullable().optional(),
  defaultTaskDurationMinutes: z.number().int().min(5).max(480).optional(),
  defaultReminderMinutes: z.number().int().min(0).max(10_080).optional(),
  responseStyle: z.enum(["concise", "detailed"]).optional(),
  proactiveSuggestionsEnabled: z.boolean().optional(),
  showActionTrace: z.boolean().optional(),
  calendarSyncEnabled: z.boolean().optional(),
}).strict().refine((value) => Object.keys(value).length > 0, "Provide at least one profile value to update.");

export type UpdateProfile = z.infer<typeof updateProfileSchema>;
