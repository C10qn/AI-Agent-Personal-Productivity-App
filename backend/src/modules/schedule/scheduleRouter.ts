import { Router } from "express";
import { z } from "zod";

import { readRuntimeConfig } from "../../config/runtimeConfig.js";
import { malaysiaTodayWindow } from "../../routes/dashboard.js";
import { type AuthenticatedRequest, requireAuthenticatedUser } from "../../middleware/requireAuthenticatedUser.js";
import { createScheduleRepository } from "./scheduleRepository.js";
import { createScheduleService } from "./scheduleService.js";
import { agendaRangeSchema, createScheduleItemSchema, importDeviceCalendarEventsSchema, recordCalendarSyncResultSchema, scheduleAvailabilitySchema, scheduleDateTimeSchema, updateScheduleItemSchema } from "./scheduleSchemas.js";

const itemIdParamsSchema = z.object({ itemId: z.string().uuid() });

function serviceFrom(request: AuthenticatedRequest) {
  return createScheduleService(createScheduleRepository(request.auth.accessToken, request.auth.userId));
}

function scheduleWindowFromToday() {
  const { start } = malaysiaTodayWindow();
  const end = new Date(start);
  end.setUTCDate(end.getUTCDate() + readRuntimeConfig().CALENDAR_SYNC_WINDOW_DAYS);
  return { from: start, to: end.toISOString() };
}

export const scheduleRouter = Router();
scheduleRouter.use(requireAuthenticatedUser);

scheduleRouter.get("/agenda", async (request, response, next) => {
  try {
    const range = agendaRangeSchema.parse({
      from: request.query.from ?? scheduleWindowFromToday().from,
      to: request.query.to ?? scheduleWindowFromToday().to,
    });
    response.json({ items: await serviceFrom(request as AuthenticatedRequest).getAgenda(range) });
  } catch (error) { next(error); }
});

scheduleRouter.post("/availability", async (request, response, next) => {
  try {
    const result = await serviceFrom(request as AuthenticatedRequest).checkAvailability(scheduleAvailabilitySchema.parse(request.body));
    response.json(result);
  } catch (error) { next(error); }
});

scheduleRouter.post("/items", async (request, response, next) => {
  try {
    const item = await serviceFrom(request as AuthenticatedRequest).createItem(createScheduleItemSchema.parse(request.body));
    response.status(201).json({ item });
  } catch (error) { next(error); }
});

scheduleRouter.patch("/items/:itemId", async (request, response, next) => {
  try {
    const { itemId } = itemIdParamsSchema.parse(request.params);
    response.json({ item: await serviceFrom(request as unknown as AuthenticatedRequest).updateItem(itemId, updateScheduleItemSchema.parse(request.body)) });
  } catch (error) { next(error); }
});

scheduleRouter.post("/items/:itemId/complete", async (request, response, next) => {
  try {
    const { itemId } = itemIdParamsSchema.parse(request.params);
    response.json({ item: await serviceFrom(request as unknown as AuthenticatedRequest).completeItem(itemId) });
  } catch (error) { next(error); }
});

scheduleRouter.post("/items/:itemId/cancel", async (request, response, next) => {
  try {
    const { itemId } = itemIdParamsSchema.parse(request.params);
    response.json({ item: await serviceFrom(request as unknown as AuthenticatedRequest).cancelItem(itemId) });
  } catch (error) { next(error); }
});

scheduleRouter.post("/items/:itemId/reschedule", async (request, response, next) => {
  try {
    const { itemId } = itemIdParamsSchema.parse(request.params);
    const { scheduledAt } = z.object({ scheduledAt: scheduleDateTimeSchema }).parse(request.body);
    response.json({ item: await serviceFrom(request as unknown as AuthenticatedRequest).rescheduleItem(itemId, scheduledAt) });
  } catch (error) { next(error); }
});

scheduleRouter.get("/calendar-sync/candidates", async (request, response, next) => {
  try {
    const range = agendaRangeSchema.parse({
      from: request.query.from ?? scheduleWindowFromToday().from,
      to: request.query.to ?? scheduleWindowFromToday().to,
    });
    response.json({ items: await serviceFrom(request as AuthenticatedRequest).getCalendarSyncCandidates(range.from, range.to) });
  } catch (error) { next(error); }
});

scheduleRouter.post("/items/:itemId/calendar-sync-result", async (request, response, next) => {
  try {
    const { itemId } = itemIdParamsSchema.parse(request.params);
    response.json({ item: await serviceFrom(request as unknown as AuthenticatedRequest).recordCalendarSyncResult(itemId, recordCalendarSyncResultSchema.parse(request.body)) });
  } catch (error) { next(error); }
});

scheduleRouter.post("/calendar-imports", async (request, response, next) => {
  try {
    const { events, windowStart, windowEnd } = importDeviceCalendarEventsSchema.parse(request.body);
    response.json({ events: await serviceFrom(request as AuthenticatedRequest).importDeviceCalendarEvents(events, { windowStart, windowEnd }) });
  } catch (error) { next(error); }
});
