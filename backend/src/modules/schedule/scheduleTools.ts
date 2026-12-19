import { z } from "zod";

import { trace } from "../../agent/trace/actionTrace.js";
import type { AgentTool, ToolExecutionContext } from "../../agent/tools/toolTypes.js";
import { createScheduleRepository } from "./scheduleRepository.js";
import { createScheduleService } from "./scheduleService.js";
import { agendaRangeSchema, createScheduleItemSchema, scheduleDateTimeSchema, updateScheduleItemSchema } from "./scheduleSchemas.js";

const itemIdSchema = z.object({ itemId: z.string().uuid() });

/** Agent-created calendar items must still be in the future. This is a
 * server-side guard: prompt instructions improve suggestions, but cannot be
 * the only protection against an outdated model-generated time. */
export function assertFutureScheduleTime(scheduledAt: string, now: Date) {
  if (new Date(scheduledAt).getTime() <= now.getTime()) {
    throw new Error("A new schedule time must be in the future. Ask the user for a later time or tomorrow.");
  }
}

function serviceFor(context: ToolExecutionContext) {
  return createScheduleService(createScheduleRepository(context.accessToken, context.userId));
}

export const getTodayAgendaTool: AgentTool<unknown, unknown> = {
  name: "get_today_agenda",
  description: "Read-only retrieval of the signed-in user's actionable agenda for a date range: unfinished one-time items, active recurring occurrences, and imported device-calendar events. Recurring entries include both their occurrence ID and plan ID.",
  inputSchema: agendaRangeSchema,
  outputSchema: z.object({ items: z.array(z.unknown()) }),
  async execute(context, input) {
    const items = await serviceFor(context).getActionableAgenda(agendaRangeSchema.parse(input));
    return {
      data: { items },
      trace: [
        trace("retrieving_personal_context", "Retrieving your agenda", "get_today_agenda"),
        trace("tool_completed", `${items.length} agenda item${items.length === 1 ? "" : "s"} found`, "get_today_agenda"),
      ],
    };
  },
};

export const createScheduleItemTool: AgentTool<unknown, unknown> = {
  name: "create_schedule_item",
  description: "Create a validated one-time schedule item after the user confirms the details.",
  inputSchema: createScheduleItemSchema,
  outputSchema: z.unknown(),
  async execute(context, input) {
    const parsed = createScheduleItemSchema.parse(input);
    assertFutureScheduleTime(parsed.scheduledAt, context.now);
    const service = serviceFor(context);
    const availability = await service.checkAvailability(parsed);
    if (availability.conflicts.length > 0 && !parsed.allowConflictingTime) {
      return {
        data: { availability },
        trace: [trace("retrieving_personal_context", "Checking your schedule for conflicts", "create_schedule_item")],
      };
    }
    const item = await service.createItem(parsed);
    return {
      data: { item },
      trace: [
        trace("calling_tool", "Saving your schedule item", "create_schedule_item"),
        trace("calendar_sync_pending", "Calendar sync will be queued on your phone", "create_schedule_item"),
        trace("tool_completed", "Schedule item saved", "create_schedule_item"),
      ],
    };
  },
};

export const updateScheduleItemTool: AgentTool<unknown, unknown> = {
  name: "update_schedule_item",
  description: "Update an existing app-managed schedule item after the user confirms the change.",
  inputSchema: itemIdSchema.extend({ update: updateScheduleItemSchema }),
  outputSchema: z.object({ item: z.unknown() }),
  async execute(context, input) {
    const parsed = itemIdSchema.extend({ update: updateScheduleItemSchema }).parse(input);
    const item = await serviceFor(context).updateItem(parsed.itemId, parsed.update);
    return { data: { item }, trace: [trace("calling_tool", "Updating your schedule item", "update_schedule_item"), trace("tool_completed", "Schedule item updated", "update_schedule_item")] };
  },
};

export const completeScheduleItemTool: AgentTool<unknown, unknown> = {
  name: "complete_schedule_item",
  description: "Mark an app-managed schedule item as completed.",
  inputSchema: itemIdSchema,
  outputSchema: z.object({ item: z.unknown() }),
  async execute(context, input) {
    const { itemId } = itemIdSchema.parse(input);
    const item = await serviceFor(context).completeItem(itemId);
    return { data: { item }, trace: [trace("calling_tool", "Completing your schedule item", "complete_schedule_item"), trace("tool_completed", "Schedule item completed", "complete_schedule_item")] };
  },
};

export const cancelScheduleItemTool: AgentTool<unknown, unknown> = {
  name: "cancel_schedule_item",
  description: "Cancel one known app-managed schedule item. The orchestrator only permits this after an explicit deletion confirmation.",
  inputSchema: itemIdSchema,
  outputSchema: z.object({ item: z.unknown() }),
  async execute(context, input) {
    const { itemId } = itemIdSchema.parse(input);
    const item = await serviceFor(context).cancelItem(itemId);
    return {
      data: { item },
      trace: [
        trace("calling_tool", "Cancelling your schedule item", "cancel_schedule_item"),
        trace("calendar_sync_pending", "Calendar removal will be queued on your phone", "cancel_schedule_item"),
        trace("tool_completed", "Schedule item cancelled", "cancel_schedule_item"),
      ],
    };
  },
};

export const rescheduleScheduleItemTool: AgentTool<unknown, unknown> = {
  name: "reschedule_schedule_item",
  description: "Move an app-managed schedule item to a different date or time after confirmation.",
  inputSchema: itemIdSchema.extend({ scheduledAt: scheduleDateTimeSchema }),
  outputSchema: z.object({ item: z.unknown() }),
  async execute(context, input) {
    const parsed = itemIdSchema.extend({ scheduledAt: scheduleDateTimeSchema }).parse(input);
    assertFutureScheduleTime(parsed.scheduledAt, context.now);
    const item = await serviceFor(context).rescheduleItem(parsed.itemId, parsed.scheduledAt);
    return { data: { item }, trace: [trace("calling_tool", "Rescheduling your item", "reschedule_schedule_item"), trace("calendar_sync_pending", "Calendar sync will be queued on your phone", "reschedule_schedule_item"), trace("tool_completed", "Schedule item rescheduled", "reschedule_schedule_item")] };
  },
};
