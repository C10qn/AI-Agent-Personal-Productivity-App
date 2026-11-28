import { Router } from "express";
import { z } from "zod";

import { createSupabaseClient } from "../lib/supabase.js";
import {
  type AuthenticatedRequest,
  requireAuthenticatedUser,
} from "../middleware/requireAuthenticatedUser.js";
import type { WebSearchResult, WebSource } from "../lib/webSearch.js";

const conversationMessageSchema = z.object({
  role: z.enum(["user", "agent"]),
  content: z.string().trim().min(1).max(2_000),
  sources: z.array(z.object({
    title: z.string().trim().min(1).max(300),
    url: z.string().url().max(2_000),
  })).max(6).optional(),
  searchResults: z.array(z.object({
    title: z.string().trim().min(1).max(300),
    url: z.string().url().max(2_000),
    excerpt: z.string().max(1_400),
  })).max(10).optional(),
});

const twoDaysInMilliseconds = 2 * 24 * 60 * 60 * 1_000;

// These historic records were written by generic confirmation endpoints,
// including when a person saved an item from a manual form. They are status
// events, not turns in a conversation, and must not repopulate the Agent UI.
export function isLegacyConfirmationMessage(content: string) {
  return /^(saved your reminder for .+\.|saved your savings goal for .+\.|your recurring plan has been saved\.)$/i.test(content.trim());
}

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
    .insert(validatedMessages.map(({ sources, searchResults, ...message }) => ({
      ...message,
      user_id: userId,
      expires_at: expiresAt,
      // Search selections are short-lived context; saved plans remain the
      // source of truth for the student's productivity data.
      metadata: { sources: sources ?? [], searchResults: searchResults ?? [] },
    })));

  if (error) {
    throw new Error("Conversation history could not be saved.");
  }
}

/**
 * A small, short-lived transcript is only loaded for a referential follow-up
 * (for example, "yes, add it at 12"). Persistent plans remain the source of
 * truth; this exists solely to preserve the subject of the current exchange.
 */
export async function loadRecentConversationContext(accessToken: string, userId: string, limit = 6) {
  const { data, error } = await createSupabaseClient(accessToken)
    .from("agent_conversation_messages")
    .select("role, content, created_at")
    .eq("user_id", userId)
    .gte("expires_at", new Date().toISOString())
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw new Error("Conversation context could not be loaded.");
  return (data ?? []).filter((message) => !isLegacyConfirmationMessage(message.content)).reverse()
    .map((message) => ({ role: message.role, content: message.content }));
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
    .select("id, role, content, created_at, metadata")
    .eq("user_id", authenticatedRequest.auth.userId)
    .gte("expires_at", now)
    .order("created_at", { ascending: true });

  if (error) {
    response.status(500).json({ message: "Conversation history could not be loaded." });
    return;
  }

  response.json({
    messages: (data ?? []).filter((message) => !isLegacyConfirmationMessage(message.content)).map((message) => {
      const metadata = message.metadata as { sources?: WebSource[]; searchResults?: WebSearchResult[] } | null | undefined;
      const sources = metadata?.sources;
      const searchResults = metadata?.searchResults;
      return {
        ...message,
        sources: Array.isArray(sources) ? sources : [],
        searchResults: Array.isArray(searchResults) ? searchResults : [],
      };
    }),
  });
});
