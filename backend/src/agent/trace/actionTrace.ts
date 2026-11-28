import { z } from "zod";

export const actionTraceKindSchema = z.enum([
  "retrieving_personal_context",
  "searching_web",
  "web_results_found",
  "asking_follow_up",
  "calling_tool",
  "tool_completed",
  "tool_failed",
  "calendar_sync_pending",
]);

export const actionTraceEventSchema = z.object({
  kind: actionTraceKindSchema,
  label: z.string().trim().min(1).max(180),
  toolName: z.string().trim().min(1).max(80).optional(),
});

export type ActionTraceEvent = z.infer<typeof actionTraceEventSchema>;

/** Creates safe UI trace events; never use this channel for prompts, SQL, or provider internals. */
export function trace(kind: ActionTraceEvent["kind"], label: string, toolName?: string): ActionTraceEvent {
  return actionTraceEventSchema.parse({ kind, label, ...(toolName ? { toolName } : {}) });
}
