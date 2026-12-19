import type { ErrorRequestHandler, RequestHandler } from "express";
import { ZodError } from "zod";

import { ApplicationError } from "./applicationError.js";

/** Adds a correlation ID without exposing internal implementation details to the client. */
export const requestContext: RequestHandler = (_request, response, next) => {
  const requestId = crypto.randomUUID();
  response.locals.requestId = requestId;
  response.setHeader("X-Request-Id", requestId);
  next();
};

/** Shared fallback for errors thrown by future module services and agent tools. */
export const errorMiddleware: ErrorRequestHandler = (error, _request, response, _next) => {
  const requestId = typeof response.locals.requestId === "string" ? response.locals.requestId : undefined;
  const isDevelopment = process.env.NODE_ENV !== "production";
  // Keep production responses safe, but make local integration failures
  // traceable without guessing from a generic client-side 500 message.
  if (isDevelopment && !(error instanceof ApplicationError) && !(error instanceof ZodError)) {
    console.error(`[${requestId ?? "unknown-request"}] Unhandled API error:`, error);
  }
  const applicationError = error instanceof ApplicationError
    ? error
    : error instanceof ZodError
      ? new ApplicationError("INVALID_REQUEST", "Some details are missing or incorrect. Check the fields and try again.", 400, error.flatten())
      : new ApplicationError("INTERNAL_ERROR", "We couldn’t complete that action. Please try again. If it keeps happening, contact support.", 500);

  response.status(applicationError.status).json({
    code: applicationError.code,
    message: applicationError.message,
    ...(applicationError.details === undefined ? {} : { details: applicationError.details }),
    ...(requestId ? { requestId } : {}),
  });
};
