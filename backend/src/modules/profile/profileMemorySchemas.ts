import { z } from "zod";

export const profileMemoryCategorySchema = z.enum([
  "education",
  "schedule_preference",
  "planning_preference",
  "learning_preference",
  "interest",
  "personal_goal",
  "financial_preference",
  "availability",
  "personal_context",
]);

export const profileMemorySchema = z.object({
  key: z.string().trim().regex(/^[a-z0-9][a-z0-9_:-]{1,79}$/),
  category: profileMemoryCategorySchema,
  value: z.string().trim().min(1).max(240),
  confidence: z.number().min(0.9).max(1),
});

export const rememberUserInformationSchema = z.object({
  profile: z.object({
    displayName: z.string().trim().min(2).max(50).optional(),
    universityName: z.string().trim().min(1).max(120).optional(),
    programme: z.string().trim().min(1).max(120).optional(),
    country: z.string().trim().min(1).max(120).optional(),
    stateRegion: z.string().trim().min(1).max(120).optional(),
    city: z.string().trim().min(1).max(120).optional(),
    occupation: z.string().trim().min(1).max(120).optional(),
    age: z.number().int().min(13).max(120).optional(),
    monthlySalary: z.number().positive().max(1_000_000_000).optional(),
    preferredCurrency: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/).optional(),
    incomePayday: z.number().int().min(1).max(31).optional(),
    monthlySpendingTarget: z.number().positive().max(1_000_000_000).optional(),
    defaultTaskDurationMinutes: z.number().int().min(5).max(480).optional(),
    defaultReminderMinutes: z.number().int().min(0).max(10_080).optional(),
  }).optional(),
  memories: z.array(profileMemorySchema).max(5).optional(),
}).refine(
  (value) => Boolean(value.profile && Object.keys(value.profile).length > 0) || Boolean(value.memories?.length),
  "Provide at least one explicit user fact to remember.",
);

export type ProfileMemory = z.infer<typeof profileMemorySchema>;
export type RememberUserInformation = z.infer<typeof rememberUserInformationSchema>;
