import { Router } from "express";
import { z } from "zod";

import { createSupabaseClient } from "../lib/supabase.js";
import {
  type AuthenticatedRequest,
  requireAuthenticatedUser,
} from "../middleware/requireAuthenticatedUser.js";

const conversationMessageSchema = z.object({
  role: z.enum(["user", "agent"]),
  content: z.string().trim().min(1).max(2_000),
});

const twoDaysInMilliseconds = 2 * 24 * 60 * 60 * 1_000;

export const agentMessagesRouter = Router();

export async function storeShortLivedConversation(
  accessToken: string,
  userId: string,
  messages: Array<z.infer<typeof conversationMessageSchema>>,
) {
  const validatedMessages = z.array(conversationMessageSchema).min(1).max(2).parse(messages);
  const expiresAt = new Date(Date.now() + twoDaysInMilliseconds).toISOString();

  const { error } = await createSupabaseClient(accessToken)
    .from("agent_conversation_messages")
    .insert(validatedMessages.map((message) => ({ ...message, user_id: userId, expires_at: expiresAt })));

  if (error) {
    throw new Error("Conversation history could not be saved.");
  }
}

agentMessagesRouter.get("/", requireAuthenticatedUser, async (request, response) => {
  const authenticatedRequest = request as AuthenticatedRequest;
  const client = createSupabaseClient(authenticatedRequest.auth.accessToken);
  const now = new Date().toISOString();

  // Cleanup is deliberately best-effort. Expired messages never appear in the
  // app even if a future scheduled cleanup job has not run yet.
  await client
    .from("agent_conversation_messages")
    .delete()
    .eq("user_id", authenticatedRequest.auth.userId)
    .lt("expires_at", now);

  const { data, error } = await client
    .from("agent_conversation_messages")
    .select("id, role, content, created_at")
    .eq("user_id", authenticatedRequest.auth.userId)
    .gte("expires_at", now)
    .order("created_at", { ascending: true })
    .limit(100);

  if (error) {
    response.status(500).json({ message: "Conversation history could not be loaded." });
    return;
  }

  response.json({ messages: data ?? [] });
});
