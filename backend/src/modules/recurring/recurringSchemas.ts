import { z } from "zod";

import { durationMinutesSchema, scheduleDateTimeSchema } from "../schedule/scheduleSchemas.js";

export const recurringPlanTypeSchema = z.enum(["payment", "activity", "agent_task"]);
export const recurringFrequencySchema = z.enum(["daily", "weekly", "monthly", "yearly"]);
export const recurringPlanStatusSchema = z.enum(["active", "paused", "completed", "cancelled"]);

const recurringPlanCoreSchema = z.object({
  title: z.string().trim().min(1).max(120),
  description: z.string().trim().max(2_000).nullable().default(null),
  planType: recurringPlanTypeSchema,
  amount: z.number().positive().nullable().default(null),
  currency: z.string().trim().length(3).toUpperCase().nullable().default(null),
  frequency: recurringFrequencySchema,
  intervalCount: z.number().int().min(1).max(365).default(1),
  startsAt: scheduleDateTimeSchema,
  durationMinutes: durationMinutesSchema.default(60),
  allDay: z.boolean().default(false),
  endsAt: scheduleDateTimeSchema.nullable().default(null),
  dueDay: z.number().int().min(1).max(31).nullable().default(null),
  timezone: z.string().trim().min(1).max(80).default("Asia/Kuala_Lumpur"),
  reminderOffsets: z.array(z.number().int().nonnegative()).max(10).default([7, 1]),
  calendarSyncEnabled: z.boolean().default(true),
});

function validateRecurringPlan(plan: z.infer<typeof recurringPlanCoreSchema>, context: z.RefinementCtx) {
  if (plan.planType === "payment" && (!plan.amount || !plan.currency)) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ["amount"], message: "Payment plans require an amount and three-letter currency." });
  }
  if (plan.planType !== "payment" && (plan.amount || plan.currency)) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ["amount"], message: "Only payment plans can include an amount or currency." });
  }
  if (plan.endsAt && new Date(plan.endsAt) < new Date(plan.startsAt)) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ["endsAt"], message: "The end date must be on or after the start date." });
  }
}

export const createRecurringPlanSchema = recurringPlanCoreSchema.superRefine(validateRecurringPlan);

export const updateRecurringPlanSchema = recurringPlanCoreSchema.partial().refine(
  (value) => Object.keys(value).length > 0,
  "Provide at least one value to update.",
);

export const recurringPlanListQuerySchema = z.object({
  status: recurringPlanStatusSchema.optional(),
});

export const recurrenceOccurrenceParamsSchema = z.object({
  planId: z.string().uuid(),
});
export const occurrenceIdParamsSchema = z.object({
  occurrenceId: z.string().uuid(),
});
export const deferOccurrenceSchema = z.object({ deferDays: z.number().int().min(1).max(31) });
export const markPaidOccurrenceSchema = z.object({ amount: z.number().positive().nullable().default(null) });
export const recurringCalendarSyncResultSchema = z.object({
  deviceCalendarEventId: z.string().trim().min(1).max(512).nullable(),
  status: z.enum(["synced", "failed", "deleted"]),
  error: z.string().trim().max(500).nullable().default(null),
}).superRefine((value, context) => {
  if (value.status === "synced" && !value.deviceCalendarEventId) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ["deviceCalendarEventId"], message: "A synced occurrence needs its device calendar ID." });
  }
});

export const createScheduledAgentTaskSchema = z.object({
  title: z.string().trim().min(1).max(120),
  instructions: z.string().trim().min(1).max(2_000),
  frequency: recurringFrequencySchema,
  intervalCount: z.number().int().min(1).max(365).default(1),
  startsAt: scheduleDateTimeSchema,
  endsAt: scheduleDateTimeSchema.nullable().default(null),
  timezone: z.string().trim().min(1).max(80).default("Asia/Kuala_Lumpur"),
}).superRefine((task, context) => {
  if (task.endsAt && new Date(task.endsAt) < new Date(task.startsAt)) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ["endsAt"], message: "The end date must be on or after the start date." });
  }
});

export type CreateRecurringPlan = z.infer<typeof createRecurringPlanSchema>;
export type UpdateRecurringPlan = z.infer<typeof updateRecurringPlanSchema>;
export type CreateScheduledAgentTask = z.infer<typeof createScheduledAgentTaskSchema>;
