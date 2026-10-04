import { Router } from "express";
import { z } from "zod";

import { createSupabaseClient } from "../lib/supabase.js";
import {
  type AuthenticatedRequest,
  requireAuthenticatedUser,
} from "../middleware/requireAuthenticatedUser.js";

const reminderSourceSchema = z.enum(["recurring", "single"]);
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

export const reminderRescheduleSchema = z.object({
  scheduledAt: scheduledAtSchema,
});

export const reminderDeferSchema = z.object({
  deferDays: z.number().int().min(1).max(31),
});

export const reminderActionsRouter = Router();

async function updateReminder(
  authenticatedRequest: AuthenticatedRequest,
  source: z.infer<typeof reminderSourceSchema>,
  id: string,
  update: Record<string, unknown>,
) {
  const client = createSupabaseClient(authenticatedRequest.auth.accessToken);
  const table = source === "recurring" ? "plan_occurrences" : "one_time_items";
  const { data, error } = await client
    .from(table)
    .update(update)
    .eq("id", id)
    .eq("user_id", authenticatedRequest.auth.userId)
    .select()
    .maybeSingle();

  return { data, error };
}

reminderActionsRouter.post("/:source/:id/complete", requireAuthenticatedUser, async (request, response) => {
  const params = reminderActionParamsSchema.safeParse(request.params);
  if (!params.success) {
    response.status(400).json({ message: "The reminder action is invalid." });
    return;
  }

  const authenticatedRequest = request as AuthenticatedRequest;
  const update = params.data.source === "recurring"
    ? { status: "completed", completed_at: new Date().toISOString() }
    : { status: "completed" };
  const { data, error } = await updateReminder(authenticatedRequest, params.data.source, params.data.id, update);

  if (error) {
    response.status(500).json({ message: "The reminder could not be completed." });
    return;
  }
  if (!data) {
    response.status(404).json({ message: "This reminder is no longer available." });
    return;
  }

  response.json({ reminder: data });
});

reminderActionsRouter.post("/:source/:id/reschedule", requireAuthenticatedUser, async (request, response) => {
  const params = reminderActionParamsSchema.safeParse(request.params);
  const body = reminderRescheduleSchema.safeParse(request.body);
  if (!params.success || !body.success) {
    response.status(400).json({ message: "Choose a valid new reminder date and time." });
    return;
  }

  const authenticatedRequest = request as AuthenticatedRequest;
  const update = params.data.source === "recurring"
    ? { status: "deferred", effective_for: body.data.scheduledAt }
    : { status: "scheduled", scheduled_at: body.data.scheduledAt };
  const { data, error } = await updateReminder(authenticatedRequest, params.data.source, params.data.id, update);

  if (error) {
    response.status(500).json({ message: "The reminder could not be rescheduled." });
    return;
  }
  if (!data) {
    response.status(404).json({ message: "This reminder is no longer available." });
    return;
  }

  response.json({ reminder: data });
});

reminderActionsRouter.post("/:source/:id/defer", requireAuthenticatedUser, async (request, response) => {
  const params = reminderActionParamsSchema.safeParse(request.params);
  const body = reminderDeferSchema.safeParse(request.body);
  if (!params.success || !body.success) {
    response.status(400).json({ message: "Choose a valid number of days to move the reminder." });
    return;
  }

  const authenticatedRequest = request as AuthenticatedRequest;
  const client = createSupabaseClient(authenticatedRequest.auth.accessToken);
  const isRecurring = params.data.source === "recurring";
  const dateColumn = isRecurring ? "effective_for" : "scheduled_at";
  const table = isRecurring ? "plan_occurrences" : "one_time_items";
  const { data: current, error: loadError } = await client
    .from(table)
    .select(`id, ${dateColumn}`)
    .eq("id", params.data.id)
    .eq("user_id", authenticatedRequest.auth.userId)
    .maybeSingle();

  if (loadError) {
    response.status(500).json({ message: "The reminder could not be loaded." });
    return;
  }
  if (!current) {
    response.status(404).json({ message: "This reminder is no longer available." });
    return;
  }

  const currentDate = new Date((current as Record<string, string>)[dateColumn]);
  currentDate.setUTCDate(currentDate.getUTCDate() + body.data.deferDays);
  const update = isRecurring
    ? { status: "deferred", effective_for: currentDate.toISOString() }
    : { status: "scheduled", scheduled_at: currentDate.toISOString() };
  const { data, error } = await updateReminder(authenticatedRequest, params.data.source, params.data.id, update);

  if (error) {
    response.status(500).json({ message: "The reminder could not be moved." });
    return;
  }
  if (!data) {
    response.status(404).json({ message: "This reminder is no longer available." });
    return;
  }

  response.json({ reminder: data });
});
