import { Router } from "express";

import { type AuthenticatedRequest, requireAuthenticatedUser } from "../middleware/requireAuthenticatedUser.js";
import { createRecurringRepository } from "../modules/recurring/recurringRepository.js";
import { createRecurringService } from "../modules/recurring/recurringService.js";
import { createScheduledAgentTaskSchema } from "../modules/recurring/recurringSchemas.js";

// Compatibility adapter for the original scheduled-agent-task endpoint.
export const scheduledTaskInputSchema = createScheduledAgentTaskSchema;
export const scheduledTasksRouter = Router();

scheduledTasksRouter.post("/", requireAuthenticatedUser, async (request, response, next) => {
  try {
    const authenticatedRequest = request as AuthenticatedRequest;
    const task = await createRecurringService(
      createRecurringRepository(authenticatedRequest.auth.accessToken, authenticatedRequest.auth.userId),
    ).createScheduledAgentTask(createScheduledAgentTaskSchema.parse(request.body));
    response.status(201).json({ task: task.plan, occurrenceCount: task.occurrenceCount });
  } catch (error) { next(error); }
});
