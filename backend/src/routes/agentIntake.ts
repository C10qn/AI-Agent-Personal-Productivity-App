import { Router } from "express";
import { z } from "zod";

import {
  agentDraftSchema,
  createAgentIntakeResponse,
  emptyAgentDraft,
} from "../lib/agentIntake.js";
import { createSupabaseClient } from "../lib/supabase.js";
import {
  type AuthenticatedRequest,
  requireAuthenticatedUser,
} from "../middleware/requireAuthenticatedUser.js";

const agentIntakeRequestSchema = z.object({
  message: z.string().trim().min(1).max(2_000),
  draft: agentDraftSchema.optional(),
});

export const agentIntakeRouter = Router();

function isAgentDemoMode() {
  return process.env.NODE_ENV !== "production" && process.env.AI_AGENT_DEMO_MODE === "true";
}

agentIntakeRouter.post("/", (request, response, next) => {
  if (isAgentDemoMode()) {
    next();
    return;
  }

  requireAuthenticatedUser(request, response, next);
}, async (request, response) => {
  const parsed = agentIntakeRequestSchema.safeParse(request.body);

  if (!parsed.success) {
    response.status(400).json({
      message: "The agent message or draft is invalid.",
      issues: parsed.error.flatten(),
    });
    return;
  }

  let existingPlans: Array<{
    title: string;
    plan_type: string;
    frequency: string;
    starts_at: string;
    ends_at: string | null;
    amount: number | string | null;
    currency: string | null;
  }> = [];

  if (!isAgentDemoMode()) {
    const authenticatedRequest = request as AuthenticatedRequest;
    const { data, error: plansError } = await createSupabaseClient(
      authenticatedRequest.auth.accessToken,
    )
      .from("recurring_plans")
      .select("title, plan_type, frequency, starts_at, ends_at, amount, currency")
      .eq("user_id", authenticatedRequest.auth.userId)
      .in("status", ["active", "paused"])
      .order("starts_at", { ascending: false })
      .limit(20);

    if (plansError) {
      response.status(500).json({ message: "Existing recurring plans could not be loaded." });
      return;
    }

    existingPlans = data ?? [];
  }

  try {
    const agentResponse = await createAgentIntakeResponse({
      message: parsed.data.message,
      draft: parsed.data.draft ?? emptyAgentDraft,
      existingPlans,
    });

    response.json(agentResponse);
  } catch (error) {
    const message = error instanceof Error ? error.message : "The agent is unavailable.";
    const unavailableConfiguration = message.endsWith("is not configured.") || message.startsWith("AI_PROVIDER must");
    const noCredits = message.includes("OpenAI request failed with status 429.");
    const timedOut = message === "OpenRouter request timed out.";

    response.status(timedOut ? 504 : unavailableConfiguration || noCredits ? 503 : 502).json({
      message: noCredits
        ? "The OpenAI API account has no credits remaining. Add API credits, then try again."
        : timedOut
          ? "The AI provider took too long to respond. Please try again."
        : unavailableConfiguration
          ? "The selected AI provider is not configured on the server."
          : "The agent could not respond right now.",
    });
  }
});
