import type { NextFunction, Request, Response } from "express";

import { createSupabaseClient } from "../lib/supabase.js";

export type AuthenticatedRequest = Request & {
  auth: {
    accessToken: string;
    userId: string;
  };
};

export function extractBearerToken(authorization: string | undefined) {
  const match = authorization?.trim().match(/^Bearer\s+(\S+)$/i);
  return match?.[1] ?? null;
}

export async function requireAuthenticatedUser(
  request: Request,
  response: Response,
  next: NextFunction,
) {
  const accessToken = extractBearerToken(request.header("authorization"));

  if (!accessToken) {
    response.status(401).json({ message: "Please sign in to continue." });
    return;
  }

  const { data, error } = await createSupabaseClient().auth.getUser(accessToken);

  if (error || !data.user) {
    response.status(401).json({ message: "Your sign-in session has ended. Please sign in again to continue." });
    return;
  }

  (request as AuthenticatedRequest).auth = {
    accessToken,
    userId: data.user.id,
  };
  next();
}
