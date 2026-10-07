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
    messages: (data ?? []).map((message) => {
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
