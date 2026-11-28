import { Router } from "express";

import { type AuthenticatedRequest, requireAuthenticatedUser } from "../../middleware/requireAuthenticatedUser.js";
import { createProfileRepository } from "./profileRepository.js";
import { updateProfileSchema } from "./profileSchemas.js";
import { createProfileService } from "./profileService.js";

function serviceFrom(request: AuthenticatedRequest) {
  return createProfileService(createProfileRepository(request.auth.accessToken, request.auth.userId));
}

/** Authenticated API for user-editable profile and preference fields. */
export const profileRouter = Router();
profileRouter.use(requireAuthenticatedUser);

profileRouter.get("/", async (request, response, next) => {
  try { response.json({ profile: await serviceFrom(request as AuthenticatedRequest).get() }); } catch (error) { next(error); }
});

profileRouter.patch("/", async (request, response, next) => {
  try { response.json({ profile: await serviceFrom(request as AuthenticatedRequest).update(updateProfileSchema.parse(request.body)) }); } catch (error) { next(error); }
});
