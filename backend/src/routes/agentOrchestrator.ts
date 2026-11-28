import { Router } from "express";
import { z } from "zod";

import { runOpenAiOrchestrator } from "../agent/orchestrator/openAiOrchestrator.js";
import { readRuntimeConfig } from "../config/runtimeConfig.js";
import { classifyAgentFailure } from "../lib/agentFailure.js";
import { type AuthenticatedRequest, requireAuthenticatedUser } from "../middleware/requireAuthenticatedUser.js";
import { storeShortLivedConversation } from "./agentMessages.js";

const requestSchema = z.object({
  message: z.string().trim().min(1).max(2_000),
  // Focused Coach is intentionally isolated from the persistent Agent chat.
  // Keep this a narrow, validated contract rather than allowing a caller to
  // select arbitrary orchestration behaviour.
  transient: z.boolean().optional().default(false),
  coachMode: z.enum(["plan", "finance", "goals", "end_of_day"]).optional(),
  coachHistory: z.array(z.object({
    role: z.enum(["user", "agent"]),
    content: z.string().trim().min(1).max(2_000),
  })).max(8).optional().default([]),
});
export const agentOrchestratorRouter = Router();

agentOrchestratorRouter.post("/", requireAuthenticatedUser, async (request, response) => {
  try {
    const { message, transient, coachMode, coachHistory } = requestSchema.parse(request.body);
    const authenticated = request as AuthenticatedRequest;
    const result = await runOpenAiOrchestrator(message, {
      requestId: response.locals.requestId as string,
      userId: authenticated.auth.userId,
      accessToken: authenticated.auth.accessToken,
      now: new Date(),
      config: readRuntimeConfig(),
    }, { transient, coachMode, coachHistory });
    // Conversation is convenience context only; the actual source of truth is
    // the validated schedule, recurring, and finance modules.
    if (!transient) {
      try {
        await storeShortLivedConversation(authenticated.auth.accessToken, authenticated.auth.userId, [
          { role: "user", content: message },
          {
            role: "agent",
            content: result.message,
            ...(result.sources ? { sources: result.sources } : {}),
            ...(result.searchResults ? { searchResults: result.searchResults } : {}),
          },
        ]);
      } catch { /* A valid agent action must not fail because history storage failed. */ }
    }
    response.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : "The agent is unavailable.";
    if (process.env.DEBUG_AGENT_OUTPUT === "true") {
      console.warn("Agent orchestrator provider failure.", { message });
    }
    const failure = classifyAgentFailure(message);
    response.status(failure.status).json({ message: failure.message });
  }
});
