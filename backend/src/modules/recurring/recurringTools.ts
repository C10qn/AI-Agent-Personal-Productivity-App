import { z } from "zod";

import { trace } from "../../agent/trace/actionTrace.js";
import type { AgentTool, ToolExecutionContext } from "../../agent/tools/toolTypes.js";
import { createRecurringRepository } from "./recurringRepository.js";
import { createRecurringService } from "./recurringService.js";
import { createRecurringPlanSchema, deferOccurrenceSchema, occurrenceIdParamsSchema, recurrenceOccurrenceParamsSchema, updateRecurringPlanSchema } from "./recurringSchemas.js";

function serviceFor(context: ToolExecutionContext) {
  return createRecurringService(createRecurringRepository(context.accessToken, context.userId));
}

export const listRecurringPlansTool: AgentTool<unknown, unknown> = {
  name: "list_recurring_plans",
  description: "Retrieve the signed-in user's recurring plans, optionally filtered by lifecycle status.",
  inputSchema: z.object({ status: z.enum(["active", "paused", "completed", "cancelled"]).optional() }),
  outputSchema: z.object({ plans: z.array(z.unknown()) }),
  async execute(context, input) {
    const { status } = z.object({ status: z.enum(["active", "paused", "completed", "cancelled"]).optional() }).parse(input);
    const plans = await serviceFor(context).listPlans(status);
    return { data: { plans }, trace: [trace("retrieving_personal_context", "Retrieving your recurring plans", "list_recurring_plans"), trace("tool_completed", `${plans.length} recurring plan${plans.length === 1 ? "" : "s"} found`, "list_recurring_plans")] };
  },
};

export const createRecurringPlanTool: AgentTool<unknown, unknown> = {
  name: "create_recurring_plan",
  description: "Create a validated recurring activity or payment after the user confirms all essential details.",
  inputSchema: createRecurringPlanSchema,
  outputSchema: z.object({ plan: z.unknown(), occurrenceCount: z.number().int().nonnegative() }),
  async execute(context, input) {
    const result = await serviceFor(context).createPlan(createRecurringPlanSchema.parse(input), context.now);
    return { data: result, trace: [trace("calling_tool", "Saving your recurring plan", "create_recurring_plan"), trace("calendar_sync_pending", "Upcoming calendar events will sync on your phone", "create_recurring_plan"), trace("tool_completed", "Recurring plan saved", "create_recurring_plan")] };
  },
};

export const updateRecurringPlanTool: AgentTool<unknown, unknown> = {
  name: "update_recurring_plan",
  description: "Update a recurring plan after the user confirms the change.",
  inputSchema: recurrenceOccurrenceParamsSchema.extend({ update: updateRecurringPlanSchema }),
  outputSchema: z.object({ plan: z.unknown(), occurrenceCount: z.number().int().nonnegative() }),
  async execute(context, input) {
    const parsed = recurrenceOccurrenceParamsSchema.extend({ update: updateRecurringPlanSchema }).parse(input);
    const result = await serviceFor(context).updatePlan(parsed.planId, parsed.update, context.now);
    return { data: result, trace: [trace("calling_tool", "Updating your recurring plan", "update_recurring_plan"), trace("calendar_sync_pending", "Upcoming calendar events will sync on your phone", "update_recurring_plan"), trace("tool_completed", "Recurring plan updated", "update_recurring_plan")] };
  },
};

export const pauseRecurringPlanTool: AgentTool<unknown, unknown> = {
  name: "pause_recurring_plan",
  description: "Pause a recurring plan without deleting its history.",
  inputSchema: recurrenceOccurrenceParamsSchema,
  outputSchema: z.object({ plan: z.unknown() }),
  async execute(context, input) {
    const { planId } = recurrenceOccurrenceParamsSchema.parse(input);
    const plan = await serviceFor(context).pausePlan(planId);
    return { data: { plan }, trace: [trace("calling_tool", "Pausing your recurring plan", "pause_recurring_plan"), trace("tool_completed", "Recurring plan paused", "pause_recurring_plan")] };
  },
};

export const resumeRecurringPlanTool: AgentTool<unknown, unknown> = {
  name: "resume_recurring_plan",
  description: "Resume a paused recurring plan and restore future occurrences.",
  inputSchema: recurrenceOccurrenceParamsSchema,
  outputSchema: z.object({ plan: z.unknown(), occurrenceCount: z.number().int().nonnegative() }),
  async execute(context, input) {
    const { planId } = recurrenceOccurrenceParamsSchema.parse(input);
    const result = await serviceFor(context).resumePlan(planId, context.now);
    return { data: result, trace: [trace("calling_tool", "Resuming your recurring plan", "resume_recurring_plan"), trace("tool_completed", "Recurring plan resumed", "resume_recurring_plan")] };
  },
};

export const cancelRecurringPlanTool: AgentTool<unknown, unknown> = {
  name: "cancel_recurring_plan",
  description: "Cancel a whole recurring plan and its future occurrences while preserving history. The orchestrator only permits this after an explicit deletion confirmation.",
  inputSchema: recurrenceOccurrenceParamsSchema,
  outputSchema: z.object({ plan: z.unknown() }),
  async execute(context, input) {
    const { planId } = recurrenceOccurrenceParamsSchema.parse(input);
    const plan = await serviceFor(context).cancelPlan(planId, context.now);
    return { data: { plan }, trace: [trace("calling_tool", "Cancelling your recurring plan", "cancel_recurring_plan"), trace("calendar_sync_pending", "Future calendar events will be removed on your phone", "cancel_recurring_plan"), trace("tool_completed", "Recurring plan cancelled", "cancel_recurring_plan")] };
  },
};

export const listRecurringOccurrencesTool: AgentTool<unknown, unknown> = {
  name: "list_recurring_occurrences",
  description: "Read the actionable individual occurrences of one known recurring plan before changing or cancelling one occurrence. Superseded, cancelled, and completed history is excluded.",
  inputSchema: recurrenceOccurrenceParamsSchema,
  outputSchema: z.object({ occurrences: z.array(z.unknown()) }),
  async execute(context, input) {
    const { planId } = recurrenceOccurrenceParamsSchema.parse(input);
    const occurrences = await serviceFor(context).listActionableOccurrences(planId);
    return { data: { occurrences }, trace: [trace("retrieving_personal_context", "Retrieving recurring occurrences", "list_recurring_occurrences"), trace("tool_completed", `${occurrences.length} occurrence${occurrences.length === 1 ? "" : "s"} found`, "list_recurring_occurrences")] };
  },
};

export const cancelRecurringOccurrenceTool: AgentTool<unknown, unknown> = {
  name: "cancel_recurring_occurrence",
  description: "Cancel one occurrence without changing the rest of its recurring plan. The orchestrator only permits this after an explicit deletion confirmation.",
  inputSchema: occurrenceIdParamsSchema,
  outputSchema: z.object({ occurrence: z.unknown() }),
  async execute(context, input) {
    const { occurrenceId } = occurrenceIdParamsSchema.parse(input);
    const occurrence = await serviceFor(context).cancelOccurrence(occurrenceId);
    return { data: { occurrence }, trace: [trace("calling_tool", "Cancelling one occurrence", "cancel_recurring_occurrence"), trace("calendar_sync_pending", "Calendar removal will be queued on your phone", "cancel_recurring_occurrence"), trace("tool_completed", "Occurrence cancelled", "cancel_recurring_occurrence")] };
  },
};

export const deferRecurringOccurrenceTool: AgentTool<unknown, unknown> = {
  name: "defer_recurring_occurrence",
  description: "Move one recurring occurrence without changing the rest of the plan.",
  inputSchema: occurrenceIdParamsSchema.merge(deferOccurrenceSchema),
  outputSchema: z.object({ occurrence: z.unknown() }),
  async execute(context, input) {
    const parsed = occurrenceIdParamsSchema.merge(deferOccurrenceSchema).parse(input);
    const occurrence = await serviceFor(context).deferOccurrence(parsed.occurrenceId, parsed.deferDays);
    return { data: { occurrence }, trace: [trace("calling_tool", "Moving one occurrence", "defer_recurring_occurrence"), trace("tool_completed", "Occurrence moved", "defer_recurring_occurrence")] };
  },
};
