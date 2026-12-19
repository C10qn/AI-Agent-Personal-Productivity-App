import { z } from "zod";

import { createSupabaseClient } from "../../lib/supabase.js";

export const pendingActionKindSchema = z.enum([
  "schedule_item",
  "recurring_plan",
  "financial_transaction",
  "savings_goal",
  "web_search",
  "delete_action",
]);

export const followUpOptionSchema = z.object({
  label: z.string().trim().min(1).max(80),
  value: z.string().trim().min(1).max(300),
});

export const guidedFollowUpSchema = z.object({
  question: z.string().trim().min(1).max(500),
  options: z.array(followUpOptionSchema).max(4).default([]),
  pendingAction: z.object({
    kind: pendingActionKindSchema,
    draft: z.record(z.string(), z.unknown()),
  }),
});

export type GuidedFollowUp = z.infer<typeof guidedFollowUpSchema>;
export type PendingAction = GuidedFollowUp["pendingAction"] & {
  id: string;
  question: string;
  options: z.infer<typeof followUpOptionSchema>[];
};
export type RecentScheduleAction = {
  id: string;
  item: { id: string; title: string; scheduledAt: string; reminderOffsets: number[] };
};

const resourceId = z.string().uuid();

/** The only destructive operations that can be persisted for a later click.
 * We persist an allow-listed operation and one user-owned ID, never arbitrary
 * model-generated SQL or a general function name. */
export const pendingDeleteActionSchema = z.discriminatedUnion("operation", [
  z.object({ operation: z.literal("cancel_schedule_item"), itemId: resourceId, summary: z.string().min(1).max(300) }),
  z.object({ operation: z.literal("cancel_recurring_plan"), planId: resourceId, summary: z.string().min(1).max(300) }),
  z.object({ operation: z.literal("cancel_recurring_occurrence"), occurrenceId: resourceId, summary: z.string().min(1).max(300) }),
  z.object({ operation: z.literal("delete_financial_transaction"), id: resourceId, summary: z.string().min(1).max(300) }),
  z.object({ operation: z.literal("delete_savings_goal"), id: resourceId, summary: z.string().min(1).max(300) }),
]);

export type PendingDeleteAction = z.infer<typeof pendingDeleteActionSchema>;

const savedScheduleItemSchema = z.object({
  id: z.string().uuid(),
  title: z.string().trim().min(1).max(120),
  scheduledAt: z.string().datetime({ offset: true }),
  reminderOffsets: z.array(z.number().int().nonnegative()).max(10),
});

/** Remember a completed direct save as well as a guided save. Follow-up
 * language such as “move it to 4 pm” must not depend on whether the initial
 * request happened to require a clarification. */
export async function rememberRecentScheduleAction(
  accessToken: string,
  userId: string,
  item: RecentScheduleAction["item"],
) {
  const { error } = await createSupabaseClient(accessToken)
    .from("agent_pending_actions")
    .insert({
      user_id: userId,
      action_kind: "schedule_item",
      status: "completed",
      completed_at: new Date().toISOString(),
      expires_at: new Date(Date.now() + 15 * 60 * 1_000).toISOString(),
      payload: { savedScheduleItem: savedScheduleItemSchema.parse(item) },
    });
  if (error) throw new Error("Recent schedule action could not be saved.");
}

/** Persists the one unfinished conversation action a student can resume later. */
export async function savePendingAction(accessToken: string, userId: string, followUp: GuidedFollowUp): Promise<PendingAction> {
  const client = createSupabaseClient(accessToken);
  const now = new Date().toISOString();
  const { error: expireError } = await client
    .from("agent_pending_actions")
    .update({ status: "expired" })
    .eq("user_id", userId)
    .eq("status", "pending")
    .lt("expires_at", now);
  if (expireError) throw new Error("Pending agent actions could not be updated.");

  const { data: existing, error: existingError } = await client
    .from("agent_pending_actions")
    .select("id")
    .eq("user_id", userId)
    .eq("status", "pending")
    .gte("expires_at", now)
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (existingError) throw new Error("Pending agent actions could not be loaded.");

  const payload = { draft: followUp.pendingAction.draft, question: followUp.question, options: followUp.options };
  const query = existing
    ? client.from("agent_pending_actions").update({ action_kind: followUp.pendingAction.kind, payload, expires_at: new Date(Date.now() + 2 * 24 * 60 * 60 * 1_000).toISOString() }).eq("id", existing.id).select("id, action_kind, payload").single()
    : client.from("agent_pending_actions").insert({ user_id: userId, action_kind: followUp.pendingAction.kind, payload }).select("id, action_kind, payload").single();
  const { data, error } = await query;
  if (error || !data) throw new Error("Pending agent action could not be saved.");

  const storedPayload = data.payload as { draft?: Record<string, unknown>; question?: unknown; options?: unknown };
  return {
    id: data.id,
    kind: pendingActionKindSchema.parse(data.action_kind),
    draft: storedPayload.draft ?? {},
    question: typeof storedPayload.question === "string" ? storedPayload.question : "",
    options: z.array(followUpOptionSchema).safeParse(storedPayload.options).data ?? [],
  };
}

export async function loadPendingAction(accessToken: string, userId: string): Promise<PendingAction | null> {
  const { data, error } = await createSupabaseClient(accessToken)
    .from("agent_pending_actions")
    .select("id, action_kind, payload")
    .eq("user_id", userId)
    .eq("status", "pending")
    .gte("expires_at", new Date().toISOString())
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error("Pending agent action could not be loaded.");
  if (!data) return null;
  const payload = data.payload as { draft?: Record<string, unknown>; question?: unknown; options?: unknown };
  return {
    id: data.id,
    kind: pendingActionKindSchema.parse(data.action_kind),
    draft: payload.draft ?? {},
    question: typeof payload.question === "string" ? payload.question : "",
    options: z.array(followUpOptionSchema).safeParse(payload.options).data ?? [],
  };
}

export async function resolvePendingAction(accessToken: string, pendingActionId: string, status: "completed" | "cancelled") {
  const { error } = await createSupabaseClient(accessToken)
    .from("agent_pending_actions")
    .update({ status, completed_at: new Date().toISOString() })
    .eq("id", pendingActionId)
    .eq("status", "pending");
  if (error) throw new Error("Pending agent action could not be resolved.");
}

/** Keeps the exact schedule item available briefly for a natural follow-up
 * such as “remind me one hour earlier”, without leaving it as an unfinished
 * action or exposing the database ID to the student. */
export async function completePendingScheduleAction(
  accessToken: string,
  pendingActionId: string,
  item: RecentScheduleAction["item"],
) {
  const client = createSupabaseClient(accessToken);
  const { data: existing, error: readError } = await client
    .from("agent_pending_actions")
    .select("payload")
    .eq("id", pendingActionId)
    .eq("status", "pending")
    .maybeSingle();
  if (readError || !existing) throw new Error("Pending schedule action could not be completed.");

  const payload = existing.payload as Record<string, unknown>;
  const { error } = await client
    .from("agent_pending_actions")
    .update({
      status: "completed",
      completed_at: new Date().toISOString(),
      expires_at: new Date(Date.now() + 15 * 60 * 1_000).toISOString(),
      payload: { ...payload, savedScheduleItem: savedScheduleItemSchema.parse(item) },
    })
    .eq("id", pendingActionId)
    .eq("status", "pending");
  if (error) throw new Error("Pending schedule action could not be completed.");
}

export async function loadRecentScheduleAction(accessToken: string, userId: string): Promise<RecentScheduleAction | null> {
  const since = new Date(Date.now() - 15 * 60 * 1_000).toISOString();
  const { data, error } = await createSupabaseClient(accessToken)
    .from("agent_pending_actions")
    .select("id, payload")
    .eq("user_id", userId)
    .eq("action_kind", "schedule_item")
    .eq("status", "completed")
    .gte("completed_at", since)
    .gte("expires_at", new Date().toISOString())
    .order("completed_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error("Recent schedule action could not be loaded.");
  if (!data) return null;

  const payload = data.payload as { savedScheduleItem?: unknown };
  const parsed = savedScheduleItemSchema.safeParse(payload.savedScheduleItem);
  return parsed.success ? { id: data.id, item: parsed.data } : null;
}
