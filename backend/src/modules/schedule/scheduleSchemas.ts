import { z } from "zod";

/** Accepts ISO datetimes and makes date-only input unambiguous for Malaysian users. */
export const scheduleDateTimeSchema = z
  .string()
  .trim()
  .transform((value) => (/^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T00:00:00+08:00` : value))
  .pipe(z.string().datetime({ offset: true }));

export const scheduleItemTypeSchema = z.enum(["task", "appointment", "payment"]);
export const scheduleItemStatusSchema = z.enum(["scheduled", "completed", "cancelled"]);
export const durationMinutesSchema = z.number().int().min(5).max(1_440);

export const createScheduleItemSchema = z.object({
  title: z.string().trim().min(1).max(120),
  itemType: scheduleItemTypeSchema,
  scheduledAt: scheduleDateTimeSchema,
  durationMinutes: durationMinutesSchema.default(60),
  allDay: z.boolean().default(false),
  allowConflictingTime: z.boolean().default(false),
  notes: z.string().trim().max(2_000).nullable().default(null),
  reminderOffsets: z.array(z.number().int().nonnegative()).max(10).default([0]),
  calendarSyncEnabled: z.boolean().default(true),
});

export const updateScheduleItemSchema = z.object({
  title: z.string().trim().min(1).max(120).optional(),
  itemType: scheduleItemTypeSchema.optional(),
  scheduledAt: scheduleDateTimeSchema.optional(),
  durationMinutes: durationMinutesSchema.optional(),
  allDay: z.boolean().optional(),
  notes: z.string().trim().max(2_000).nullable().optional(),
  reminderOffsets: z.array(z.number().int().nonnegative()).max(10).optional(),
  calendarSyncEnabled: z.boolean().optional(),
}).refine((value) => Object.keys(value).length > 0, "Provide at least one value to update.");

export const agendaRangeSchema = z.object({
  from: scheduleDateTimeSchema,
  to: scheduleDateTimeSchema,
}).refine(({ from, to }) => new Date(to) >= new Date(from), {
  message: "The agenda end must be on or after the start.",
  path: ["to"],
});

/** A read-only availability check before a client saves a timed activity. */
export const scheduleAvailabilitySchema = z.object({
  scheduledAt: scheduleDateTimeSchema,
  durationMinutes: durationMinutesSchema.default(60),
  allDay: z.boolean().default(false),
  excludeItemId: z.string().uuid().optional(),
  excludePlanId: z.string().uuid().optional(),
});

export const importDeviceCalendarEventsSchema = z.object({
  windowStart: scheduleDateTimeSchema,
  windowEnd: scheduleDateTimeSchema,
  events: z.array(z.object({
    externalEventId: z.string().trim().min(1).max(512),
    calendarName: z.string().trim().min(1).max(120),
    title: z.string().trim().min(1).max(120),
    startsAt: scheduleDateTimeSchema,
    endsAt: scheduleDateTimeSchema.nullable().default(null),
    allDay: z.boolean().default(false),
    location: z.string().trim().max(500).nullable().default(null),
    notes: z.string().trim().max(2_000).nullable().default(null),
  }).superRefine((event, context) => {
    if (event.endsAt && new Date(event.endsAt) < new Date(event.startsAt)) {
      context.addIssue({ code: z.ZodIssueCode.custom, path: ["endsAt"], message: "The end time must be after the start time." });
    }
  })).max(500),
}).superRefine((value, context) => {
  if (new Date(value.windowEnd) <= new Date(value.windowStart)) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ["windowEnd"], message: "The calendar sync window must end after it starts." });
  }
});

export const recordCalendarSyncResultSchema = z.object({
  deviceCalendarEventId: z.string().trim().min(1).max(512).nullable(),
  status: z.enum(["synced", "failed", "deleted"]),
  error: z.string().trim().max(500).nullable().default(null),
}).superRefine((value, context) => {
  if (value.status === "synced" && !value.deviceCalendarEventId) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ["deviceCalendarEventId"], message: "A synced event needs its device calendar ID." });
  }
});

export type CreateScheduleItem = z.infer<typeof createScheduleItemSchema>;
export type UpdateScheduleItem = z.infer<typeof updateScheduleItemSchema>;
export type AgendaRange = z.infer<typeof agendaRangeSchema>;
export type ScheduleAvailability = z.infer<typeof scheduleAvailabilitySchema>;
export type ImportedCalendarEvent = z.infer<typeof importDeviceCalendarEventsSchema>["events"][number];
export type CalendarImportWindow = Pick<z.infer<typeof importDeviceCalendarEventsSchema>, "windowStart" | "windowEnd">;
