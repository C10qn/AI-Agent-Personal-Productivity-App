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
    response.status(401).json({ message: "A Bearer access token is required." });
    return;
  }

  const { data, error } = await createSupabaseClient().auth.getUser(accessToken);

  if (error || !data.user) {
    response.status(401).json({ message: "The access token is invalid or expired." });
    return;
  }

  (request as AuthenticatedRequest).auth = {
    accessToken,
    userId: data.user.id,
  };
  next();
}
