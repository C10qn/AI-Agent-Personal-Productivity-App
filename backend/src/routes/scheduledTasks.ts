import { Router } from "express";
import { z } from "zod";

import { buildUpcomingOccurrenceDates } from "../lib/planOccurrences.js";
import { createSupabaseClient } from "../lib/supabase.js";
import {
  type AuthenticatedRequest,
  requireAuthenticatedUser,
} from "../middleware/requireAuthenticatedUser.js";

export const scheduledTaskInputSchema = z.object({
  title: z.string().trim().min(1).max(120),
  instructions: z.string().trim().min(1).max(2_000),
  frequency: z.enum(["daily", "weekly", "monthly", "yearly"]),
  startsAt: z.string().datetime({ offset: true }),
  endsAt: z.string().datetime({ offset: true }).nullable().default(null),
  timezone: z.string().trim().min(1).max(80).default("Asia/Kuala_Lumpur"),
}).superRefine((task, context) => {
  if (task.endsAt && new Date(task.endsAt) < new Date(task.startsAt)) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ["endsAt"], message: "The end date must be after the start date." });
  }
});

export const scheduledTasksRouter = Router();

scheduledTasksRouter.post("/", requireAuthenticatedUser, async (request, response) => {
  const parsed = scheduledTaskInputSchema.safeParse(request.body);
  if (!parsed.success) {
    response.status(400).json({ message: "The scheduled task is incomplete or invalid.", issues: parsed.error.flatten() });
    return;
  }

  const authenticatedRequest = request as AuthenticatedRequest;
  const task = parsed.data;
  const client = createSupabaseClient(authenticatedRequest.auth.accessToken);
  const { data: plan, error: planError } = await client
    .from("recurring_plans")
    .insert({
      user_id: authenticatedRequest.auth.userId,
      title: task.title,
      description: task.instructions,
      plan_type: "agent_task",
      frequency: task.frequency,
      interval_count: 1,
      starts_at: task.startsAt,
      ends_at: task.endsAt,
      timezone: task.timezone,
      reminder_offsets: [],
      calendar_sync_enabled: false,
    })
    .select()
    .single();

  if (planError) {
    response.status(500).json({ message: "The scheduled task could not be saved." });
    return;
  }

  const { error: settingsError } = await client.from("agent_task_settings").insert({
    plan_id: plan.id,
    user_id: authenticatedRequest.auth.userId,
    task_kind: "agent_prompt",
    query: task.instructions,
  });
  if (settingsError) {
    response.status(500).json({ message: "The schedule was saved, but its task instructions could not be saved." });
    return;
  }

  const occurrenceDates = buildUpcomingOccurrenceDates({
    startsAt: task.startsAt,
    endsAt: task.endsAt,
    frequency: task.frequency,
    intervalCount: 1,
  });
  if (occurrenceDates.length > 0) {
    const { error: occurrencesError } = await client.from("plan_occurrences").insert(occurrenceDates.map((scheduledFor) => ({
      plan_id: plan.id,
      user_id: authenticatedRequest.auth.userId,
      scheduled_for: scheduledFor,
      effective_for: scheduledFor,
      status: "scheduled",
    })));
    if (occurrencesError) {
      response.status(500).json({ message: "The schedule was saved, but its upcoming runs could not be created." });
      return;
    }
  }

  response.status(201).json({ task: plan, occurrenceCount: occurrenceDates.length });
});
