import { Router } from "express";
import { z } from "zod";

import { createSupabaseClient } from "../lib/supabase.js";
import {
  type AuthenticatedRequest,
  requireAuthenticatedUser,
} from "../middleware/requireAuthenticatedUser.js";

const optionalText = z.string().trim().min(1).max(2_000).nullable().optional();
const optionalDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional();
const optionalUrl = z.string().trim().url().max(2_048).nullable().optional();

const savingsGoalFields = {
  title: z.string().trim().min(1).max(120),
  targetAmount: z.number().positive(),
  savedAmount: z.number().nonnegative().default(0),
  currency: z.string().trim().length(3).toUpperCase().default("MYR"),
  monthlyContribution: z.number().positive().nullable().optional(),
  targetDate: optionalDate,
  description: optionalText,
  referenceUrl: optionalUrl,
  status: z.enum(["active", "completed", "archived"]).default("active"),
};

export const savingsGoalInputSchema = z.object(savingsGoalFields);
export const savingsGoalUpdateSchema = z.object(savingsGoalFields).partial().refine(
  (goal) => Object.keys(goal).length > 0,
  { message: "Provide at least one field to update." },
);

const goalIdSchema = z.string().uuid();
const goalListQuerySchema = z.object({
  status: z.enum(["active", "completed", "archived"]).optional(),
});

function toDatabaseGoal(goal: z.infer<typeof savingsGoalInputSchema>) {
  return {
    title: goal.title,
    target_amount: goal.targetAmount,
    saved_amount: goal.savedAmount,
    currency: goal.currency,
    monthly_contribution: goal.monthlyContribution ?? null,
    target_date: goal.targetDate ?? null,
    description: goal.description ?? null,
    reference_url: goal.referenceUrl ?? null,
    status: goal.status,
  };
}

function toDatabaseGoalUpdate(goal: z.infer<typeof savingsGoalUpdateSchema>) {
  const update: Record<string, string | number | null> = {};
  if (goal.title !== undefined) update.title = goal.title;
  if (goal.targetAmount !== undefined) update.target_amount = goal.targetAmount;
  if (goal.savedAmount !== undefined) update.saved_amount = goal.savedAmount;
  if (goal.currency !== undefined) update.currency = goal.currency;
  if ("monthlyContribution" in goal) update.monthly_contribution = goal.monthlyContribution ?? null;
  if ("targetDate" in goal) update.target_date = goal.targetDate ?? null;
  if ("description" in goal) update.description = goal.description ?? null;
  if ("referenceUrl" in goal) update.reference_url = goal.referenceUrl ?? null;
  if (goal.status !== undefined) update.status = goal.status;
  return update;
}

export const savingsGoalsRouter = Router();

savingsGoalsRouter.get("/", requireAuthenticatedUser, async (request, response) => {
  const parsed = goalListQuerySchema.safeParse(request.query);
  if (!parsed.success) {
    response.status(400).json({ message: "The savings-goal filters are invalid." });
    return;
  }

  const authenticatedRequest = request as AuthenticatedRequest;
  let query = createSupabaseClient(authenticatedRequest.auth.accessToken)
    .from("savings_goals")
    .select()
    .eq("user_id", authenticatedRequest.auth.userId)
    .order("created_at", { ascending: false });
  if (parsed.data.status) query = query.eq("status", parsed.data.status);
  const { data, error } = await query;
  if (error) {
    response.status(500).json({ message: "Savings goals could not be loaded." });
    return;
  }
  response.json({ goals: data });
});

savingsGoalsRouter.post("/", requireAuthenticatedUser, async (request, response) => {
  const parsed = savingsGoalInputSchema.safeParse(request.body);
  if (!parsed.success) {
    response.status(400).json({ message: "The savings goal is incomplete or invalid.", issues: parsed.error.flatten() });
    return;
  }
  const authenticatedRequest = request as AuthenticatedRequest;
  const { data, error } = await createSupabaseClient(authenticatedRequest.auth.accessToken)
    .from("savings_goals")
    .insert({ user_id: authenticatedRequest.auth.userId, ...toDatabaseGoal(parsed.data) })
    .select()
    .single();
  if (error) {
    response.status(500).json({ message: "The savings goal could not be saved." });
    return;
  }
  response.status(201).json({ goal: data });
});

savingsGoalsRouter.patch("/:goalId", requireAuthenticatedUser, async (request, response) => {
  const goalId = goalIdSchema.safeParse(request.params.goalId);
  const parsed = savingsGoalUpdateSchema.safeParse(request.body);
  if (!goalId.success || !parsed.success) {
    response.status(400).json({ message: "The savings-goal update is invalid.", issues: parsed.success ? undefined : parsed.error.flatten() });
    return;
  }
  const authenticatedRequest = request as AuthenticatedRequest;
  const { data, error } = await createSupabaseClient(authenticatedRequest.auth.accessToken)
    .from("savings_goals")
    .update(toDatabaseGoalUpdate(parsed.data))
    .eq("id", goalId.data)
    .eq("user_id", authenticatedRequest.auth.userId)
    .select()
    .maybeSingle();
  if (error) {
    response.status(500).json({ message: "The savings goal could not be updated." });
    return;
  }
  if (!data) {
    response.status(404).json({ message: "Savings goal not found." });
    return;
  }
  response.json({ goal: data });
});

savingsGoalsRouter.delete("/:goalId", requireAuthenticatedUser, async (request, response) => {
  const goalId = goalIdSchema.safeParse(request.params.goalId);
  if (!goalId.success) {
    response.status(400).json({ message: "The savings-goal ID is invalid." });
    return;
  }
  const authenticatedRequest = request as AuthenticatedRequest;
  const { data, error } = await createSupabaseClient(authenticatedRequest.auth.accessToken)
    .from("savings_goals")
    .delete()
    .eq("id", goalId.data)
    .eq("user_id", authenticatedRequest.auth.userId)
    .select("id")
    .maybeSingle();
  if (error) {
    response.status(500).json({ message: "The savings goal could not be deleted." });
    return;
  }
  if (!data) {
    response.status(404).json({ message: "Savings goal not found." });
    return;
  }
  response.status(204).send();
});
