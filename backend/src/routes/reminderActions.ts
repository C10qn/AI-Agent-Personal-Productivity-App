import { Router } from "express";
import { z } from "zod";

import { createRecurringRepository } from "../modules/recurring/recurringRepository.js";
import { createRecurringService } from "../modules/recurring/recurringService.js";
import { createScheduleRepository } from "../modules/schedule/scheduleRepository.js";
import { createScheduleService } from "../modules/schedule/scheduleService.js";
import {
  type AuthenticatedRequest,
  requireAuthenticatedUser,
} from "../middleware/requireAuthenticatedUser.js";

const reminderSourceSchema = z.enum(["recurring", "single", "device_calendar"]);
const reminderIdSchema = z.string().uuid();
const scheduledAtSchema = z
  .string()
  .trim()
  .transform((value) => (/^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T00:00:00+08:00` : value))
  .pipe(z.string().datetime({ offset: true }));

export const reminderActionParamsSchema = z.object({
  source: reminderSourceSchema,
  id: reminderIdSchema,
});

/** Imported device calendar events are displayed in the agenda but never mutated by this app. */
export function isReadOnlyReminderSource(source: z.infer<typeof reminderSourceSchema>) {
  return source === "device_calendar";
}

export const reminderRescheduleSchema = z.object({
  scheduledAt: scheduledAtSchema,
});

export const reminderDeferSchema = z.object({
  deferDays: z.number().int().min(1).max(31),
});

export const reminderActionsRouter = Router();

function scheduleServiceFor(request: AuthenticatedRequest) {
  return createScheduleService(createScheduleRepository(request.auth.accessToken, request.auth.userId));
}

function recurringServiceFor(request: AuthenticatedRequest) {
  return createRecurringService(createRecurringRepository(request.auth.accessToken, request.auth.userId));
}

reminderActionsRouter.post("/:source/:id/complete", requireAuthenticatedUser, async (request, response, next) => {
  const params = reminderActionParamsSchema.safeParse(request.params);
  if (!params.success) {
    response.status(400).json({ message: "The reminder action is invalid." });
    return;
  }

  const authenticatedRequest = request as AuthenticatedRequest;
  if (isReadOnlyReminderSource(params.data.source)) {
    response.status(409).json({ message: "Imported calendar events are read-only. Mark this event complete in its original calendar." });
    return;
  }
  if (params.data.source === "single") {
    try {
      response.json({ reminder: await scheduleServiceFor(authenticatedRequest).completeItem(params.data.id) });
    } catch (error) {
      next(error);
    }
    return;
  }
  try {
    response.json({ reminder: await recurringServiceFor(authenticatedRequest).completeOccurrence(params.data.id) });
  } catch (error) { next(error); }
});

reminderActionsRouter.post("/:source/:id/reschedule", requireAuthenticatedUser, async (request, response, next) => {
  const params = reminderActionParamsSchema.safeParse(request.params);
  const body = reminderRescheduleSchema.safeParse(request.body);
  if (!params.success || !body.success) {
    response.status(400).json({ message: "Choose a valid new reminder date and time." });
    return;
  }

  const authenticatedRequest = request as AuthenticatedRequest;
  if (isReadOnlyReminderSource(params.data.source)) {
    response.status(409).json({ message: "Imported calendar events are read-only. Change this event in its original calendar." });
    return;
  }
  if (params.data.source === "single") {
    try {
      response.json({ reminder: await scheduleServiceFor(authenticatedRequest).rescheduleItem(params.data.id, body.data.scheduledAt) });
    } catch (error) {
      next(error);
    }
    return;
  }
  try {
    response.json({ reminder: await recurringServiceFor(authenticatedRequest).rescheduleOccurrence(params.data.id, body.data.scheduledAt) });
  } catch (error) { next(error); }
});

reminderActionsRouter.post("/:source/:id/defer", requireAuthenticatedUser, async (request, response, next) => {
  const params = reminderActionParamsSchema.safeParse(request.params);
  const body = reminderDeferSchema.safeParse(request.body);
  if (!params.success || !body.success) {
    response.status(400).json({ message: "Choose a valid number of days to move the reminder." });
    return;
  }

  const authenticatedRequest = request as AuthenticatedRequest;
  if (isReadOnlyReminderSource(params.data.source)) {
    response.status(409).json({ message: "Imported calendar events are read-only. Change this event in its original calendar." });
    return;
  }
  if (params.data.source === "single") {
    try {
      response.json({ reminder: await scheduleServiceFor(authenticatedRequest).deferItem(params.data.id, body.data.deferDays) });
    } catch (error) {
      next(error);
    }
    return;
  }
  try {
    response.json({ reminder: await recurringServiceFor(authenticatedRequest).deferOccurrence(params.data.id, body.data.deferDays) });
  } catch (error) { next(error); }
});
