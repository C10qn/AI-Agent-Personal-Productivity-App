import { Router } from "express";

import { checkSupabaseConnection } from "../lib/supabase.js";

export const healthRouter = Router();

healthRouter.get("/", (_request, response) => {
  response.status(200).json({
    status: "ok",
    service: "ai-agent-personal-productivity-api",
  });
});

healthRouter.get("/database", async (_request, response) => {
  try {
    const result = await checkSupabaseConnection();

    if (!result.ok) {
      response.status(503).json({
        status: "unavailable",
        database: "supabase",
        message: "Supabase could not be reached.",
      });
      return;
    }

    response.status(200).json({
      status: "ok",
      database: "supabase",
    });
  } catch {
    response.status(503).json({
      status: "unavailable",
      database: "supabase",
      message: "Check backend/.env for the Supabase project URL and anon key.",
    });
  }
});
