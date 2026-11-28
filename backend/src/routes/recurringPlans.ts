import { Router } from "express";

import { type AuthenticatedRequest, requireAuthenticatedUser } from "../middleware/requireAuthenticatedUser.js";
import { createRecurringRepository } from "../modules/recurring/recurringRepository.js";
import { createRecurringService } from "../modules/recurring/recurringService.js";
import { createRecurringPlanSchema, recurringPlanListQuerySchema } from "../modules/recurring/recurringSchemas.js";

// Legacy endpoint adapter. The mobile app can migrate to /api/v1/recurring
// gradually while both entry points share one validated service.
export const recurringPlanInputSchema = createRecurringPlanSchema;
export { recurringPlanListQuerySchema };
export const recurringPlansRouter = Router();

function serviceFrom(request: AuthenticatedRequest) {
  return createRecurringService(createRecurringRepository(request.auth.accessToken, request.auth.userId));
}

recurringPlansRouter.get("/", requireAuthenticatedUser, async (request, response, next) => {
  try {
    const { status } = recurringPlanListQuerySchema.parse(request.query);
    response.json({ plans: await serviceFrom(request as AuthenticatedRequest).listPlans(status) });
  } catch (error) { next(error); }
});

recurringPlansRouter.post("/", requireAuthenticatedUser, async (request, response, next) => {
  try {
    const result = await serviceFrom(request as AuthenticatedRequest).createPlan(createRecurringPlanSchema.parse(request.body));
    response.status(201).json(result);
  } catch (error) { next(error); }
});
