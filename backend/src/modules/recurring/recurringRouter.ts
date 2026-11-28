import { Router } from "express";
import { z } from "zod";

import { readRuntimeConfig } from "../../config/runtimeConfig.js";
import { type AuthenticatedRequest, requireAuthenticatedUser } from "../../middleware/requireAuthenticatedUser.js";
import { createRecurringRepository } from "./recurringRepository.js";
import { createRecurringService } from "./recurringService.js";
import { createRecurringPlanSchema, createScheduledAgentTaskSchema, deferOccurrenceSchema, markPaidOccurrenceSchema, occurrenceIdParamsSchema, recurrenceOccurrenceParamsSchema, recurringCalendarSyncResultSchema, recurringPlanListQuerySchema, updateRecurringPlanSchema } from "./recurringSchemas.js";

function serviceFrom(request: AuthenticatedRequest) {
  return createRecurringService(createRecurringRepository(request.auth.accessToken, request.auth.userId));
}

export const recurringRouter = Router();
recurringRouter.use(requireAuthenticatedUser);

recurringRouter.get("/plans", async (request, response, next) => {
  try {
    const { status } = recurringPlanListQuerySchema.parse(request.query);
    response.json({ plans: await serviceFrom(request as AuthenticatedRequest).listPlans(status) });
  } catch (error) { next(error); }
});

recurringRouter.post("/plans", async (request, response, next) => {
  try {
    const result = await serviceFrom(request as AuthenticatedRequest).createPlan(createRecurringPlanSchema.parse(request.body));
    response.status(201).json(result);
  } catch (error) { next(error); }
});

recurringRouter.patch("/plans/:planId", async (request, response, next) => {
  try {
    const { planId } = recurrenceOccurrenceParamsSchema.parse(request.params);
    response.json(await serviceFrom(request as unknown as AuthenticatedRequest).updatePlan(planId, updateRecurringPlanSchema.parse(request.body)));
  } catch (error) { next(error); }
});

recurringRouter.post("/plans/:planId/pause", async (request, response, next) => {
  try {
    const { planId } = recurrenceOccurrenceParamsSchema.parse(request.params);
    response.json({ plan: await serviceFrom(request as unknown as AuthenticatedRequest).pausePlan(planId) });
  } catch (error) { next(error); }
});

recurringRouter.post("/plans/:planId/resume", async (request, response, next) => {
  try {
    const { planId } = recurrenceOccurrenceParamsSchema.parse(request.params);
    response.json(await serviceFrom(request as unknown as AuthenticatedRequest).resumePlan(planId));
  } catch (error) { next(error); }
});

recurringRouter.post("/plans/:planId/cancel", async (request, response, next) => {
  try {
    const { planId } = recurrenceOccurrenceParamsSchema.parse(request.params);
    response.json({ plan: await serviceFrom(request as unknown as AuthenticatedRequest).cancelPlan(planId) });
  } catch (error) { next(error); }
});

recurringRouter.get("/plans/:planId/occurrences", async (request, response, next) => {
  try {
    const { planId } = recurrenceOccurrenceParamsSchema.parse(request.params);
    response.json({ occurrences: await serviceFrom(request as unknown as AuthenticatedRequest).listOccurrences(planId) });
  } catch (error) { next(error); }
});

recurringRouter.post("/occurrences/:occurrenceId/complete", async (request, response, next) => {
  try {
    const { occurrenceId } = occurrenceIdParamsSchema.parse(request.params);
    response.json({ occurrence: await serviceFrom(request as unknown as AuthenticatedRequest).completeOccurrence(occurrenceId) });
  } catch (error) { next(error); }
});

recurringRouter.post("/occurrences/:occurrenceId/cancel", async (request, response, next) => {
  try {
    const { occurrenceId } = occurrenceIdParamsSchema.parse(request.params);
    response.json({ occurrence: await serviceFrom(request as unknown as AuthenticatedRequest).cancelOccurrence(occurrenceId) });
  } catch (error) { next(error); }
});

recurringRouter.post("/occurrences/:occurrenceId/defer", async (request, response, next) => {
  try {
    const { occurrenceId } = occurrenceIdParamsSchema.parse(request.params);
    const { deferDays } = deferOccurrenceSchema.parse(request.body);
    response.json({ occurrence: await serviceFrom(request as unknown as AuthenticatedRequest).deferOccurrence(occurrenceId, deferDays) });
  } catch (error) { next(error); }
});

recurringRouter.post("/occurrences/:occurrenceId/mark-paid", async (request, response, next) => {
  try {
    const { occurrenceId } = occurrenceIdParamsSchema.parse(request.params);
    const { amount } = markPaidOccurrenceSchema.parse(request.body);
    response.json({ occurrence: await serviceFrom(request as unknown as AuthenticatedRequest).markPaidOccurrence(occurrenceId, amount) });
  } catch (error) { next(error); }
});

recurringRouter.get("/calendar-sync/candidates", async (request, response, next) => {
  try {
    response.json({ occurrences: await serviceFrom(request as AuthenticatedRequest).getCalendarSyncCandidates(new Date(), readRuntimeConfig().CALENDAR_SYNC_WINDOW_DAYS) });
  } catch (error) { next(error); }
});

recurringRouter.post("/occurrences/:occurrenceId/calendar-sync-result", async (request, response, next) => {
  try {
    const { occurrenceId } = occurrenceIdParamsSchema.parse(request.params);
    response.json({ occurrence: await serviceFrom(request as unknown as AuthenticatedRequest).recordCalendarSyncResult(occurrenceId, recurringCalendarSyncResultSchema.parse(request.body)) });
  } catch (error) { next(error); }
});

recurringRouter.post("/scheduled-agent-tasks", async (request, response, next) => {
  try {
    response.status(201).json(await serviceFrom(request as AuthenticatedRequest).createScheduledAgentTask(createScheduledAgentTaskSchema.parse(request.body)));
  } catch (error) { next(error); }
});
