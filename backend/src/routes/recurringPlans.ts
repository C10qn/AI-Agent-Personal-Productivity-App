import { Router } from "express";
import { z } from "zod";

import {
  type AuthenticatedRequest,
  requireAuthenticatedUser,
} from "../middleware/requireAuthenticatedUser.js";
import { createSupabaseClient } from "../lib/supabase.js";

export const recurringPlanInputSchema = z
  .object({
    title: z.string().trim().min(1).max(120),
    description: z.string().trim().max(2_000).optional(),
    planType: z.enum(["payment", "activity", "agent_task"]),
    amount: z.number().positive().optional(),
    currency: z.string().trim().length(3).toUpperCase().optional(),
    frequency: z.enum(["daily", "weekly", "monthly", "yearly", "custom"]),
    intervalCount: z.number().int().positive().default(1),
    startsAt: z.string().datetime({ offset: true }),
    endsAt: z.string().datetime({ offset: true }).optional(),
    timezone: z.string().trim().min(1).max(80).default("Asia/Kuala_Lumpur"),
    reminderOffsets: z.array(z.number().int().nonnegative()).max(10).default([7, 1]),
    calendarSyncEnabled: z.boolean().default(false),
  })
  .superRefine((plan, context) => {
    if (plan.planType === "payment" && (!plan.amount || !plan.currency)) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Payment plans require both an amount and a three-letter currency.",
        path: ["amount"],
      });
    }

    if (plan.endsAt && new Date(plan.endsAt) < new Date(plan.startsAt)) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: "The end date must be on or after the start date.",
        path: ["endsAt"],
      });
    }
  });

export const recurringPlanListQuerySchema = z.object({
  status: z.enum(["active", "paused", "completed", "cancelled"]).optional(),
});

export const recurringPlansRouter = Router();

recurringPlansRouter.get("/", requireAuthenticatedUser, async (request, response) => {
  const parsed = recurringPlanListQuerySchema.safeParse(request.query);

  if (!parsed.success) {
    response.status(400).json({ message: "The recurring plan filter is invalid." });
    return;
  }

  const authenticatedRequest = request as AuthenticatedRequest;
  let query = createSupabaseClient(authenticatedRequest.auth.accessToken)
    .from("recurring_plans")
    .select(
      "id, title, plan_type, amount, currency, frequency, starts_at, ends_at, status, calendar_sync_enabled, created_at",
    )
    .eq("user_id", authenticatedRequest.auth.userId)
    .order("starts_at", { ascending: true });

  if (parsed.data.status) {
    query = query.eq("status", parsed.data.status);
  }

  const { data, error } = await query;

  if (error) {
    response.status(500).json({ message: "Recurring plans could not be loaded." });
    return;
  }

  response.json({ plans: data ?? [] });
});

recurringPlansRouter.post("/", requireAuthenticatedUser, async (request, response) => {
  const parsed = recurringPlanInputSchema.safeParse(request.body);

  if (!parsed.success) {
    response.status(400).json({
      message: "The recurring plan is incomplete or invalid.",
      issues: parsed.error.flatten(),
    });
    return;
  }

  const authenticatedRequest = request as AuthenticatedRequest;
  const plan = parsed.data;
  const { data, error } = await createSupabaseClient(authenticatedRequest.auth.accessToken)
    .from("recurring_plans")
    .insert({
      user_id: authenticatedRequest.auth.userId,
      title: plan.title,
      description: plan.description ?? null,
      plan_type: plan.planType,
      amount: plan.amount ?? null,
      currency: plan.currency ?? null,
      frequency: plan.frequency,
      interval_count: plan.intervalCount,
      starts_at: plan.startsAt,
      ends_at: plan.endsAt ?? null,
      timezone: plan.timezone,
      reminder_offsets: plan.reminderOffsets,
      calendar_sync_enabled: plan.calendarSyncEnabled,
    })
    .select()
    .single();

  if (error) {
    response.status(500).json({
      message: "The recurring plan could not be saved.",
    });
    return;
  }

  response.status(201).json({ plan: data });
});
